"""Relative depth estimation with Depth Anything V2 (Small, ONNX, CPU).

ONNX Runtime runs the quantized model without PyTorch. The output is
*relative* inverse depth (higher = closer). It is not metric depth and the
code never treats it as centimetres. It is used for:
  - foreground detection (which pixels belong to the food),
  - a relative volume proxy per detected item (pixel area x depth thickness),
  - reducing the weight when an item sits far from the camera relative to a
    reference object.

If the model file is absent, depth is simply unavailable and the pipeline
continues with standard-portion estimation.
"""
from __future__ import annotations

import logging
import time
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image

log = logging.getLogger("ml-service.depth")

IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)
INPUT_SIZE = 392


@dataclass
class DepthResult:
    available: bool
    width: int
    height: int
    # Normalized inverse depth in [0, 1]; higher = closer to camera.
    map: np.ndarray | None
    latency_ms: float
    model_version: str
    reason: str | None = None


class DepthEstimator:
    def __init__(self, model_path: Path, input_size: int = INPUT_SIZE):
        self.model_path = model_path
        self.input_size = max(256, int(input_size))
        self._session = None
        self._input_name = "pixel_values"
        self.model_version = "unavailable"
        if model_path.exists():
            try:
                import onnxruntime as ort

                opts = ort.SessionOptions()
                opts.intra_op_num_threads = 2
                opts.inter_op_num_threads = 1
                self._session = ort.InferenceSession(
                    str(model_path), sess_options=opts, providers=["CPUExecutionProvider"]
                )
                self._input_name = self._session.get_inputs()[0].name
                self.model_version = "depth-anything-v2-small-int8-onnx"
                log.info("Loaded depth model %s", model_path)
            except Exception as exc:  # pragma: no cover - depends on local model
                log.warning("Depth model failed to load: %s", exc)
                self._session = None

    @property
    def available(self) -> bool:
        return self._session is not None

    def estimate(self, image: Image.Image) -> DepthResult:
        start = time.perf_counter()
        if self._session is None:
            return DepthResult(
                available=False,
                width=image.width,
                height=image.height,
                map=None,
                latency_ms=0.0,
                model_version="unavailable",
                reason="Depth Anything V2 model file is not installed. Run tools/download_models.py.",
            )
        try:
            resized = image.convert("RGB").resize((self.input_size, self.input_size), Image.Resampling.BILINEAR)
            arr = np.asarray(resized, dtype=np.float32) / 255.0
            arr = (arr - IMAGENET_MEAN) / IMAGENET_STD
            tensor = np.transpose(arr, (2, 0, 1))[None, ...].astype(np.float32)
            outputs = self._session.run(None, {self._input_name: tensor})
            pred = np.asarray(outputs[0], dtype=np.float32).squeeze()
            if pred.ndim != 2 or pred.size == 0:
                raise ValueError("unexpected depth output shape")
            # Normalize to [0, 1] using robust percentiles.
            lo, hi = np.percentile(pred, [2, 98])
            if hi - lo < 1e-6:
                norm = np.zeros_like(pred)
            else:
                norm = np.clip((pred - lo) / (hi - lo), 0.0, 1.0)
            depth_img = Image.fromarray((norm * 255).astype(np.uint8)).resize(
                (image.width, image.height), Image.Resampling.BILINEAR
            )
            full = np.asarray(depth_img, dtype=np.float32) / 255.0
            return DepthResult(
                available=True,
                width=image.width,
                height=image.height,
                map=full,
                latency_ms=round((time.perf_counter() - start) * 1000, 1),
                model_version=self.model_version,
            )
        except Exception as exc:  # pragma: no cover - runtime safety
            log.warning("Depth inference failed: %s", exc)
            return DepthResult(
                available=False,
                width=image.width,
                height=image.height,
                map=None,
                latency_ms=round((time.perf_counter() - start) * 1000, 1),
                model_version=self.model_version,
                reason="Depth inference failed on this image.",
            )


def box_depth_stats(depth: DepthResult, box: list[float] | None) -> dict | None:
    """Relative depth statistics inside a normalized [ymin,xmin,ymax,xmax] box."""
    if not depth.available or depth.map is None:
        return None
    h, w = depth.map.shape
    if box and len(box) == 4:
        y1, x1, y2, x2 = box
        # Gemini boxes are normalized to 0-1000.
        if max(box) > 1.5:
            y1, x1, y2, x2 = y1 / 1000, x1 / 1000, y2 / 1000, x2 / 1000
        y1, y2 = max(0.0, min(y1, y2)), min(1.0, max(y1, y2))
        x1, x2 = max(0.0, min(x1, x2)), min(1.0, max(x1, x2))
        if y2 - y1 < 0.01 or x2 - x1 < 0.01:
            return None
        region = depth.map[int(y1 * h) : int(y2 * h), int(x1 * w) : int(x2 * w)]
    else:
        region = depth.map
    if region.size == 0:
        return None
    foreground_threshold = float(np.percentile(depth.map, 55))
    fg = region[region >= foreground_threshold]
    area_fraction = float(region.size / depth.map.size)
    mean_rel = float(region.mean())
    fg_ratio = float(fg.size / region.size)
    # Relative volume proxy: area x average foreground thickness. Unitless.
    volume_proxy = area_fraction * fg_ratio * max(0.05, float(fg.mean()) if fg.size else mean_rel)
    return {
        "area_fraction": round(area_fraction, 4),
        "mean_relative_depth": round(mean_rel, 4),
        "foreground_ratio": round(fg_ratio, 4),
        "relative_volume_proxy": round(volume_proxy, 5),
    }
