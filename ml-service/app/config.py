"""Runtime configuration for the MacroSnap ML service."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _env_int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, str(default)))
    except ValueError:
        return default


@dataclass(frozen=True)
class Settings:
    host: str = os.environ.get("ML_HOST", "127.0.0.1")
    port: int = _env_int("ML_PORT", 8010)
    # Shared secret used by the Node backend. If empty, the service binds to
    # loopback only and auth is disabled for local development.
    api_key: str = os.environ.get("ML_SERVICE_API_KEY", "")
    ai_api_key: str = os.environ.get("AI_API_KEY") or os.environ.get("GEMINI_API_KEY", "")
    vision_models: tuple[str, ...] = tuple(
        m.strip()
        for m in os.environ.get(
            "VISION_MODELS", "gemini-3.5-flash-lite,gemini-3.6-flash"
        ).split(",")
        if m.strip()
    )
    # Per-call timeout. Benchmarks: 3.5-flash-lite ~3-5 s, 3.6-flash ~13 s.
    vision_timeout_seconds: float = float(os.environ.get("VISION_TIMEOUT_SECONDS", "20"))
    # Hard ceiling across all models/retries so a scan always returns.
    vision_total_budget_seconds: float = float(os.environ.get("VISION_TOTAL_BUDGET_SECONDS", "35"))
    # Depth Anything V2 input size. 392 is ~2x faster than 518 on CPU and the
    # relative depth signal is nearly identical for portion/blending purposes.
    depth_input_size: int = _env_int("ML_DEPTH_INPUT_SIZE", 392)
    # Limits
    max_image_bytes: int = _env_int("ML_MAX_IMAGE_BYTES", 8 * 1024 * 1024)
    max_images_per_request: int = _env_int("ML_MAX_IMAGES", 3)
    max_pixels_before_resize: int = _env_int("ML_MAX_PIXELS", 40_000_000)
    max_side_pixels: int = _env_int("ML_MAX_SIDE", 1024)
    jpeg_quality: int = _env_int("ML_JPEG_QUALITY", 85)
    # Cache
    cache_size: int = _env_int("ML_CACHE_SIZE", 128)
    cache_ttl_seconds: int = _env_int("ML_CACHE_TTL_SECONDS", 3600)
    # Paths
    data_dir: Path = field(default_factory=lambda: Path(os.environ.get("ML_DATA_DIR", str(BASE_DIR / "data"))))
    models_dir: Path = field(default_factory=lambda: Path(os.environ.get("ML_MODELS_DIR", str(BASE_DIR / "models"))))

    @property
    def depth_model_path(self) -> Path:
        return self.models_dir / "depth-anything-v2-small" / "model_quantized.onnx"

    @property
    def portion_model_path(self) -> Path:
        return self.models_dir / "portion" / "portion_regressor.onnx"

    @property
    def registry_path(self) -> Path:
        return self.models_dir / "registry.json"


settings = Settings()
