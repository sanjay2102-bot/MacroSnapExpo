"""Stage 5-7: hybrid portion-weight estimation with honest uncertainty.

The physical-scale problem
--------------------------
A small apple close to the camera and a large apple far away can produce
nearly identical photos. Monocular depth gives relative depth only, so this
module never reports metric depth from it. Absolute weight comes from one of
these anchors, in order of reliability:

  1. measured       user weighed the food on a kitchen scale (Exact mode)
  2. ar_measurement ARKit/ARCore dimensions in cm or volume in ml
  3. reference      a known-size object (card, coin, A4 sheet, plate)
  4. multi_angle    Precision scan: several views reduce error
  5. standard       Quick scan fallback: visual estimate blended with a
                    standard serving for that food

Each anchor has a realistic uncertainty band. Without an anchor, the result is
a range, not an exact weight.
"""
from __future__ import annotations

import math
from dataclasses import dataclass

# Known reference object widths (cm). Values are real-world dimensions.
REFERENCE_OBJECTS_CM: dict[str, float] = {
    "credit_card": 8.56,
    "coin_inr_10": 2.7,
    "coin_us_quarter": 2.426,
    "a4_short_side": 21.0,
    "plate_dinner": 26.0,
    "plate_small": 19.0,
    "custom": 10.0,
}

# Typical mound height as a fraction of the footprint's square root.
# flat food (roti, dosa) spreads; pieces (apple, idli, burger) are taller.
_MOUND_RATIO_BY_CATEGORY = {
    "bread": 0.10,
    "indian_breakfast": 0.20,
    "grain": 0.20,
    "indian_main": 0.30,
    "curry": 0.30,
    "side": 0.18,
    "vegetable": 0.22,
    "protein": 0.35,
    "fruit": 0.45,
    "snack": 0.35,
    "fast_food": 0.38,
    "dessert": 0.35,
    "dairy": 0.20,
    "drink": 0.35,
    "nuts": 0.20,
}


@dataclass
class PortionContext:
    scan_mode: str = "quick"  # quick | precision | exact
    measured_grams: float | None = None
    ar_measurement: dict | None = None  # {length_cm,width_cm,height_cm} or {volume_ml}
    reference_object: dict | None = None  # {type, width_cm?, bbox:[y1,x1,y2,x2]}
    image_count: int = 1
    views: list[dict] | None = None  # per-view provider estimates for precision mode
    # Output of the trained Nutrition5k regressor (single-item photos only).
    model_grams: float | None = None


def _round5(value: float) -> int:
    return int(max(5, round(value / 5.0) * 5))


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def _reference_scale(
    provider_grams: float,
    item_bbox: list[float] | None,
    ref: dict | None,
    category: str,
    density: float,
) -> tuple[float, str] | None:
    """Estimate grams from a known-size reference visible in the photo."""
    if not ref or not item_bbox or len(item_bbox) != 4:
        return None
    ref_type = str(ref.get("type", "custom"))
    ref_cm = ref.get("width_cm")
    if not isinstance(ref_cm, (int, float)) or ref_cm <= 0:
        ref_cm = REFERENCE_OBJECTS_CM.get(ref_type, REFERENCE_OBJECTS_CM["custom"])
    ref_cm = float(ref_cm)
    ref_box = ref.get("bbox")
    if not ref_box or len(ref_box) != 4:
        return None
    # Normalized boxes from the vision model use 0-1000 on both axes.
    vals = [float(v) for v in ref_box]
    scale = 1000.0 if max(vals) > 1.5 else 1.0
    ref_w = abs(vals[3] - vals[1]) / scale
    ref_h = abs(vals[2] - vals[0]) / scale
    if ref_w <= 0.01 or ref_h <= 0.01:
        return None
    iv = [float(v) for v in item_bbox]
    iscale = 1000.0 if max(iv) > 1.5 else 1.0
    item_w = abs(iv[3] - iv[1]) / iscale
    item_h = abs(iv[2] - iv[0]) / iscale
    if item_w <= 0.005 or item_h <= 0.005:
        return None
    # Use the longer reference side to get a more stable cm-per-pixel ratio.
    ref_px = max(ref_w, ref_h)
    cm_per_px = ref_cm / ref_px
    item_w_cm = item_w * cm_per_px
    item_h_cm = item_h * cm_per_px
    if item_w_cm < 1.0 or item_h_cm < 1.0 or item_w_cm > 80 or item_h_cm > 80:
        return None
    footprint_cm2 = item_w_cm * item_h_cm * 0.70  # food seldom fills a bbox fully
    mound_ratio = _MOUND_RATIO_BY_CATEGORY.get(category, 0.25)
    height_cm = mound_ratio * math.sqrt(footprint_cm2)
    # packing factor: a plate/bowl is not a solid block of food
    volume_ml = footprint_cm2 * height_cm * 0.60
    geometric_grams = volume_ml * density
    if geometric_grams < 5 or geometric_grams > 3000:
        return None
    # The geometric estimate is coarse: a food box can include the plate, and
    # a mound's height is unknown. Use it only as a small correction when it
    # roughly agrees with the vision estimate. Never let it dominate.
    if provider_grams <= 0 or not (0.5 <= geometric_grams / provider_grams <= 2.0):
        return None
    geometric_clamped = _clamp(geometric_grams, 0.6 * provider_grams, 1.6 * provider_grams)
    corrected = 0.75 * provider_grams + 0.25 * geometric_clamped
    basis = (
        f"Reference object ({ref_type}, {ref_cm:g} cm) suggests a "
        f"{item_w_cm:.1f} x {item_h_cm:.1f} cm footprint; used as a small correction "
        "to the vision estimate, not as an exact measurement."
    )
    return corrected, basis


def _ar_scale(ar: dict, density: float) -> tuple[float, str] | None:
    try:
        if isinstance(ar.get("volume_ml"), (int, float)) and ar["volume_ml"] > 0:
            volume_ml = float(ar["volume_ml"])
            basis = f"AR volume measurement {volume_ml:.0f} ml."
        else:
            length = float(ar.get("length_cm", 0))
            width = float(ar.get("width_cm", 0))
            height = float(ar.get("height_cm", 0))
            if length <= 0 or width <= 0 or height <= 0:
                return None
            # AR gives a bounding box. Food fills roughly half of it.
            volume_ml = length * width * height * 0.55
            basis = f"AR dimensions {length:.1f} x {width:.1f} x {height:.1f} cm (~{volume_ml:.0f} ml)."
        if volume_ml < 5 or volume_ml > 5000:
            return None
        return volume_ml * density, basis
    except (TypeError, ValueError):
        return None


class PortionEstimator:
    def __init__(self, portion_model=None):
        """`portion_model` is an optional trained ONNX regressor."""
        self.portion_model = portion_model

    def estimate(
        self,
        provider_grams: float,
        identification_confidence: float,
        food: dict | None,
        bbox: list[float] | None,
        depth_stats: dict | None,
        ctx: PortionContext,
        item_index: int = 0,
        item_count: int = 1,
        cooking_method: str | None = None,
    ) -> dict:
        category = (food or {}).get("category", "unknown")
        density = float((food or {}).get("density_g_per_ml", 0.8))
        servings = (food or {}).get("servings_g", {})
        prior_medium = float(servings.get("medium", 150))
        # Sanity bounds: a single food item is between 5 g and 3 kg.
        provider_grams = _clamp(provider_grams if provider_grams > 0 else prior_medium, 5, 3000)
        id_conf = _clamp(identification_confidence, 0.0, 1.0)

        weight = provider_grams
        error_pct = 40  # Quick-scan fallback uncertainty
        scale_source = "standard_portion"
        basis = ""
        portion_conf = 0.45

        # 1. Exact mode: user-entered kitchen-scale weight.
        if ctx.scan_mode == "exact" and isinstance(ctx.measured_grams, (int, float)) and ctx.measured_grams > 0:
            if item_index == 0:
                weight = _clamp(float(ctx.measured_grams), 1, 5000)
                error_pct = 0
                scale_source = "measured"
                basis = "Weight entered by the user from a kitchen scale (or a verified guess marked in feedback)."
                portion_conf = 0.98
            else:
                # Exact mode has one measured total. Remaining items keep the
                # normal visual method and are clearly marked as estimates.
                weight = 0.7 * provider_grams + 0.3 * prior_medium
                error_pct = 40
                scale_source = "standard_portion"
                basis = "Visual estimate, blended with a standard serving."
                portion_conf = 0.45 * (0.6 + 0.4 * id_conf)

        # 2. AR measurement (ARKit / ARCore) when the app provides it.
        elif ctx.ar_measurement and item_index == 0:
            ar = _ar_scale(ctx.ar_measurement, density)
            if ar:
                weight, basis = ar
                error_pct = 15
                scale_source = "ar_measurement"
                portion_conf = 0.8 * (0.7 + 0.3 * id_conf)

        # 3. Known-size reference object visible in the photo.
        if scale_source == "standard_portion" and ctx.reference_object:
            ref = _reference_scale(provider_grams, bbox, ctx.reference_object, category, density)
            if ref:
                weight, basis = ref
                error_pct = 25
                scale_source = "reference_object"
                portion_conf = 0.68 * (0.65 + 0.35 * id_conf)

        # 4. Precision scan: several angles, consensus provider estimate.
        if scale_source == "standard_portion" and ctx.scan_mode == "precision":
            views = ctx.views or []
            if len(views) >= 2:
                vals = sorted(v for v in views if v > 0)
                # Use the median to reduce single-view mistakes.
                median = vals[len(vals) // 2] if len(vals) % 2 else (vals[len(vals) // 2 - 1] + vals[len(vals) // 2]) / 2
                weight = 0.7 * median + 0.3 * prior_medium
                error_pct = 30
                scale_source = "multi_angle"
                basis = f"Median of {len(vals)} camera angles, blended with a standard serving."
                portion_conf = 0.58 * (0.65 + 0.35 * id_conf)
            elif ctx.image_count >= 2:
                weight = 0.7 * provider_grams + 0.3 * prior_medium
                error_pct = 30
                scale_source = "multi_angle"
                basis = "Multiple camera angles with a visual estimate."
                portion_conf = 0.55 * (0.65 + 0.35 * id_conf)
            else:
                # Precision scan with one photo: standard fallback.
                weight = 0.7 * provider_grams + 0.3 * prior_medium
                error_pct = 35
                scale_source = "standard_portion"
                basis = "Precision scan needs more angles; fell back to one-photo estimate."
                portion_conf = 0.48 * (0.6 + 0.4 * id_conf)

        # 5. Quick scan fallback with optional trained model.
        if scale_source == "standard_portion" and ctx.scan_mode == "quick":
            if ctx.model_grams is not None:
                # Blend the trained dish-weight regressor with the vision
                # estimate. The regressor was trained on overhead frames from
                # a small sample, so the vision estimate gets more weight.
                weight = 0.4 * ctx.model_grams + 0.6 * provider_grams
                error_pct = 30
                scale_source = "trained_regression"
                basis = (
                    "Trained portion-weight regressor (Nutrition5k, ONNX) blended "
                    "with the vision estimate."
                )
                portion_conf = 0.6 * (0.65 + 0.35 * id_conf)
            if scale_source == "standard_portion":
                # Trust the vision estimate more when it is confident; pull
                # toward the standard serving when it is not.
                prov_w = 0.75 if id_conf >= 0.6 else 0.5
                weight = prov_w * provider_grams + (1 - prov_w) * prior_medium
                error_pct = 35 if id_conf >= 0.6 else 45
                scale_source = "standard_portion"
                basis = (
                    "No scale reference in the photo. Visual portion estimate blended "
                    f"with a standard {food['name'] if food else 'dish'} serving."
                )
                portion_conf = (0.50 if id_conf >= 0.6 else 0.35) * (0.6 + 0.4 * id_conf)

        weight = _clamp(weight, 1, 5000)
        low = weight * (1 - error_pct / 100.0)
        high = weight * (1 + error_pct / 100.0)
        if error_pct == 0:
            low = high = weight
        elif weight < 40:
            # Small items: at least a 5 g band on each side.
            low = min(low, weight - 5)
            high = max(high, weight + 5)

        if error_pct == 0:
            # Exact mode: the user weighed the food; the range is the weight.
            low_label = high_label = int(round(weight))
        else:
            low_label, high_label = _round5(low), _round5(high)
            if low_label > weight:
                low_label = int(weight)
            if high_label < weight:
                high_label = int(math.ceil(weight / 5.0) * 5)
        portion_conf = round(_clamp(portion_conf, 0.05, 0.98), 2)
        label = "high" if portion_conf >= 0.75 else "medium" if portion_conf >= 0.5 else "low"

        small = servings.get("small") or round(weight * 0.67)
        medium = servings.get("medium") or round(weight)
        large = servings.get("large") or round(weight * 1.5)

        return {
            "estimated_grams": int(round(weight)),
            "weight_range": {"low_g": int(low_label), "high_g": int(high_label)},
            "portion_confidence": portion_conf,
            "portion_confidence_label": label,
            "scale_source": scale_source,
            "scale_basis": basis,
            "uncertainty_pct": error_pct,
            "standard_portions": {"small_g": int(small), "medium_g": int(medium), "large_g": int(large)},
            "relative_depth_available": depth_stats is not None,
        }
