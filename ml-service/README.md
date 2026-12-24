# MacroSnap ML service

A Python FastAPI service that runs the food-recognition and portion-estimation
pipeline behind MacroSnap. It is separate from the Node API so inference
models, Python packages and CPU/memory needs can be scaled and deployed on
their own.

## What it does

```
image (1-3 camera angles)
 1. validate + compress            image_validation.py
 2. detect food items              vision_provider.py (Gemini multimodal)
 3. segment / relative depth       depth.py (Depth Anything V2 Small, ONNX)
 4. identify dish + ingredients    vision_provider.py
 5. estimate physical dimensions   portion.py (AR / reference object / angles)
 6. estimate volume x density      portion.py + data/nutrition_db.json
 7. predict portion weight         portion.py + trained ONNX regressor
 8. look up nutrition per 100 g    nutrition.py
 9. calories, protein, carbs,
    fat, fibre + calorie range     nutrition.py
10. confidence + weight range      portion.py, pipeline.py
```

No stage invents nutrition. Every value comes from
`data/nutrition_db.json`, which cites USDA FoodData Central IDs or IFCT 2017.
If a food cannot be matched, it is returned as `nutritionSource=unavailable`
so the app asks the user to correct it.

## Physical scale

A photo alone cannot tell a small apple close up from a large apple far away.
This service returns a **weight range**, not a fake exact number. The range
narrows with a better anchor:

| Anchor | Range | Confidence |
|---|---|---|
| Kitchen-scale weight (Exact mode) | exact | high |
| ARKit/ARCore dimensions (development build) | ±15% | high |
| Known-size object in the photo (plate, card, coin) | ±25% | medium |
| Precision multi-angle median | ±30% | medium |
| Quick scan visual estimate + standard serving | ±35-45% | low/medium |

Relative depth from Depth Anything V2 is never converted to centimetres. It
is used for foreground separation and relative volume only.

## Endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/health` | service, model and database status (no auth) |
| POST | `/v1/analyze` | analyze 1-3 images. Auth: `X-API-Key` header |
| POST | `/v1/feedback` | store a correction. Images only with explicit consent |
| GET | `/v1/feedback/stats` | feedback counts |
| GET | `/v1/db/search?q=` | search the nutrition database |

`POST /v1/analyze` body:

```json
{
  "images": ["<base64 or data URL>"],
  "scan_mode": "quick | precision | exact",
  "measured_grams": 213,
  "reference_object": {"type": "plate_dinner", "bbox": [100, 50, 900, 950]},
  "ar_measurement": {"length_cm": 8, "width_cm": 8, "height_cm": 4}
}
```

`scan_mode` defaults to `quick`. `exact` requires `measured_grams`. Extra
keys are ignored. The response includes `analysis_id`, per-item
`estimated_grams`, `weight_range`, `portion_confidence`, `scale_source`,
macros, fibre, `nutritionSource`, `ingredients`, plus total `calorie_range`
and stage timings.

## Setup

Requirements: Python 3.11+ (3.14 tested), ~1 GB disk for the depth model,
about 1-2 GB free RAM during inference.

```bash
cd ml-service
python -m venv .venv
# Windows
.venv/Scripts/python.exe -m pip install -r requirements.txt
# Linux/macOS
.venv/bin/python -m pip install -r requirements.txt

python tools/download_models.py         # Depth Anything V2 Small, ~26 MB
cp .env.example .env                    # then edit values
```

Put the same Gemini key the Node server uses in `ml-service/.env`
(`AI_API_KEY=...`) or leave it in `server/.env`; the service reads both.
Set `ML_SERVICE_API_KEY` to a long random string. Never commit `.env`.

Start:

```bash
# Windows
ML_SERVICE_API_KEY=dev-ml-secret .venv/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8010
# Linux/macOS
ML_SERVICE_API_KEY=dev-ml-secret .venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8010
```

Then point the Node backend at it:

```bash
# server/.env
ML_SERVICE_URL=http://127.0.0.1:8010
ML_SERVICE_API_KEY=dev-ml-secret
```

Restart the Node server. `/health` now shows `ml_service_configured: true`.
If the ML service is down, the Node server falls back to its built-in Gemini +
FOOD_DATABASE pipeline and the app shows a "built-in fallback" label.

## Testing

```bash
cd ml-service
.venv/Scripts/python.exe -m unittest discover -s tests -v
.venv/Scripts/python.exe tools/smoke_test.py --key dev-ml-secret
```

The smoke test needs the real photos referenced in its `CASES` list. It
prints the identified food, weight range, macros and latency. It is not an
accuracy benchmark; see `EVALUATION.md`.

## Model files and git

Committed: `models/portion/portion_regressor.onnx` (25 KB),
`models/portion/metrics.json`, `models/registry.json`, the nutrition database
and training code.

Gitignored: `.venv/`, the 26 MB depth model (download it), datasets,
checkpoints and user feedback images. No credentials are in the repo.

## Deployment notes

- The service is CPU-only and works on a 1 vCPU / 2 GB instance.
- One analysis costs one vision API call (plus up to 3 in Precision mode).
  Gemini flash-tier pricing applies; the depth and portion models are local
  and free per request. Cache hits cost nothing.
- The vision key and feedback data must stay server-side.
- To deploy on Render/Railway/Fly, use the included `requirements.txt`,
  `uvicorn` start command, and set `ML_SERVICE_API_KEY`, `AI_API_KEY`,
  `ML_HOST=0.0.0.0`. Put it behind HTTPS and do not expose it publicly
  without the API key.
- ARKit/ARCore measurement needs an Expo development build with a native AR
  module. Expo Go cannot provide metric AR. Quick and Precision work in Expo
  Go; Exact works everywhere.

## Known limits

- Food identification is a multimodal model, not a custom-trained classifier.
  It can still confuse similar mixed dishes.
- Hidden oil, butter and sauces are reported as a calorie range, not measured.
- The portion regressor was trained on a small Nutrition5k sample with
  overhead RealSense frames; phone-photo accuracy is lower. See
  `models/portion/metrics.json` and `MODEL_EVALUATION.md`.
- No automatic retraining. Retraining is a reviewed job with a validation
  gate (`training/retrain_from_feedback.py`).
