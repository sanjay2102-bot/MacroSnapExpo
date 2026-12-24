# Model evaluation and selection

This document records which models were considered, the criteria used, and
what is actually running in the pipeline. No model was selected only because
it is popular; each choice is limited by real constraints: CPU-only hosting,
low RAM, Expo Go compatibility, licensing, and inference cost.

## Requirements

- Runs on a normal CPU server (no GPU) for an affordable deployment.
- Small enough to load in under ~4 GB RAM.
- Real inference on real image bytes. No random or hard-coded predictions.
- Must identify Indian mixed dishes and multiple items on one plate, not
  only 101 Western food classes.
- Must provide relative depth or geometry for portion estimation.
- Licences must allow the intended use, or be documented as a blocker.

## Candidates

| Model | Task | Size / speed on CPU | Accuracy notes | Licence | Decision |
|---|---|---|---|---|---|
| Gemini multimodal (3.x flash tier) | Detection + dish name + ingredients + cooking method + visual portion cue | API call, ~2-30 s | Strong on mixed Indian dishes, sides, and real-world photos; returns structured JSON with boxes | Commercial API terms; key stays on the server | **Used** for stage 2/4 (detect + identify). Reliable on dishes that Food-101 cannot name. |
| Depth Anything V2 Small (INT8 ONNX) | Relative depth | 26 MB, ~1-3 s at 518x518 on CPU | Good relative depth; **not metric** | Model code Apache-2.0; weights have non-commercial conditions (see model card). Check before commercial use. | **Used** for stage 3/5-6 (foreground + relative volume proxy). Never converted to centimetres. |
| SAM 2 | Class-agnostic segmentation | ~300 MB+ encoder, multi-GB RAM, slow on CPU | Very good masks | Apache-2.0 (code), model licence terms apply | **Rejected for now**: too heavy for a free/low-cost CPU instance. Revisit on GPU or with a smaller distilled variant. |
| YOLO11 / YOLOv8 (COCO) | Food detection | ~6-50 MB, 50-300 ms CPU | Only 10 COCO food classes (banana, apple, sandwich, pizza, cake, ...). Misses biryani, dosa, idli, curry, roti. | AGPL-3.0 (Ultralytics) or paid licence | **Rejected**: poor coverage of Indian food and AGPL is a deployment cost/risk. |
| Food-101 classifier (Swin/ONNX) | 101-class dish classification | ~350 MB, 300 ms-2 s CPU | Good on its 101 classes, useless for most Indian dishes and "not food" | Research-oriented dataset terms | **Not deployed**: low value compared with the multimodal model. Slot can be added if a licence-clean checkpoint is needed. |
| UECFoodPixComplete | Segmentation/detection research dataset | Dataset ~1 GB | Japanese food focus | Research-only terms | **Training data candidate only**, not used in this build (licence blocks commercial training). |
| XGBoost / LightGBM / HistGradientBoosting | Portion-weight regression | <1 MB, <10 ms | Depends on features and data | XGBoost/LightGBM permissive; scikit-learn BSD | **Used** HistGradientBoostingRegressor (no extra native dependency) and exported to ONNX. |
| ARKit / ARCore | Metric dimensions on device | Native | Accurate when supported | Platform SDKs | **Supported by API**, not available in Expo Go. A development build is required for native AR. Quick/Precision fall back cleanly. |

## Why this combination

- A single strong vision model does detection and identification. Stacking
  YOLO + Food-101 + SAM on top did not add accuracy for mixed Indian plates,
  but added hundreds of megabytes, seconds of latency, and licence risk.
- Depth Anything V2 Small is the only depth model that fits a small CPU
  instance. It gives relative depth, which is useful for separating food from
  the table and for relative volume shares, but **not** for absolute size.
- The portion model is a small gradient-boosted regressor trained on real
  Nutrition5k dish frames. It is blended with the vision estimate and a
  standard-serving prior; it never replaces scale measurements.
- Exact weights come from the user's kitchen scale. That is the only source
  treated as exact.

## Measured performance

See `models/portion/metrics.json` for the reproducible numbers and
`PROGRESS.md` for a summary. Trained on 191 dishes, validated on 40 and tested
on 42 held-out Nutrition5k dishes (no leakage). On the test split the model
had MAE 81.4 g and MAPE 40.7%, versus MAE 129.0 g for a fixed 150 g baseline.
This is a small sample and the train/inference domain differs (overhead
RealSense frames vs phone photos), so the production weight still comes with
a range and a confidence label.

## Not measured yet

- Food classification accuracy on a labelled, diverse phone-photo test set.
  The smoke test checks only that real photos produce plausible, well-formed
  results and that a non-food photo is rejected.
- Calorie error against kitchen-scale ground truth for the full app.
  `EVALUATION.md` defines the protocol; it has not been run at scale.
