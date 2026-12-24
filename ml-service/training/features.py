"""Feature extraction for the portion-weight regressor.

Shared feature contract between training (Nutrition5k overhead RGB + raw
RealSense depth) and inference (phone photo + Depth Anything V2 relative
depth). Features are deliberately image-only so they can be computed on both:

  [0] food area fraction of the image
  [1] mean normalized relative depth inside the food region
  [2] foreground ratio (foreground pixels / food bbox area)
  [3] food bbox width (normalized)
  [4] food bbox height (normalized)
  [5..7] mean R, G, B inside the food region (0-1)
  [8..10] std R, G, B inside the food region
  [11] log1p(number of ingredients)
  [12] bbox aspect ratio (height / width)
  [13] normalized depth spread (p90 - p10) inside the food region
"""
from __future__ import annotations

import csv
import math
from pathlib import Path

import numpy as np
from PIL import Image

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


def _norm01(values: np.ndarray) -> np.ndarray:
    lo, hi = np.percentile(values, [2, 98])
    if hi - lo < 1e-6:
        return np.zeros_like(values, dtype=np.float32)
    return np.clip((values - lo) / (hi - lo), 0.0, 1.0).astype(np.float32)


def features_from_realsense(rgb_path: Path, depth_path: Path, n_ingredients: int) -> np.ndarray | None:
    """Extract the shared feature vector from a Nutrition5k dish frame."""
    try:
        rgb = np.asarray(Image.open(rgb_path).convert("RGB").resize((320, 240)), dtype=np.float32) / 255.0
        depth = np.asarray(Image.open(depth_path).resize((320, 240), Image.Resampling.BILINEAR), dtype=np.float32)
    except Exception:
        return None
    # Raw depth is millimetres (uint16). 0 and 65535 are invalid pixels.
    valid = (depth > 100.0) & (depth < 60000.0)
    if valid.mean() < 0.2:
        return None
    d = depth.copy()
    d[~valid] = np.nan
    # Table plane ~ farther 85th percentile; food sits closer to the camera.
    table = float(np.nanpercentile(d[valid], 85))
    food_mask = valid & (depth < table - 20.0) & (depth > table - 300.0)
    if food_mask.mean() < 0.005:
        # No clear food block above the table: use the nearer half of pixels.
        threshold = float(np.nanpercentile(d[valid], 35))
        food_mask = valid & (depth < threshold)
    if food_mask.mean() < 0.002:
        return None
    ys, xs = np.where(food_mask)
    h, w = depth.shape
    y1, y2, x1, x2 = int(ys.min()), int(ys.max()) + 1, int(xs.min()), int(xs.max()) + 1
    if y2 - y1 < 2 or x2 - x1 < 2:
        return None
    # Inverse depth (near = high), normalized to [0,1] across the image, same
    # semantic as the Depth Anything output used at inference.
    inv = np.zeros_like(depth, dtype=np.float32)
    inv[valid] = 1.0 / np.maximum(depth[valid], 1.0)
    rel = _norm01(inv[valid]) if valid.sum() else np.zeros(1, dtype=np.float32)
    rel_map = np.zeros_like(depth, dtype=np.float32)
    rel_map[valid] = rel
    region_rel = rel_map[food_mask]
    bbox_area = max(1, (y2 - y1) * (x2 - x1))
    area_fraction = float(food_mask.mean())
    foreground_ratio = float(food_mask.sum() / bbox_area)
    bbox_w = (x2 - x1) / w
    bbox_h = (y2 - y1) / h
    food_rgb = rgb[food_mask]
    mean_rgb = food_rgb.mean(axis=0)
    std_rgb = food_rgb.std(axis=0)
    spread = float(np.percentile(region_rel, 90) - np.percentile(region_rel, 10)) if region_rel.size else 0.0
    return np.array(
        [
            area_fraction,
            float(region_rel.mean()) if region_rel.size else 0.0,
            foreground_ratio,
            bbox_w,
            bbox_h,
            float(mean_rgb[0]),
            float(mean_rgb[1]),
            float(mean_rgb[2]),
            float(std_rgb[0]),
            float(std_rgb[1]),
            float(std_rgb[2]),
            math.log1p(max(0, n_ingredients)),
            bbox_h / max(bbox_w, 1e-4),
            spread,
        ],
        dtype=np.float32,
    )


def features_at_inference(
    image_rgb: np.ndarray,
    depth_map: np.ndarray | None,
    bbox: list[float] | None,
    n_ingredients: int,
) -> np.ndarray | None:
    """Same feature contract for a phone photo + Depth Anything relative map.

    `image_rgb` is float32 0-1 in HxWx3. `bbox` is normalized [y1,x1,y2,x2]
    in 0-1000 (or 0-1). `depth_map` is a normalized inverse-depth map in 0-1
    (higher = closer) or None.
    """
    h, w = image_rgb.shape[:2]
    if h < 8 or w < 8:
        return None
    if bbox and len(bbox) == 4:
        vals = [float(v) for v in bbox]
        scale = 1000.0 if max(vals) > 1.5 else 1.0
        y1 = int(max(0, min(h - 1, vals[0] / scale * h)))
        x1 = int(max(0, min(w - 1, vals[1] / scale * w)))
        y2 = int(max(y1 + 2, min(h, vals[2] / scale * h)))
        x2 = int(max(x1 + 2, min(w, vals[3] / scale * w)))
    else:
        y1, x1, y2, x2 = 0, 0, h, w
    region_rgb = image_rgb[y1:y2, x1:x2]
    bbox_w = (x2 - x1) / w
    bbox_h = (y2 - y1) / h
    if depth_map is None:
        return None
    region_depth = depth_map[y1:y2, x1:x2]
    threshold = float(np.percentile(depth_map, 60))
    fg = region_depth >= threshold
    area_fraction = float(region_depth.size / depth_map.size * (fg.mean() if fg.size else 0.0))
    foreground_ratio = float(fg.mean()) if fg.size else 0.0
    fg_depth = region_depth[fg]
    mean_rel = float(fg_depth.mean()) if fg_depth.size else float(region_depth.mean())
    spread = float(np.percentile(fg_depth, 90) - np.percentile(fg_depth, 10)) if fg_depth.size else 0.0
    mean_rgb = region_rgb.reshape(-1, 3).mean(axis=0)
    std_rgb = region_rgb.reshape(-1, 3).std(axis=0)
    return np.array(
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
            math.log1p(max(0, n_ingredients)),
            bbox_h / max(bbox_w, 1e-4),
            spread,
        ],
        dtype=np.float32,
    )


def build_feature_table(dataset_dir: Path) -> Path:
    meta_path = dataset_dir / "metadata_sample.csv"
    out_path = dataset_dir / "features.csv"
    rows = []
    missing = 0
    with meta_path.open(encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            dish_id = row["dish_id"]
            rgb_path = dataset_dir / "rgb" / f"{dish_id}.png"
            depth_path = dataset_dir / "depth" / f"{dish_id}.png"
            if not rgb_path.exists() or not depth_path.exists():
                missing += 1
                continue
            vec = features_from_realsense(rgb_path, depth_path, int(float(row.get("n_ingredients", 0))))
            if vec is None:
                missing += 1
                continue
            out = {"dish_id": dish_id, "total_mass_g": row["total_mass_g"], "total_calories": row["total_calories"]}
            out["n_ingredients"] = row.get("n_ingredients", "0")
            out["ingredient_names"] = row.get("ingredient_names", "")
            for name, value in zip(FEATURE_NAMES, vec):
                out[name] = float(value)
            rows.append(out)
    if not rows:
        raise RuntimeError(
            "No feature rows built. Run download_nutrition5k_sample.py first and check the dataset folder."
        )
    with out_path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)
    print(f"Wrote {len(rows)} feature rows to {out_path} (skipped {missing} dishes)")
    return out_path


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent
    build_feature_table(root / "datasets" / "nutrition5k_sample")
