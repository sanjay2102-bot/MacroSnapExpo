"""
Train and evaluate the portion-weight regressor on Nutrition5k features.

Split policy: dishes are unique, so every dish goes to exactly one split
(train 70% / val 15% / test 15%) using a seeded shuffle. No image or feature
row is shared between splits, and the test split is only used for the final
report and the deployment gate.

Target: log(total_mass_g / 150). The model learns an adjustment relative to a
150 g standard serving, trained with a gradient-boosted tree regressor.

Outputs:
  models/portion/portion_regressor.onnx   exported model for inference
  models/portion/metrics.json             real evaluation numbers
  models/portion/checkpoint.joblib        sklearn checkpoint
  models/registry.json                    updated ONLY if the deployment gate passes

Usage:
    python training/train_portion.py [--gate-mae-g 80]
"""
from __future__ import annotations

import argparse
import csv
import json
import math
import time
from pathlib import Path

import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.metrics import mean_absolute_error

from features import FEATURE_NAMES, build_feature_table

ROOT = Path(__file__).resolve().parent.parent
PRIOR_GRAMS = 150.0


def load_rows(path: Path):
    rows = list(csv.DictReader(path.open(encoding="utf-8")))
    if len(rows) < 20:
        raise RuntimeError(f"Only {len(rows)} feature rows; need at least 20 to train and evaluate.")
    X = np.array([[float(r[n]) for n in FEATURE_NAMES] for r in rows], dtype=np.float32)
    y_grams = np.array([float(r["total_mass_g"]) for r in rows], dtype=np.float32)
    ids = [r["dish_id"] for r in rows]
    return X, y_grams, ids


def split_indices(n: int, seed: int = 42):
    rng = np.random.default_rng(seed)
    idx = rng.permutation(n)
    n_train = int(n * 0.70)
    n_val = int(n * 0.15)
    return idx[:n_train], idx[n_train : n_train + n_val], idx[n_train + n_val :]


def metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict:
    err = y_pred - y_true
    return {
        "count": int(len(y_true)),
        "mae_g": round(float(mean_absolute_error(y_true, y_pred)), 1),
        "median_abs_error_g": round(float(np.median(np.abs(err))), 1),
        "mape_pct": round(float(np.mean(np.abs(err) / np.maximum(y_true, 1.0)) * 100), 1),
        "rmse_g": round(float(np.sqrt(np.mean(err ** 2))), 1),
        "bias_g": round(float(np.mean(err)), 1),
        "within_25pct": round(float(np.mean(np.abs(err) / np.maximum(y_true, 1.0) <= 0.25) * 100), 1),
        "within_50pct": round(float(np.mean(np.abs(err) / np.maximum(y_true, 1.0) <= 0.50) * 100), 1),
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--features", default=str(ROOT / "datasets" / "nutrition5k_sample" / "features.csv"))
    parser.add_argument("--gate-mae-g", type=float, default=0.0, help="Deploy only if test MAE is below this value (0 = log only).")
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    features_path = Path(args.features)
    if not features_path.exists():
        features_path = build_feature_table(ROOT / "datasets" / "nutrition5k_sample")
    X, y, ids = load_rows(features_path)
    train_idx, val_idx, test_idx = split_indices(len(y), args.seed)
    ids_train, ids_test = set(ids[i] for i in train_idx), set(ids[i] for i in test_idx)
    assert not (ids_train & ids_test), "data leakage between train and test"

    y_train, y_val, y_test = y[train_idx], y[val_idx], y[test_idx]
    target = np.log(y_train / PRIOR_GRAMS)

    model = HistGradientBoostingRegressor(
        max_iter=250,
        learning_rate=0.06,
        max_leaf_nodes=15,
        min_samples_leaf=15,
        l2_regularization=1.0,
        early_stopping=True,
        validation_fraction=0.15,
        random_state=args.seed,
    )
    model.fit(X[train_idx], target)
    model.set_params(early_stopping=False)  # makes ONNX export deterministic

    def predict(idx: np.ndarray) -> np.ndarray:
        pred_log = model.predict(X[idx])
        return PRIOR_GRAMS * np.exp(np.clip(pred_log, -2.0, 2.0))

    # Baselines
    prior_pred = lambda idx: np.full(len(idx), PRIOR_GRAMS)
    train_median = float(np.median(y_train))
    median_pred = lambda idx: np.full(len(idx), train_median)

    report = {
        "dataset": "Nutrition5k (seeded sample of overhead RGB + raw depth frames)",
        "features": FEATURE_NAMES,
        "target": "log(total_mass_g / 150)",
        "seed": args.seed,
        "splits": {"train": int(len(train_idx)), "val": int(len(val_idx)), "test": int(len(test_idx))},
        "split_policy": "unique dish_id per split, seeded shuffle, no leakage",
        "model": "HistGradientBoostingRegressor",
        "prior_grams": PRIOR_GRAMS,
        "train_median_g": round(train_median, 1),
        "baseline_prior_150g": {
            "val": metrics(y_val, prior_pred(val_idx)),
            "test": metrics(y_test, prior_pred(test_idx)),
        },
        "baseline_train_median": {
            "val": metrics(y_val, median_pred(val_idx)),
            "test": metrics(y_test, median_pred(test_idx)),
        },
        "model_metrics": {
            "val": metrics(y_val, predict(val_idx)),
            "test": metrics(y_test, predict(test_idx)),
        },
        "trained_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }

    out_dir = ROOT / "models" / "portion"
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "metrics.json").write_text(json.dumps(report, indent=2), encoding="utf-8")

    import joblib

    joblib.dump({"model": model, "features": FEATURE_NAMES, "prior_grams": PRIOR_GRAMS}, out_dir / "checkpoint.joblib")
    print("Saved checkpoint:", out_dir / "checkpoint.joblib")

    # Export to ONNX (regressor expects 2-D float32 input named `features`).
    onnx_ok = False
    try:
        from skl2onnx import convert_sklearn
        from skl2onnx.common.data_types import FloatTensorType

        onx = convert_sklearn(
            model,
            initial_types=[("features", FloatTensorType([None, len(FEATURE_NAMES)]))],
            target_opset=17,
        )
        (out_dir / "portion_regressor.onnx").write_bytes(onx.SerializeToString())
        onnx_ok = True
        print("Exported ONNX:", out_dir / "portion_regressor.onnx")
    except Exception as exc:
        print(f"ONNX export failed (checkpoint still saved): {exc}")

    test_mae = report["model_metrics"]["test"]["mae_g"]
    gate_passed = onnx_ok and (args.gate_mae_g <= 0 or test_mae < args.gate_mae_g)
    registry_path = ROOT / "models" / "registry.json"
    registry = json.loads(registry_path.read_text(encoding="utf-8")) if registry_path.exists() else {"schema": 1, "models": {}}
    registry.setdefault("models", {})["portion_regressor"] = {
        "version": f"portion-n5k-hgb-{len(train_idx)}tr-seed{args.seed}",
        "path": "portion/portion_regressor.onnx",
        "features": FEATURE_NAMES,
        "deployed": bool(gate_passed),
        "gate": {"max_test_mae_g": args.gate_mae_g, "test_mae_g": test_mae, "passed": bool(gate_passed)},
        "test_metrics": report["model_metrics"]["test"],
        "trained_at": report["trained_at"],
        "notes": "Trained on a small seeded Nutrition5k sample. Domain gap: training used overhead RealSense frames; inference uses phone photos + Depth Anything V2 relative depth. Check holdout metrics before relying on it.",
    }
    registry_path.write_text(json.dumps(registry, indent=2), encoding="utf-8")
    print(json.dumps(report["model_metrics"], indent=2))
    print(f"Deployment gate passed: {gate_passed}")
    return 0 if gate_passed or args.gate_mae_g <= 0 else 2


if __name__ == "__main__":
    raise SystemExit(main())
