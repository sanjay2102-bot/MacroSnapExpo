"""FastAPI application for the MacroSnap ML food-analysis service.

Endpoints:
  GET  /health                 service + model status (no auth)
  POST /v1/analyze             food recognition, portion estimation, nutrition
  POST /v1/feedback            user corrections (with consent flag)
  GET  /v1/feedback/stats      feedback counts (auth)
  GET  /v1/db/search?q=...     search the nutrition database (auth)
"""
from __future__ import annotations

import hashlib
import json
import logging
import os
import time
from pathlib import Path

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from .cache import TTLCache
from .config import settings as default_settings
from .depth import DepthEstimator
from .feedback import FeedbackStore
from .image_validation import ImageValidationError, compress_for_model, decode_base64_image, validate_image_bytes
from .models import TrainedPortionRegressor, load_registry
from .nutrition import NutritionDatabase
from .pipeline import AnalysisPipeline
from .vision_provider import GeminiVisionProvider, VisionProviderError

SERVICE_VERSION = "1.0.0"
VALID_MODES = {"quick", "precision", "exact"}

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("ml-service")


def _load_env_file() -> None:
    """Loads server/.env or ml-service/.env for AI_API_KEY if unset."""
    here = Path(__file__).resolve().parent.parent
    for candidate in (here / ".env", here.parent / "server" / ".env"):
        if not candidate.exists():
            continue
        try:
            for line in candidate.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, value = line.split("=", 1)
                key = key.strip()
                value = value.strip().strip('"').strip("'")
                if key and key not in os.environ:
                    os.environ[key] = value
        except OSError:
            continue


_load_env_file()


def create_app(settings=default_settings) -> FastAPI:
    app = FastAPI(title="MacroSnap ML Service", version=SERVICE_VERSION)

    data_dir = Path(settings.data_dir)
    db = NutritionDatabase(data_dir / "nutrition_db.json")
    depth = DepthEstimator(Path(settings.depth_model_path), input_size=settings.depth_input_size)
    portion_model = TrainedPortionRegressor(Path(settings.portion_model_path))
    registry = load_registry(Path(settings.models_dir))
    feedback = FeedbackStore(data_dir)
    cache = TTLCache(max_size=settings.cache_size, ttl_seconds=settings.cache_ttl_seconds)

    api_key = settings.api_key or os.environ.get("ML_SERVICE_API_KEY", "")
    vision_key = settings.ai_api_key or os.environ.get("AI_API_KEY") or os.environ.get("GEMINI_API_KEY", "")
    vision = GeminiVisionProvider(
        api_key=vision_key,
        models=settings.vision_models,
        timeout_seconds=settings.vision_timeout_seconds,
        total_budget_seconds=settings.vision_total_budget_seconds,
    )
    model_versions = {
        "nutrition_db": db.version,
        "depth_model": "depth-anything-v2-small-int8-onnx" if depth.available else "unavailable",
        "portion_model": portion_model.version,
        "service": SERVICE_VERSION,
        **{
            name: info.get("version", "unknown")
            for name, info in (registry.get("models") or {}).items()
            if isinstance(info, dict)
        },
    }
    pipeline = AnalysisPipeline(db=db, vision=vision, depth=depth, portion_model=portion_model, model_versions=model_versions)

    # Simple sliding-window limiter per client.
    request_log: list[float] = []
    rate_limit = 120
    rate_window = 60.0

    def require_auth(key: str | None) -> None:
        if api_key and key != api_key:
            raise HTTPException(status_code=401, detail="Invalid or missing API key.")

    def check_rate_limit() -> None:
        now = time.time()
        request_log[:] = [t for t in request_log if now - t < rate_window]
        if len(request_log) >= rate_limit:
            raise HTTPException(status_code=429, detail="Too many requests. Try again in a minute.")
        request_log.append(now)

    @app.exception_handler(ImageValidationError)
    async def image_error_handler(_request: Request, exc: ImageValidationError):
        return JSONResponse(status_code=400, content={"success": False, "error": str(exc)})

    @app.exception_handler(VisionProviderError)
    async def vision_error_handler(_request: Request, exc: VisionProviderError):
        return JSONResponse(status_code=503, content={"success": False, "error": str(exc)})

    @app.get("/health")
    def health():
        return {
            "status": "ok",
            "service": "macrosnap-ml",
            "version": SERVICE_VERSION,
            "auth_required": bool(api_key),
            "vision_configured": bool(vision_key),
            "depth_available": depth.available,
            "portion_model_available": portion_model.available,
            "nutrition_db": db.version,
            "foods": len(db.foods),
            "model_versions": model_versions,
        }

    @app.post("/v1/analyze")
    async def analyze(request: Request, x_api_key: str | None = Header(default=None)):
        require_auth(x_api_key)
        check_rate_limit()
        t_start = time.perf_counter()
        try:
            body = await request.json()
        except (json.JSONDecodeError, ValueError):
            raise HTTPException(status_code=400, detail="Request body must be JSON.")

        scan_mode = str(body.get("scan_mode") or "quick").lower()
        if scan_mode not in VALID_MODES:
            raise HTTPException(status_code=400, detail="scan_mode must be quick, precision or exact.")

        images_input = body.get("images")
        if not isinstance(images_input, list) or not images_input:
            single = body.get("image")
            images_input = [single] if single else []
        if not images_input:
            raise HTTPException(status_code=400, detail="No image provided for analysis.")
        if len(images_input) > settings.max_images_per_request:
            raise HTTPException(status_code=400, detail=f"Too many images. Max {settings.max_images_per_request} per request.")

        measured_grams = body.get("measured_grams")
        if measured_grams is not None:
            try:
                measured_grams = float(measured_grams)
            except (TypeError, ValueError):
                raise HTTPException(status_code=400, detail="measured_grams must be a number.")
            if not (1 <= measured_grams <= 5000):
                raise HTTPException(status_code=400, detail="measured_grams must be between 1 and 5000 g.")
        if scan_mode == "exact" and measured_grams is None:
            raise HTTPException(status_code=400, detail="Exact mode needs a measured weight in grams.")

        reference_object = body.get("reference_object") if isinstance(body.get("reference_object"), dict) else None
        ar_measurement = body.get("ar_measurement") if isinstance(body.get("ar_measurement"), dict) else None

        validated = []
        jpegs: list[bytes] = []
        hash_parts: list[str] = []
        for raw in images_input:
            data = decode_base64_image(raw, settings.max_image_bytes)
            img = validate_image_bytes(data, max_pixels=settings.max_pixels_before_resize)
            validated.append(img)
            _data_url, jpeg = compress_for_model(img, max_side=settings.max_side_pixels, quality=settings.jpeg_quality)
            jpegs.append(jpeg)
            hash_parts.append(hashlib.sha256(jpeg).hexdigest())

        cache_payload = {
            "images": hash_parts,
            "scan_mode": scan_mode,
            "measured_grams": measured_grams,
            "reference_object": reference_object,
            "ar_measurement": ar_measurement,
        }
        cache_key = hashlib.sha256(json.dumps(cache_payload, sort_keys=True).encode()).hexdigest()
        cached = cache.get(cache_key)
        if cached is not None:
            result = dict(cached)
            result["cached"] = True
            result.setdefault("pipeline", {}).setdefault("timings_ms", {})["total_ms"] = round(
                (time.perf_counter() - t_start) * 1000, 1
            )
            log.info("analyze cache-hit mode=%s total_ms=%s", scan_mode, result["pipeline"]["timings_ms"]["total_ms"])
            return result

        try:
            # Run the blocking pipeline off the event loop so the server can
            # accept other requests and cancellations while inference runs.
            result = await run_in_threadpool(
                pipeline.run,
                validated_images=validated,
                jpeg_images=jpegs,
                scan_mode=scan_mode,
                measured_grams=measured_grams,
                reference_object=reference_object,
                ar_measurement=ar_measurement,
            )
        except VisionProviderError as exc:
            log.warning("analyze vision-failed mode=%s ms=%s: %s", scan_mode, round((time.perf_counter() - t_start) * 1000, 1), exc)
            raise
        except Exception as exc:  # pragma: no cover - safety net
            log.exception("analysis failed")
            raise HTTPException(status_code=500, detail="Analysis failed. Please try again.") from exc

        result["cached"] = False
        result["image_meta"] = [
            {
                "width": v.original_width,
                "height": v.original_height,
                "format": v.source_format,
                "original_kb": round(v.original_bytes / 1024, 1),
                "compressed_kb": round(v.compressed_bytes / 1024, 1),
                "brightness": v.brightness,
                "blur_score": v.blur_score,
            }
            for v in validated
        ]
        result.setdefault("pipeline", {}).setdefault("timings_ms", {})["total_ms"] = round(
            (time.perf_counter() - t_start) * 1000, 1
        )
        if result.get("food_detected"):
            cache.set(cache_key, result)
        log.info(
            "analyze ok mode=%s food=%s items=%s total_ms=%s vision_ms=%s depth_ms=%s model=%s",
            scan_mode,
            result.get("food_detected"),
            len(result.get("items") or []),
            result.get("pipeline", {}).get("timings_ms", {}).get("total_ms"),
            result.get("pipeline", {}).get("timings_ms", {}).get("vision_identify_ms"),
            result.get("pipeline", {}).get("timings_ms", {}).get("depth_ms"),
            result.get("pipeline", {}).get("model_versions", {}).get("vision_model"),
        )
        return result

    @app.post("/v1/feedback")
    async def submit_feedback(request: Request, x_api_key: str | None = Header(default=None)):
        require_auth(x_api_key)
        check_rate_limit()
        try:
            body = await request.json()
        except (json.JSONDecodeError, ValueError):
            raise HTTPException(status_code=400, detail="Request body must be JSON.")
        if not isinstance(body, dict):
            raise HTTPException(status_code=400, detail="Feedback must be an object.")
        corrected = body.get("corrected")
        if not isinstance(corrected, dict) or not str(corrected.get("name") or "").strip():
            raise HTTPException(status_code=400, detail="corrected.name is required.")
        grams = corrected.get("grams")
        if grams is not None:
            try:
                grams = float(grams)
            except (TypeError, ValueError):
                raise HTTPException(status_code=400, detail="corrected.grams must be a number.")
            if not (1 <= grams <= 5000):
                raise HTTPException(status_code=400, detail="corrected.grams must be between 1 and 5000 g.")
        consent = bool(body.get("consent"))
        images: list[bytes] = []
        if consent and isinstance(body.get("images"), list):
            for raw in body["images"][:3]:
                data = decode_base64_image(raw, settings.max_image_bytes)
                validated = validate_image_bytes(data, max_pixels=settings.max_pixels_before_resize)
                _url, jpeg = compress_for_model(validated, max_side=1024, quality=80)
                images.append(jpeg)
        record = {
            "analysis_id": body.get("analysis_id"),
            "user_id": body.get("user_id"),
            "original": body.get("original") if isinstance(body.get("original"), dict) else None,
            "corrected": corrected,
            "weight_source": body.get("weight_source", "guess"),
            "consent_to_train": consent,
            "app_version": body.get("app_version"),
        }
        if record["weight_source"] not in ("scale", "reference", "guess"):
            record["weight_source"] = "guess"
        saved = feedback.add(record, images=images, consent=consent)
        return {
            "success": True,
            "feedback_id": saved["feedback_id"],
            "weight_source": saved["weight_source"],
            "consent_to_train": saved["consent_to_train"],
            "images_saved": len(saved.get("images", [])),
        }

    @app.get("/v1/feedback/stats")
    def feedback_stats(x_api_key: str | None = Header(default=None)):
        require_auth(x_api_key)
        return {"success": True, **feedback.stats()}

    @app.get("/v1/db/search")
    def db_search(q: str = "", limit: int = 10, x_api_key: str | None = Header(default=None)):
        require_auth(x_api_key)
        query = q.strip().lower()
        if not query:
            return {"success": True, "results": []}
        scored = []
        for food in db.foods:
            hay = " ".join([food["name"], *food.get("aliases", [])]).lower()
            if query in hay:
                rank = 0 if food["name"].lower().startswith(query) else 1
                scored.append((rank, len(food["name"]), food))
        scored.sort(key=lambda t: (t[0], t[1]))
        results = [
            {
                "name": f["name"],
                "per_100g": f["per_100g"],
                "servings_g": f["servings_g"],
                "density_g_per_ml": f["density_g_per_ml"],
                "category": f["category"],
                "source": f["source"],
            }
            for _, _, f in scored[: max(1, min(50, limit))]
        ]
        return {"success": True, "results": results}

    @app.get("/v1/cache/stats")
    def cache_stats(x_api_key: str | None = Header(default=None)):
        require_auth(x_api_key)
        return {"success": True, "entries": cache.size()}

    return app


app = create_app()
