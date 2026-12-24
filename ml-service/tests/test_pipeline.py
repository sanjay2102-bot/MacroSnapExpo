"""Unit and API tests for the MacroSnap ML service.

Run from ml-service/:
    .venv/Scripts/python.exe -m unittest discover -s tests -v
"""
from __future__ import annotations

import base64
import io
import json
import sys
import tempfile
import unittest
from dataclasses import replace
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.config import settings as base_settings  # noqa: E402
from app.depth import DepthEstimator  # noqa: E402
from app.feedback import FeedbackStore  # noqa: E402
from app.image_validation import (  # noqa: E402
    ImageValidationError,
    decode_base64_image,
    validate_image_bytes,
)
from app.main import create_app  # noqa: E402
from app.models import TrainedPortionRegressor  # noqa: E402
from app.nutrition import NutritionDatabase, calculate_nutrition  # noqa: E402
from app.pipeline import AnalysisPipeline  # noqa: E402
from app.portion import PortionContext, PortionEstimator  # noqa: E402
from app.vision_provider import validate_provider_payload  # noqa: E402

DB = NutritionDatabase(ROOT / "data" / "nutrition_db.json")


def make_png(width=200, height=150, color=(200, 80, 40)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), color).save(buf, format="PNG")
    return buf.getvalue()


def png_data_url() -> str:
    return "data:image/png;base64," + base64.b64encode(make_png()).decode()


class FakeVision:
    """Deterministic stub used only to test pipeline wiring, not in production."""

    def __init__(self, payload: dict):
        self.payload = payload
        self.calls = 0

    def identify(self, jpeg_images, scan_mode):
        self.calls += 1
        return validate_provider_payload(json.loads(json.dumps(self.payload))), {
            "provider": "fake",
            "model": "fake-vision",
            "attempts": 1,
            "latency_ms": 1.0,
        }


class NutritionTests(unittest.TestCase):
    def test_apple_per_100g_matches_usda(self):
        food = DB.find("Apple")
        self.assertIsNotNone(food)
        self.assertAlmostEqual(food["per_100g"]["kcal"], 64.7)
        self.assertAlmostEqual(food["per_100g"]["fibre_g"], 2.08)

    def test_apple_180g_scales(self):
        n = calculate_nutrition(DB.find("Apple"), 180)
        self.assertEqual(n["calories"], round(64.7 * 1.8))
        self.assertAlmostEqual(n["fibre"], round(2.08 * 1.8, 1))
        self.assertLessEqual(n["calorie_range"]["low"], n["calories"])
        self.assertGreaterEqual(n["calorie_range"]["high"], n["calories"])

    def test_burger_not_yogurt(self):
        self.assertEqual(DB.find("Cheeseburger")["name"], "Cheeseburger")
        self.assertNotIn("Yogurt", DB.find("Cheeseburger")["name"])

    def test_indian_dishes_resolve(self):
        for query, expected in [
            ("Chicken Biryani", "Chicken Biryani"),
            ("Masala Dosa", "Masala Dosa"),
            ("Plain Dosa", "Plain Dosa"),
            ("Idli", "Idli"),
            ("Roti", "Roti"),
            ("Sambar", "Sambar"),
            ("Palak Paneer", "Palak Paneer"),
            ("Dal Tadka", "Dal Tadka"),
        ]:
            match = DB.lookup(query)
            self.assertTrue(match.matched, query)
            self.assertEqual(match.entry["name"], expected, query)

    def test_unknown_food_is_unavailable_not_invented(self):
        match = DB.lookup("Zorblaxian stew")
        self.assertFalse(match.matched)
        self.assertIsNone(match.entry)
        self.assertEqual(match.source, "unavailable")

    def test_cooking_method_widens_calorie_range(self):
        food = DB.find("Boiled Potato")
        plain = calculate_nutrition(food, 200, cooking_method="boiled")
        fried = calculate_nutrition(food, 200, cooking_method="fried", hidden_ingredients=["oil"])
        self.assertGreater(fried["calorie_range"]["high"], plain["calorie_range"]["high"])


class PortionTests(unittest.TestCase):
    def setUp(self):
        self.estimator = PortionEstimator()
        self.apple = DB.find("Apple")

    def test_quick_scan_gives_range_not_exact_weight(self):
        res = self.estimator.estimate(150, 0.9, self.apple, None, None, PortionContext(scan_mode="quick"))
        self.assertEqual(res["scale_source"], "standard_portion")
        self.assertLess(res["weight_range"]["low_g"], res["estimated_grams"])
        self.assertGreater(res["weight_range"]["high_g"], res["estimated_grams"])
        self.assertLess(res["portion_confidence"], 0.75)

    def test_exact_mode_uses_measured_weight(self):
        res = self.estimator.estimate(
            150, 0.9, self.apple, None, None, PortionContext(scan_mode="exact", measured_grams=213)
        )
        self.assertEqual(res["estimated_grams"], 213)
        self.assertEqual(res["weight_range"]["low_g"], 213)
        self.assertEqual(res["weight_range"]["high_g"], 213)
        self.assertEqual(res["scale_source"], "measured")
        self.assertEqual(res["portion_confidence_label"], "high")

    def test_precision_multi_angle_uses_median(self):
        ctx = PortionContext(scan_mode="precision", image_count=3, views=[180, 220, 200])
        res = self.estimator.estimate(150, 0.9, self.apple, None, None, ctx)
        self.assertEqual(res["scale_source"], "multi_angle")
        # 0.7 * 200 + 0.3 * 180 (standard medium) = 194
        self.assertEqual(res["estimated_grams"], 194)
        self.assertLess(res["weight_range"]["low_g"], res["estimated_grams"])

    def test_ar_measurement_converts_volume_with_density(self):
        ar = {"length_cm": 8, "width_cm": 8, "height_cm": 8}
        res = self.estimator.estimate(150, 0.9, self.apple, None, None, PortionContext(ar_measurement=ar))
        self.assertEqual(res["scale_source"], "ar_measurement")
        expected = 8 * 8 * 8 * 0.55 * self.apple["density_g_per_ml"]
        self.assertAlmostEqual(res["estimated_grams"], round(expected), delta=1)

    def test_reference_object_requires_visible_boxes(self):
        ref = {"type": "plate_dinner", "bbox": [100, 50, 900, 950]}
        bbox = [300, 300, 600, 600]
        # A 40 g provider estimate is close to what the reference geometry
        # suggests, so the reference correction is allowed.
        res = self.estimator.estimate(
            40, 0.9, self.apple, bbox, None, PortionContext(reference_object=ref)
        )
        self.assertEqual(res["scale_source"], "reference_object")
        self.assertIn("plate_dinner", res["scale_basis"])

    def test_reference_object_rejected_when_it_disagrees_with_vision(self):
        ref = {"type": "plate_dinner", "bbox": [100, 50, 900, 950]}
        bbox = [300, 300, 600, 600]
        res = self.estimator.estimate(
            250, 0.9, self.apple, bbox, None, PortionContext(reference_object=ref)
        )
        self.assertEqual(res["scale_source"], "standard_portion")
        # The vision estimate dominates when geometry is implausible.
        self.assertLess(res["estimated_grams"], 250 * 1.25)

    def test_standard_portions_present(self):
        res = self.estimator.estimate(150, 0.9, self.apple, None, None, PortionContext())
        self.assertEqual(res["standard_portions"], {"small_g": 130, "medium_g": 180, "large_g": 240})

    def test_trained_regression_blends_with_vision(self):
        res = self.estimator.estimate(
            200, 0.9, self.apple, None, None, PortionContext(scan_mode="quick", model_grams=100)
        )
        self.assertEqual(res["scale_source"], "trained_regression")
        self.assertEqual(res["estimated_grams"], 160)  # 0.4*100 + 0.6*200
        self.assertEqual(res["portion_confidence_label"], "medium")


class ImageValidationTests(unittest.TestCase):
    def test_valid_png(self):
        v = validate_image_bytes(make_png())
        self.assertEqual((v.original_width, v.original_height), (200, 150))

    def test_tiny_image_rejected(self):
        with self.assertRaises(ImageValidationError):
            validate_image_bytes(make_png(16, 16))

    def test_garbage_rejected(self):
        with self.assertRaises(ImageValidationError):
            validate_image_bytes(b"not an image" * 40)

    def test_bad_base64_rejected(self):
        with self.assertRaises(ImageValidationError):
            decode_base64_image("data:image/png;base64,!!!!", 100000)

    def test_oversize_rejected(self):
        with self.assertRaises(ImageValidationError):
            decode_base64_image(png_data_url(), 10)


class PipelineTests(unittest.TestCase):
    def _pipeline(self, payload: dict):
        db = NutritionDatabase(ROOT / "data" / "nutrition_db.json")
        depth = DepthEstimator(Path("/nonexistent/depth.onnx"))
        vision = FakeVision(payload)
        pipe = AnalysisPipeline(
            db=db,
            vision=vision,
            depth=depth,
            portion_model=None,
            model_versions={"nutrition_db": db.version},
        )
        return pipe, vision

    def _run(self, pipe, mode="quick", measured=None, images=1):
        png = make_png()
        validated = [validate_image_bytes(png) for _ in range(images)]
        return pipe.run(
            validated_images=validated,
            jpeg_images=[png] * images,
            scan_mode=mode,
            measured_grams=measured,
            reference_object=None,
            ar_measurement=None,
        )

    def test_single_apple_quick(self):
        payload = {
            "food_detected": True,
            "image_type": "food",
            "confidence": 0.92,
            "message": "An apple.",
            "items": [{
                "name": "Apple", "quantity": 1, "estimated_grams": 170, "confidence": 0.95,
                "cooking_method": "raw", "bbox": [200, 250, 800, 750],
                "ingredients": [{"name": "apple", "share": 1.0}],
            }],
        }
        pipe, _ = self._pipeline(payload)
        res = self._run(pipe)
        self.assertTrue(res["success"])
        self.assertTrue(res["food_detected"])
        item = res["items"][0]
        self.assertEqual(item["foodName"], "Apple")
        self.assertEqual(item["nutritionSource"], "verified")
        self.assertGreater(item["calories"], 50)
        self.assertLessEqual(item["weight_range"]["low_g"], item["estimated_grams"])
        self.assertGreaterEqual(item["weight_range"]["high_g"], item["estimated_grams"])
        self.assertIn("portion", res["pipeline"]["stages"])

    def test_exact_mode_apple(self):
        payload = {
            "food_detected": True, "image_type": "food", "confidence": 0.95,
            "items": [{"name": "Apple", "quantity": 1, "estimated_grams": 100, "confidence": 0.9}],
        }
        pipe, _ = self._pipeline(payload)
        res = self._run(pipe, mode="exact", measured=213)
        item = res["items"][0]
        self.assertEqual(item["estimated_grams"], 213)
        self.assertEqual(item["scale_source"], "measured")
        self.assertEqual(item["calories"], round(64.7 * 2.13))

    def test_non_food(self):
        payload = {
            "food_detected": False, "image_type": "non_food", "confidence": 0.95,
            "message": "This is a laptop.", "items": [],
        }
        pipe, _ = self._pipeline(payload)
        res = self._run(pipe)
        self.assertTrue(res["success"])
        self.assertFalse(res["food_detected"])
        self.assertEqual(res["items"], [])

    def test_multi_item_totals(self):
        payload = {
            "food_detected": True, "image_type": "food", "confidence": 0.8,
            "items": [
                {"name": "Roti", "quantity": 2, "estimated_grams": 80, "confidence": 0.8},
                {"name": "Dal Tadka", "quantity": 1, "estimated_grams": 180, "confidence": 0.8},
            ],
        }
        pipe, _ = self._pipeline(payload)
        res = self._run(pipe)
        self.assertEqual(len(res["items"]), 2)
        expected_kcal = res["items"][0]["calories"] + res["items"][1]["calories"]
        self.assertEqual(res["total"]["calories"], expected_kcal)
        self.assertGreater(res["total"]["fibre"], 0)

    def test_unmatched_food_with_ingredients_is_ingredient_based(self):
        payload = {
            "food_detected": True, "image_type": "food", "confidence": 0.7,
            "items": [{
                "name": "Homemade Apple Bowl", "quantity": 1, "estimated_grams": 150, "confidence": 0.7,
                "ingredients": [{"name": "Apple", "share": 0.8}, {"name": "Banana", "share": 0.2}],
            }],
        }
        pipe, _ = self._pipeline(payload)
        res = self._run(pipe)
        item = res["items"][0]
        self.assertIn(item["nutritionSource"], ("ingredient-based", "verified", "estimated"))
        self.assertGreater(item["calories"], 0)

    def test_low_confidence_needs_confirmation(self):
        payload = {
            "food_detected": True, "image_type": "food", "confidence": 0.5,
            "items": [{"name": "Apple", "quantity": 1, "estimated_grams": 150, "confidence": 0.5}],
        }
        pipe, _ = self._pipeline(payload)
        res = self._run(pipe)
        self.assertTrue(res["needs_confirmation"])


class FeedbackTests(unittest.TestCase):
    def test_consent_controls_image_storage_and_training_export(self):
        with tempfile.TemporaryDirectory() as tmp:
            store = FeedbackStore(Path(tmp))
            jpeg = make_png()
            r1 = store.add(
                {"corrected": {"name": "Apple", "grams": 180}, "weight_source": "scale"},
                images=[jpeg],
                consent=False,
            )
            self.assertEqual(r1["images"], [])
            r2 = store.add(
                {"corrected": {"name": "Apple", "grams": 182}, "weight_source": "scale"},
                images=[jpeg],
                consent=True,
            )
            self.assertEqual(len(r2["images"]), 1)
            r3 = store.add(
                {"corrected": {"name": "Apple", "grams": 200}, "weight_source": "guess"},
                images=[jpeg],
                consent=True,
            )
            export = store.export_training_records(require_scale_weight=True)
            self.assertEqual(len(export), 1)
            self.assertEqual(export[0]["feedback_id"], r2["feedback_id"])
            stats = store.stats()
            self.assertEqual(stats["total"], 3)
            self.assertEqual(stats["by_weight_source"]["scale"], 2)
            self.assertEqual(stats["by_weight_source"]["guess"], 1)


class PortionModelTests(unittest.TestCase):
    def test_trained_onnx_model_if_present(self):
        path = ROOT / "models" / "portion" / "portion_regressor.onnx"
        if not path.exists():
            self.skipTest("No trained portion model installed")
        model = TrainedPortionRegressor(path)
        self.assertTrue(model.available)
        import numpy as np

        grams = model.predict(np.zeros(14, dtype=np.float32))
        self.assertIsNotNone(grams)
        self.assertGreater(grams, 5)
        self.assertLess(grams, 3000)


class ApiTests(unittest.TestCase):
    def setUp(self):
        from fastapi.testclient import TestClient

        self.tmp = tempfile.TemporaryDirectory()
        self.test_settings = replace(
            base_settings,
            data_dir=Path(self.tmp.name),
            models_dir=ROOT / "models",
            api_key="test-secret",
            ai_api_key="",
        )
        # Copy the nutrition DB into the temp data dir.
        (Path(self.tmp.name) / "nutrition_db.json").write_bytes(
            (ROOT / "data" / "nutrition_db.json").read_bytes()
        )
        self.app = create_app(self.test_settings)
        self.client = TestClient(self.app)
        self.headers = {"X-API-Key": "test-secret"}

    def tearDown(self):
        self.tmp.cleanup()

    def test_health(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["status"], "ok")
        self.assertTrue(body["auth_required"])
        self.assertEqual(body["foods"], len(DB.foods))

    def test_analyze_requires_api_key(self):
        res = self.client.post("/v1/analyze", json={"image": png_data_url()})
        self.assertEqual(res.status_code, 401)

    def test_analyze_rejects_missing_image(self):
        res = self.client.post("/v1/analyze", json={}, headers=self.headers)
        self.assertEqual(res.status_code, 400)

    def test_analyze_rejects_bad_image(self):
        res = self.client.post("/v1/analyze", json={"image": "abc"}, headers=self.headers)
        self.assertEqual(res.status_code, 400)

    def test_exact_mode_requires_measured_weight(self):
        res = self.client.post(
            "/v1/analyze", json={"image": png_data_url(), "scan_mode": "exact"}, headers=self.headers
        )
        self.assertEqual(res.status_code, 400)

    def test_invalid_scan_mode(self):
        res = self.client.post(
            "/v1/analyze", json={"image": png_data_url(), "scan_mode": "turbo"}, headers=self.headers
        )
        self.assertEqual(res.status_code, 400)

    def test_feedback_validation_and_storage(self):
        bad = self.client.post("/v1/feedback", json={}, headers=self.headers)
        self.assertEqual(bad.status_code, 400)
        ok = self.client.post(
            "/v1/feedback",
            json={
                "original": {"name": "Apple", "grams": 170},
                "corrected": {"name": "Apple", "grams": 182, "cooking_method": "raw"},
                "weight_source": "scale",
                "consent": False,
                "images": [png_data_url()],
            },
            headers=self.headers,
        )
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.json()["images_saved"], 0)
        self.assertEqual(ok.json()["weight_source"], "scale")
        stats = self.client.get("/v1/feedback/stats", headers=self.headers)
        self.assertEqual(stats.json()["total"], 1)

    def test_db_search(self):
        res = self.client.get("/v1/db/search?q=apple", headers=self.headers)
        self.assertEqual(res.status_code, 200)
        self.assertTrue(any(r["name"] == "Apple" for r in res.json()["results"]))


if __name__ == "__main__":
    unittest.main()
