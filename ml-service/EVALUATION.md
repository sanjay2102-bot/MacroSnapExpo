# Evaluation protocol

The app must not claim accuracy that was not measured. This file defines the
tests and records what has actually been run.

## 1. Kitchen-scale protocol (not yet run at scale)

For each test meal:

1. Put every component on a kitchen scale, one at a time. Record grams.
2. Photograph the plated meal with the app in Quick, Precision and Exact
   modes. Keep the photo and the scale weights.
3. Record the app's predicted food name, weight, range, calories and macros.
4. Compute:
   - food name correct (exact / acceptable / wrong);
   - weight absolute error in grams and percentage error;
   - calorie absolute and percentage error;
   - whether the true weight was inside the reported range;
   - inference latency.

Recommended coverage (minimum 10 meals per group):

- small, medium and large apples;
- the same food shot close and far away;
- top, 45° and side angles;
- multiple foods on one plate;
- Indian mixed dishes (biryani, thali, dosa + sambar, dal + rice + roti);
- burgers and restaurant meals;
- poor lighting and partially hidden food;
- different plate sizes;
- non-food images;
- backend timeout/offline behaviour.

Do not report accuracy from fewer than 10 items per group, and always include
the sample size.

## 2. Automated tests that have run

`python -m unittest discover -s tests -v` — 33 tests, all passing (see root
`TEST_REPORT.md`). These cover:

- nutrition scaling and USDA values, Indian dish matching, unknown food is
  not invented;
- weight ranges and confidence by scale anchor (measured, AR, reference,
  multi-angle, standard fallback);
- image validation (small, corrupt, oversize, base64 errors);
- pipeline wiring with a stub vision provider (single item, exact mode,
  non-food, multi-item totals, ingredient-based fallback, low-confidence
  confirmation);
- consent rules for feedback images and training export;
- trained ONNX model loads and predicts;
- API authentication, limits, validation, feedback storage.

## 3. Real-image smoke test

`python tools/smoke_test.py` sends real photos and checks:

- HTTP 200 and a well-formed response;
- food detected with at least one item for food photos;
- non-food photo rejected (`food_detected=false`);
- Exact mode returns the measured weight;
- latency is printed.

This is a smoke test, not an accuracy benchmark. Results are in
`TEST_REPORT.md`.

## 4. Portion model holdout

`training/train_portion.py` reports MAE, MAPE and range coverage on a 42-dish
Nutrition5k test split. Results are in `models/portion/metrics.json` and
summarised in `PROGRESS.md`.

## What is still unverified

- Real phone camera capture in Expo Go (no device was connected).
- ARKit/ARCore metric measurement (needs a development build).
- Gallery permission flow on a physical device.
- Accuracy of the calorie range against kitchen-scale meals at scale.
- Slow-network and backend-failure behaviour on a phone.
