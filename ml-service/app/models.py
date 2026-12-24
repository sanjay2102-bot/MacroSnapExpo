"""Model registry and optional trained portion regressor."""
from __future__ import annotations

import json
import logging
import math
from pathlib import Path

import numpy as np

log = logging.getLogger("ml-service.models")

# Must match ml-service/training/features.py FEATURE_NAMES order.
FEATURE_NAMES = [
    "area_fraction",
    "mean_relative_depth",
    "foreground_ratio",
    "bbox_width_norm",
    "bbox_height_norm",
    "mean_r",
    "mean_g",
    "mean_b",
    "std_r",
    "std_g",
    "std_b",
    "log_n_ingredients",
    "aspect_ratio",
    "depth_spread",
]
PRIOR_GRAMS = 150.0


class TrainedPortionRegressor:
    """ONNX regressor trained on Nutrition5k overhead frames.

    Predicts log(grams / 150) from image-only features, so the same features
    can be computed from a phone photo + Depth Anything relative depth map.
    If the ONNX file is missing or not deployed, the pipeline uses the
    physical/prior estimator and reports the model as untrained.
    """

    def __init__(self, model_path: Path):
        self.available = False
        self.version = "untrained"
        self._session = None
        self._input_name = "features"
        if not model_path.exists():
            return
        try:
            import onnxruntime as ort

            self._session = ort.InferenceSession(str(model_path), providers=["CPUExecutionProvider"])
            self._input_name = self._session.get_inputs()[0].name
            self.available = True
            self.version = f"portion-n5k-hgb ({model_path.stat().st_size // 1024} KB)"
            log.info("Loaded portion regressor %s", model_path)
        except Exception as exc:  # pragma: no cover
            log.warning("Portion regressor failed to load: %s", exc)

    def predict(self, features: np.ndarray | None) -> float | None:
        if not self.available or self._session is None or features is None:
            return None
        try:
            x = np.asarray(features, dtype=np.float32).reshape(1, len(FEATURE_NAMES))
            out = self._session.run(None, {self._input_name: x})[0]
            log_ratio = float(np.asarray(out).squeeze())
            if not math.isfinite(log_ratio):
                return None
            grams = PRIOR_GRAMS * math.exp(max(-2.0, min(2.0, log_ratio)))
            return max(5.0, min(3000.0, grams))
        except Exception as exc:  # pragma: no cover
            log.warning("Portion regressor inference failed: %s", exc)
            return None


def load_registry(models_dir: Path) -> dict:
    path = models_dir / "registry.json"
    if not path.exists():
        return {"schema": 1, "models": {}}
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {"schema": 1, "models": {}}
