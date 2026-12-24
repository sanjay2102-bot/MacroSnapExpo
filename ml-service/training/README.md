# Portion model training

This folder builds the portion-weight regressor from real, measured data. No
synthetic or random training samples are used.

## Data

| Dataset | What it provides | Licence / access | Used here |
|---|---|---|---|
| Nutrition5k | 5,078 dishes with measured total mass, per-ingredient grams, overhead RGB and depth frames | Google Research dataset. Metadata and frames are publicly readable from `gs://nutrition5k_dataset`. Check the dataset repository licence/terms before commercial use. | **Yes**: seeded sample of 400 dishes, 273 downloaded; 273 usable feature rows. |
| Food-101 | 101 food categories, no weights | Research/academic terms (non-commercial restrictions apply to the images) | Not used for weight training; classification is delegated to the vision model. |
| UECFoodPixComplete | Japanese food detection/segmentation masks | Research-only terms | Not used; licence blocks commercial training. |

The download script writes into `ml-service/datasets/`, which is gitignored.
Do not commit datasets or large model files.

## Pipeline

```bash
cd ml-service
.venv/Scripts/python.exe training/download_nutrition5k_sample.py --samples 400 --workers 8
.venv/Scripts/python.exe training/features.py
.venv/Scripts/python.exe training/train_portion.py --gate-mae-g 100
```

On Linux/macOS use `.venv/bin/python` instead.

1. **Download**: seeded random sample (`--seed 42`) of dishes from both cafe
   metadata files. Only overhead RGB and raw depth are fetched.
2. **Features** (`features.py`): food region from raw depth (food is closer
   than the table plane), bbox, normalized relative depth statistics, RGB
   colour statistics, ingredient count. Features are image-only so the same
   contract can run on phone photos at inference.
3. **Split**: 70/15/15 by unique `dish_id`, seeded shuffle. The script asserts
   that train and test dish IDs do not overlap.
4. **Train**: `HistGradientBoostingRegressor` predicts
   `log(total_mass_g / 150)`. A fixed 150 g prior and the train median are
   reported as baselines.
5. **Evaluate**: MAE (g), median absolute error, MAPE, RMSE, bias, and the
   share of predictions within 25% and 50%.
6. **Export**: sklearn checkpoint (`checkpoint.joblib`, gitignored) and ONNX
   (`portion_regressor.onnx`, 25 KB, committed). `models/registry.json`
   records the version, features, split sizes, metrics and deployment gate.

## Reproducibility

- Seed 42 for sampling, splitting and the model.
- `metrics.json` stores split counts, feature names, target and all metrics.
- The ONNX file is small and committed, so inference does not need
  scikit-learn. The checkpoint allows exact retraining/debugging.

## Retraining from user feedback

```bash
.venv/Scripts/python.exe training/retrain_from_feedback.py --min-samples 50
```

- Uses only feedback rows with `consent_to_train=true` **and** stored images.
- Uses only `weight_source="scale"` labels. Guesses and reference-based
  weights are excluded.
- Writes a staging checkpoint and metrics. It replaces production only when
  the new test MAE beats the current registry MAE. Nothing retrains
  automatically at request time.

## Known limits

- The current sample is small (273 dishes). Test metrics are noisy.
- Nutrition5k uses overhead RealSense frames; inference uses phone photos and
  Depth Anything V2. This domain gap lowers real-world accuracy. The app
  therefore reports a weight range and confidence, and blends the model with
  the vision estimate.
- Training data is mostly Western cafeteria dishes, so Indian dishes are
  under-represented. Priority next step: record consented, scale-measured
  Indian meals through the app and retrain with the gate above.
