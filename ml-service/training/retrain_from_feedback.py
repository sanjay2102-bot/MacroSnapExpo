"""
Periodic retraining from consented, verified user corrections.

Safety rules:
  - Only feedback rows with consent_to_train=true AND stored images are used.
  - Only weights marked `weight_source="scale"` are accepted as labels for
    weight regression; guesses and reference-based estimates are excluded.
  - The model is trained into a staging checkpoint and evaluated on a held
    out split. It replaces the production model ONLY when the new test MAE is
    lower than the current registry's recorded test MAE. Otherwise it is
    written to models/portion/staging/ and left undeployed.
  - This script is meant to run as a scheduled job. Nothing retrains
    automatically at request time.

Usage:
    python training/retrain_from_feedback.py [--min-samples 50]
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
import time
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "app"))
sys.path.insert(0, str(ROOT / "training"))

from features import FEATURE_NAMES  # noqa: E402
from train_portion import PRIOR_GRAMS, metrics, split_indices  # noqa: E402


def collect_feedback_rows(data_dir: Path) -> list[dict]:
    """Builds feature rows from consented corrected images.

    For a corrected feedback image we know the corrected weight but not the
    corrected food box, so the whole image is used as the box and depth
    features are computed with Depth Anything V2 (the same model used at
    inference). This keeps the retraining features consistent with inference.
    """
    feedback_dir = data_dir / "feedback"
    rows: list[dict] = []
    feedback_file = feedback_dir / "feedback.jsonl"
    if not feedback_file.exists():
        return rows
    from depth import DepthEstimator
    from features_inference import features_for_portion_model
    from PIL import Image

    depth = DepthEstimator(ROOT / "models" / "depth-anything-v2-small" / "model_quantized.onnx")
    for line in feedback_file.read_text(encoding="utf-8").splitlines():
        try:
            rec = json.loads(line)
        except json.JSONDecodeError:
            continue
        if not rec.get("consent_to_train") or rec.get("weight_source") != "scale":
            continue
        corrected = rec.get("corrected") or {}
        try:
            grams = float(corrected["grams"])
        except (KeyError, TypeError, ValueError):
            continue
        if not (5 <= grams <= 5000):
            continue
        images = rec.get("images") or []
        if not images:
            continue
        img_path = feedback_dir / "images" / images[0]
        if not img_path.exists():
            continue
        try:
            image = Image.open(img_path).convert("RGB")
            image.thumbnail((640, 640))
            dres = depth.estimate(image)
            feats = features_for_portion_model(image, dres.map, None, len(corrected.get("ingredients") or []))
        except Exception:
            feats = None
        if feats is None:
            continue
        row = {"dish_id": rec.get("feedback_id", "fb"), "total_mass_g": grams}
        for name, value in zip(FEATURE_NAMES, feats):
            row[name] = float(value)
        rows.append(row)
    return rows


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--min-samples", type=int, default=50)
    parser.add_argument("--data-dir", default=str(ROOT / "data"))
    args = parser.parse_args()

    rows = collect_feedback_rows(Path(args.data_dir))
    print(f"Found {len(rows)} consented, scale-measured feedback rows.")
    if len(rows) < args.min_samples:
        print(f"Not enough verified data to retrain (need {args.min_samples}). Production model unchanged.")
        return 0

    import joblib
    from sklearn.ensemble import HistGradientBoostingRegressor

    X = np.array([[float(r[n]) for n in FEATURE_NAMES] for r in rows], dtype=np.float32)
    y = np.array([float(r["total_mass_g"]) for r in rows], dtype=np.float32)
    train_idx, val_idx, test_idx = split_indices(len(y), seed=7)
    model = HistGradientBoostingRegressor(
        max_iter=200, learning_rate=0.06, max_leaf_nodes=15, min_samples_leaf=10,
        l2_regularization=1.0, random_state=7,
    )
    model.fit(X[train_idx], np.log(y[train_idx] / PRIOR_GRAMS))
    pred = PRIOR_GRAMS * np.exp(np.clip(model.predict(X[test_idx]), -2.0, 2.0))
    result = metrics(y[test_idx], pred)

    registry_path = ROOT / "models" / "registry.json"
    registry = json.loads(registry_path.read_text(encoding="utf-8")) if registry_path.exists() else {"models": {}}
    current = (registry.get("models", {}).get("portion_regressor", {}) or {}).get("test_metrics", {})
    current_mae = current.get("mae_g")
    improved = current_mae is None or result["mae_g"] < float(current_mae)

    staging = ROOT / "models" / "portion" / "staging"
    staging.mkdir(parents=True, exist_ok=True)
    stamp = time.strftime("%Y%m%dT%H%M%SZ", time.gmtime())
    joblib.dump({"model": model, "features": FEATURE_NAMES, "prior_grams": PRIOR_GRAMS}, staging / f"checkpoint_{stamp}.joblib")
    (staging / f"metrics_{stamp}.json").write_text(
        json.dumps({"metrics": result, "current_mae_g": current_mae, "improved": bool(improved), "samples": len(rows)}, indent=2),
        encoding="utf-8",
    )
    print("Staging metrics:", json.dumps(result))
    if not improved:
        print(f"New model did not beat current test MAE ({current_mae} g). Not deployed.")
        return 0
    try:
        from skl2onnx import convert_sklearn
        from skl2onnx.common.data_types import FloatTensorType

        onx = convert_sklearn(model, initial_types=[("features", FloatTensorType([None, len(FEATURE_NAMES)]))], target_opset=17)
        production = ROOT / "models" / "portion" / "portion_regressor.onnx"
        tmp = production.with_suffix(".onnx.new")
        tmp.write_bytes(onx.SerializeToString())
        tmp.replace(production)
    except Exception as exc:
        print(f"ONNX export failed; keeping old production model: {exc}")
        return 1
    registry.setdefault("models", {})["portion_regressor"] = {
        "version": f"portion-feedback-hgb-{stamp}",
        "path": "portion/portion_regressor.onnx",
        "features": FEATURE_NAMES,
        "deployed": True,
        "test_metrics": result,
        "trained_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "notes": "Retrained from consented, kitchen-scale-verified user corrections.",
    }
    registry_path.write_text(json.dumps(registry, indent=2), encoding="utf-8")
    print("Promoted new model to production after passing validation gate.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
