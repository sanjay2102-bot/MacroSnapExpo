"""Inference-side feature extraction for the trained portion regressor.

This mirrors training/features.py::features_at_inference and must stay in
sync with app/models.py::FEATURE_NAMES.
"""
from __future__ import annotations

import numpy as np
from PIL import Image


def features_for_portion_model(
    image: Image.Image,
    depth_map: np.ndarray | None,
    bbox: list[float] | None,
    n_ingredients: int,
) -> np.ndarray | None:
    if depth_map is None:
        return None
    from .models import FEATURE_NAMES

    w, h = image.size
    rgb = np.asarray(image.convert("RGB"), dtype=np.float32) / 255.0
    if bbox and len(bbox) == 4:
        vals = [float(v) for v in bbox]
        scale = 1000.0 if max(vals) > 1.5 else 1.0
        y1 = int(max(0, min(h - 1, vals[0] / scale * h)))
        x1 = int(max(0, min(w - 1, vals[1] / scale * w)))
        y2 = int(max(y1 + 2, min(h, vals[2] / scale * h)))
        x2 = int(max(x1 + 2, min(w, vals[3] / scale * w)))
    else:
        y1, x1, y2, x2 = 0, 0, h, w
    region_rgb = rgb[y1:y2, x1:x2]
    bbox_w = (x2 - x1) / w
    bbox_h = (y2 - y1) / h
    region_depth = depth_map[y1:y2, x1:x2]
    if region_depth.size == 0 or region_rgb.size == 0:
        return None
    threshold = float(np.percentile(depth_map, 60))
    fg = region_depth >= threshold
    foreground_ratio = float(fg.mean())
    area_fraction = float(region_depth.size / depth_map.size * foreground_ratio)
    fg_depth = region_depth[fg]
    mean_rel = float(fg_depth.mean()) if fg_depth.size else float(region_depth.mean())
    spread = float(np.percentile(fg_depth, 90) - np.percentile(fg_depth, 10)) if fg_depth.size else 0.0
    flat = region_rgb.reshape(-1, 3)
    mean_rgb = flat.mean(axis=0)
    std_rgb = flat.std(axis=0)
    vec = np.array(
        [
            area_fraction,
            mean_rel,
            foreground_ratio,
            bbox_w,
            bbox_h,
            float(mean_rgb[0]),
            float(mean_rgb[1]),
            float(mean_rgb[2]),
            float(std_rgb[0]),
            float(std_rgb[1]),
            float(std_rgb[2]),
            float(np.log1p(max(0, n_ingredients))),
            bbox_h / max(bbox_w, 1e-4),
            spread,
        ],
        dtype=np.float32,
    )
    assert vec.shape[0] == len(FEATURE_NAMES)
    return vec
