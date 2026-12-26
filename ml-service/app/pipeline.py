"""End-to-end analysis pipeline.

Stages:
  1. validate images            (main.py + image_validation.py)
  2. detect food items          (vision_provider.py)
  3. segment / relative depth   (depth.py, per-item depth statistics)
  4. identify food + ingredients(vision_provider.py + nutrition.py matching)
  5. estimate physical dimensions (portion.py: reference / AR / multi-angle)
  6. estimate volume + density  (portion.py)
  7. predict portion weight     (portion.py / trained regressor)
  8. look up nutrition per 100 g(nutrition.py + data/nutrition_db.json)
  9. calculate calories/macros/fibre + calorie range
 10. return confidence + weight range
"""
from __future__ import annotations

import logging
import time
import uuid
from concurrent.futures import ThreadPoolExecutor

from .depth import DepthEstimator, DepthResult, box_depth_stats
from .nutrition import NutritionDatabase, calculate_nutrition
from .portion import PortionContext, PortionEstimator
from .vision_provider import GeminiVisionProvider

log = logging.getLogger("ml-service.pipeline")


class AnalysisPipeline:
    def __init__(
        self,
        db: NutritionDatabase,
        vision: GeminiVisionProvider,
        depth: DepthEstimator,
        portion_model,
        model_versions: dict,
    ):
        self.db = db
        self.vision = vision
        self.depth = depth
        self.portion_model = portion_model
        self.portion = PortionEstimator(portion_model=portion_model)
        self.model_versions = model_versions

    def run(
        self,
        validated_images: list,
        jpeg_images: list[bytes],
        scan_mode: str,
        measured_grams: float | None,
        reference_object: dict | None,
        ar_measurement: dict | None,
    ) -> dict:
        analysis_id = uuid.uuid4().hex[:16]
        timings: dict[str, float] = {}
        stages: dict[str, str] = {}
        warnings: list[str] = []

        for img in validated_images:
            warnings.extend(img.warnings)

        # Stage 2 + 4: detection and identification (all views to the model).
        # Depth is only used by the trained portion regressor for single-item
        # Quick scans, so start it alongside the vision call (wall-clock is
        # max(vision, depth), not the sum) and never wait long for it.
        use_depth = scan_mode == "quick" and self.depth.available
        pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="depth") if use_depth else None
        depth_started = time.perf_counter()
        depth_future = pool.submit(self.depth.estimate, validated_images[0].image) if pool else None
        t0 = time.perf_counter()
        try:
            provider_payload, vision_meta = self.vision.identify(jpeg_images, scan_mode)
        except Exception:
            if pool:
                pool.shutdown(wait=False, cancel_futures=True)
            raise
        timings["vision_identify_ms"] = round((time.perf_counter() - t0) * 1000, 1)
        stages["identify"] = "ok"
        stages["detect"] = "ok"
        log.info(
            "vision identified %s item(s): %s; reference_object=%s",
            len(provider_payload.get("items") or []),
            [(i.get("name"), i.get("estimated_grams"), i.get("confidence")) for i in (provider_payload.get("items") or [])],
            (provider_payload.get("reference_object") or {}).get("type"),
        )
        model_versions = dict(self.model_versions)
        model_versions["vision_model"] = vision_meta["model"]

        if not provider_payload.get("food_detected") or not provider_payload.get("items"):
            if pool:
                pool.shutdown(wait=False, cancel_futures=True)
            timings["depth_ms"] = 0.0
            stages["segment"] = "skipped"
            stages["portion"] = "skipped"
            stages["nutrition"] = "skipped"
            return {
                "success": True,
                "analysis_id": analysis_id,
                "scan_mode": scan_mode,
                "food_detected": False,
                "image_type": provider_payload.get("image_type", "non_food"),
                "confidence": provider_payload.get("confidence", 0.0),
                "items": [],
                "message": provider_payload.get("message")
                or (
                    "Image is unclear. Please retake with better lighting."
                    if provider_payload.get("image_type") == "unclear"
                    else "No food detected. Please take a clear photo of your food."
                ),
                "nutrition_available": False,
                "total": {"calories": 0, "protein": 0, "carbs": 0, "fat": 0, "fibre": 0, "calorie_range": {"low": 0, "high": 0}},
                "warnings": warnings,
                "pipeline": {"stages": stages, "model_versions": model_versions, "timings_ms": timings},
            }

        # Stage 3 + 5-7: collect the depth result if it finished within the
        # short wait budget. A slow depth pass must never hold up the result.
        # When skipped, portion estimation uses the honest visual/standard
        # serving estimate and reports the wider weight range.
        depth_result = DepthResult(
            available=False,
            width=validated_images[0].image.width,
            height=validated_images[0].image.height,
            map=None,
            latency_ms=0.0,
            model_version="skipped" if not use_depth else self.depth.model_version,
            reason=None if not use_depth else "Depth pass exceeded the wait budget.",
        )
        if pool and depth_future is not None:
            try:
                # Short wait only: if depth finished alongside vision, use it;
                # otherwise return without it rather than delaying the user.
                depth_result = depth_future.result(timeout=1.0)
            except Exception:
                depth_result = DepthResult(
                    available=False,
                    width=validated_images[0].image.width,
                    height=validated_images[0].image.height,
                    map=None,
                    latency_ms=0.0,
                    model_version=self.depth.model_version,
                    reason="Depth pass exceeded the wait budget.",
                )
            finally:
                pool.shutdown(wait=False, cancel_futures=True)
        timings["depth_ms"] = depth_result.latency_ms
        stages["segment"] = "ok" if depth_result.available else "unavailable"
        model_versions["depth_model"] = depth_result.model_version
        if not depth_result.available and depth_result.reason and use_depth:
            warnings.append("Relative depth is unavailable; portion uses visual and standard-serving estimates.")

        # Reference object may come from the app (user picked one) or from the
        # vision model (auto-detected). App input wins.
        ref = reference_object or provider_payload.get("reference_object")
        if ref and not ref.get("type"):
            ref = None
        ctx = PortionContext(
            scan_mode=scan_mode,
            measured_grams=measured_grams,
            ar_measurement=ar_measurement,
            reference_object=ref,
            image_count=len(jpeg_images),
        )

        # Precision mode sends all views in the single vision request above,
        # so the model already sees every angle. We intentionally do NOT make
        # extra per-view calls (that multiplied latency by 3-4x for little
        # gain); `ctx.views` stays empty and the portion estimator uses the
        # honest multi-angle branch based on image_count.

        item_count = len(provider_payload["items"])

        # Trained portion regressor: trained on single-dish overhead frames, so
        # apply it only when exactly one food item is detected and depth is
        # available. Features match training/features.py exactly.
        model_version = "untrained"
        if self.portion_model is not None and getattr(self.portion_model, "available", False):
            model_version = self.portion_model.version
            if depth_result.available and item_count == 1:
                try:
                    from .features_inference import features_for_portion_model

                    item0 = provider_payload["items"][0]
                    feats = features_for_portion_model(
                        validated_images[0].image,
                        depth_result.map,
                        item0.get("bbox"),
                        max(1, len(item0.get("ingredients") or [])),
                    )
                    ctx.model_grams = self.portion_model.predict(feats)
                except Exception:
                    ctx.model_grams = None
        model_versions["portion_model"] = model_version

        items_out: list[dict] = []
        totals = {"calories": 0, "protein": 0.0, "carbs": 0.0, "fat": 0.0, "fibre": 0.0}
        total_range_low = 0
        total_range_high = 0
        t0 = time.perf_counter()

        for idx, item in enumerate(provider_payload["items"]):
            food = self.db.find(item["name"])
            match = self.db.lookup(item["name"])
            depth_stats = box_depth_stats(depth_result, item.get("bbox"))

            portion = self.portion.estimate(
                provider_grams=item["estimated_grams"],
                identification_confidence=item["confidence"],
                food=food,
                bbox=item.get("bbox"),
                depth_stats=depth_stats,
                ctx=ctx,
                item_index=idx,
                item_count=item_count,
                cooking_method=item.get("cooking_method"),
            )
            grams = portion["estimated_grams"]

            ingredients_out: list[dict] = []
            for ing in item.get("ingredients", []):
                ing_food = self.db.find(ing["name"])
                if ing_food:
                    ing_grams = max(1.0, grams * (ing.get("share") or 1.0 / max(1, len(item["ingredients"]))))
                    ing_n = calculate_nutrition(ing_food, ing_grams)
                    ingredients_out.append(
                        {
                            "name": ing["name"],
                            "grams": round(ing_grams),
                            "calories": ing_n["calories"],
                            "protein": ing_n["protein"],
                            "carbs": ing_n["carbs"],
                            "fat": ing_n["fat"],
                            "dbMatch": True,
                        }
                    )
                else:
                    ingredients_out.append(
                        {"name": ing["name"], "grams": 0, "calories": 0, "protein": 0, "carbs": 0, "fat": 0, "dbMatch": False}
                    )

            nutrition_source = "unavailable"
            nutrition_conf = 0.0
            nutrition_details = match.details
            item_calories = item_protein = item_carbs = item_fat = item_fibre = 0.0
            calorie_range = {"low": 0, "high": 0}
            per100g = {"calories": 0, "protein": 0, "carbs": 0, "fat": 0, "fibre": 0}

            if food is not None:
                n = calculate_nutrition(
                    food,
                    grams,
                    cooking_method=item.get("cooking_method"),
                    hidden_ingredients=item.get("hidden_ingredients"),
                )
                nutrition_source = match.source
                nutrition_conf = 1.0 if match.source == "verified" else 0.5
                item_calories, item_protein, item_carbs, item_fat, item_fibre = (
                    n["calories"], n["protein"], n["carbs"], n["fat"], n["fibre"],
                )
                calorie_range = n["calorie_range"]
                per100g = n["per_100g"]
            elif ingredients_out:
                # Ingredient-based calculation from matched ingredient entries.
                matched = [i for i in ingredients_out if i["dbMatch"]]
                if matched and sum(i["grams"] for i in matched) >= 0.3 * grams:
                    item_calories = sum(i["calories"] for i in matched)
                    item_protein = round(sum(i["protein"] for i in matched), 1)
                    item_carbs = round(sum(i["carbs"] for i in matched), 1)
                    item_fat = round(sum(i["fat"] for i in matched), 1)
                    nutrition_source = "ingredient-based"
                    nutrition_conf = round(0.75 * len(matched) / len(ingredients_out), 2)
                    nutrition_details = f"Calculated from {len(matched)}/{len(ingredients_out)} matched ingredients."
                    if grams > 0:
                        per100g = {
                            "calories": round(item_calories * 100 / grams, 1),
                            "protein": round(item_protein * 100 / grams, 2),
                            "carbs": round(item_carbs * 100 / grams, 2),
                            "fat": round(item_fat * 100 / grams, 2),
                            "fibre": 0.0,
                        }
                    calorie_range = {
                        "low": round(item_calories * 0.85),
                        "high": round(item_calories * 1.35),
                    }
                    # Marking this as ingredient-based means it is not a direct DB match.
                    food = None
                    match.matched = True  # used for the availability check below

            available = nutrition_source != "unavailable"
            if food is None and not available:
                nutrition_details = f'No nutrition data for "{item["name"]}". Please correct the food name or enter it manually.'
            if available:
                totals["calories"] += item_calories
                totals["protein"] += item_protein
                totals["carbs"] += item_carbs
                totals["fat"] += item_fat
                totals["fibre"] += item_fibre
                total_range_low += calorie_range["low"]
                total_range_high += calorie_range["high"]

            items_out.append(
                {
                    "name": item["name"],
                    "foodName": food["name"] if food else item["name"],
                    "matched_name": food["name"] if food else None,
                    "quantity": item["quantity"],
                    "estimated_grams": grams,
                    "estimatedGrams": grams,
                    "provider_estimated_grams": item["estimated_grams"],
                    "reference_object_used": (ref or {}).get("type") if portion["scale_source"] == "reference_object" else None,
                    "weight_range": portion["weight_range"],
                    "portion_confidence": portion["portion_confidence"],
                    "portion_confidence_label": portion["portion_confidence_label"],
                    "scale_source": portion["scale_source"],
                    "scale_basis": portion["scale_basis"],
                    "standard_portions": portion["standard_portions"],
                    "confidence": item["confidence"],
                    "cooking_method": item.get("cooking_method"),
                    "visual_cue": item.get("visual_cue", ""),
                    "hidden_ingredients": item.get("hidden_ingredients", []),
                    "calories": round(item_calories) if available else 0,
                    "protein": round(item_protein, 1) if available else 0,
                    "carbs": round(item_carbs, 1) if available else 0,
                    "fat": round(item_fat, 1) if available else 0,
                    "fibre": round(item_fibre, 1) if available else 0,
                    "calorie_range": calorie_range,
                    "per_100g": per100g,
                    "dbMatch": nutrition_source == "verified",
                    "nutritionSource": nutrition_source,
                    "nutritionConfidence": nutrition_conf,
                    "nutritionDetails": nutrition_details,
                    "ingredients": ingredients_out or None,
                    "nutritionLookupFailed": not available,
                    "bbox": item.get("bbox"),
                    "depth": depth_stats,
                }
            )

        timings["portion_nutrition_ms"] = round((time.perf_counter() - t0) * 1000, 1)
        stages["portion"] = "ok"
        stages["nutrition"] = "ok" if any(i["nutritionSource"] != "unavailable" for i in items_out) else "partial"

        overall_conf = provider_payload.get("confidence", 0.0)
        low_items = [
            i for i in items_out
            if i["confidence"] < 0.6 or i["portion_confidence_label"] == "low" or i["nutritionSource"] == "unavailable"
        ]
        needs_confirmation = bool(low_items) or overall_conf < 0.6
        if needs_confirmation:
            warnings.append("Low confidence: confirm the food and weight before adding it to your diary.")
        if not depth_result.available:
            stages["depth"] = "unavailable"
        else:
            stages["depth"] = "ok"

        return {
            "success": True,
            "analysis_id": analysis_id,
            "scan_mode": scan_mode,
            "food_detected": True,
            "image_type": "food",
            "confidence": overall_conf,
            "needs_confirmation": needs_confirmation,
            "items": items_out,
            "message": provider_payload.get("message"),
            "nutrition_available": any(i["nutritionSource"] != "unavailable" for i in items_out),
            "total": {
                "calories": round(totals["calories"]),
                "protein": round(totals["protein"], 1),
                "carbs": round(totals["carbs"], 1),
                "fat": round(totals["fat"], 1),
                "fibre": round(totals["fibre"], 1),
                "calorie_range": {"low": round(total_range_low), "high": round(total_range_high)},
            },
            "warnings": warnings,
            "pipeline": {
                "stages": stages,
                "model_versions": model_versions,
                "timings_ms": timings,
            },
        }
