# MacroSnap ML pipeline — progress

Branch: `feature/ml-portion-pipeline`
Last updated: 2026-12-24

## What is working now

### End-to-end pipeline (real inference, no mock data)

- Photo validation: decode, EXIF fix, size/format limits, brightness and blur
  checks, JPEG compression before upload.
- Food detection and identification with a multimodal vision model on the real
  image bytes, including multiple items, ingredients, cooking method, boxes and
  a visual portion cue. Nutrition is never requested from the model.
- Relative depth with Depth Anything V2 Small (INT8 ONNX, CPU). Used for
  foreground separation and relative volume proxies only. Never reported as
  metric depth.
- Portion estimation with explicit scale anchors:
  - Exact mode: kitchen-scale grams, exact range, high confidence.
  - AR measurement: cm/volume from ARKit/ARCore when a development build
    supplies it (API ready; not testable in Expo Go).
  - Known-size reference object in the photo.
  - Precision multi-angle median.
  - Quick scan: visual estimate blended with a standard serving, ±35-45%.
- Trained portion regressor: HistGradientBoosting on real Nutrition5k
  features, exported to ONNX and loaded by the service.
- Nutrition database with 58 foods (Indian and international), per-100 g
  values, fibre, density, small/medium/large servings and cited sources
  (USDA FDC IDs / IFCT 2017). Cooking method and hidden fat widen the calorie
  range; values are never silently changed or invented.
- Per-item and total weight range, portion confidence, calorie range, fibre,
  nutrition source and ingredient breakdown.
- Low-confidence results require explicit user confirmation before saving.

### Backend and app integration

- FastAPI service with API-key auth, rate limiting, 8 MB image limit, max 3
  images, image compression, TTL cache, model registry and health endpoint.
- Node backend proxies analysis and feedback to the ML service and falls back
  to the existing Gemini pipeline if the service is down.
- App: Quick (default), Precision (up to 3 angles) and Exact scanning modes;
  weight range, portion confidence and basis shown per item; S/M/L portions;
  draggable weight slider; manual weight; ingredient and cooking-method
  correction; fibre and calorie range; low-confidence confirmation gate;
  consent checkbox for sharing corrections and photos.
- Expo Go compatible for Quick/Precision/Exact. No new native dependency was
  added. AR needs a development build.

### Feedback and learning

- Consent-gated feedback store (`data/feedback`, gitignored), storing name,
  grams, ingredients, cooking method, nutrition and weight provenance
  (`scale`, `reference`, `guess`). Images are stored only with consent.
- Dataset export and retraining script use only consented, scale-measured
  corrections. Production model replacement requires a lower test MAE than
  the current registry entry. Nothing retrains automatically.

## Verified results (this environment)

- Python unit/API tests: **35/35 pass**.
- App TypeScript: `tsc --noEmit` **pass**.
- Server TypeScript: `tsc --noEmit` **pass**.
- Portion model (Nutrition5k, 191 train / 40 val / 42 test, no leakage):
  - Test MAE **81.4 g**, median 40.7 g, MAPE **40.7%**;
  - within 25%: 50.0%, within 50%: 78.6%;
  - baseline fixed 150 g: MAE 129.0 g, MAPE 76.1%.
- Real-image smoke test: **6/6 passed** (apple 147 g / 95 kcal, biryani + raita 764 kcal, roti + dal 433 kcal, burger 199 g / 505 kcal, laptop rejected, Exact 213 g / 138 kcal). Latency 3.6–12.9 s on this CPU. The burger result was corrected from 465 g / 1181 kcal to 199 g / 505 kcal after reference-object tuning.
- Node API integration: **16/16 passed**, plus **22/22** existing API tests and **64/64** logic tests. Fallback with the ML service stopped returns HTTP 200 with `builtin-fallback`.
- App/server TypeScript: **pass** (exit 0). The new scan-mode and result screens were not opened on a phone or in a browser.

## Not finished / blockers

- No physical phone was connected, so real camera capture, gallery permission,
  keyboard and safe-area behaviour in Expo Go are still unverified.
- ARKit/ARCore measurement is implemented at the API level but needs a
  native development build and a supported device. Quick/Precision fall back
  cleanly.
- Full kitchen-scale accuracy study is not done. The protocol is in
  `ml-service/EVALUATION.md`; it needs real meals and a scale.
- Nutrition5k sample is small (273 usable dishes) and mostly Western. The
  model improves over the fixed baseline but is not production-accurate for
  all foods. Indian dishes are under-represented.
- SAM 2 and YOLO were evaluated and rejected for cost/coverage/licence
  reasons (see `ml-service/MODEL_EVALUATION.md`). Revisit on GPU if needed.
- Food-101 classifier is not deployed; the multimodal model handles
  identification better for Indian dishes.
- The service and the app are not deployed to production. Local setup and
  deployment notes are in `ml-service/README.md`.

## Milestones

1. Inspect app/server, find the burger-as-yogurt cause, choose model strategy.
2. FastAPI service: validation, detection/identification, nutrition database.
3. Depth estimation + hybrid portion estimator with ranges and confidence.
4. Train and export a real portion regressor on Nutrition5k; document metrics.
5. App scan modes and result UI (ranges, S/M/L, slider, correction, consent).
6. Feedback/retraining pipeline with consent and validation gate.
7. Node integration, tests, docs.

## Next steps

1. Run the kitchen-scale protocol on at least 10 meals per group and record
   real MAE/MAPE for weight, calories and food names.
2. Collect Indian-meal feedback with scale labels, then retrain and compare
   against the registry gate.
3. Test on a physical Android and iPhone in Expo Go, then build a development
   client to test ARKit/ARCore measurement.
4. Add a licence-clean local classifier only if it beats the current vision
   model on a real labelled test set.
