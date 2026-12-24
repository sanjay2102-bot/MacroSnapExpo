"""Nutrition lookup (per-100 g database), matching, and uncertainty handling.

Rules:
  - Values always come from data/nutrition_db.json. Nothing is invented.
  - If a food cannot be matched confidently, it is returned as `unavailable`
    with zero values so the app can ask the user to fix it.
  - Cooking-method and hidden-ingredient uncertainty is reported as a calorie
    range, never as a silent adjustment to the database value.
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path

NUTRIENT_KEYS = ("kcal", "protein_g", "carbs_g", "fat_g", "fibre_g")


@dataclass
class NutritionMatch:
    matched: bool
    entry: dict | None
    score: float
    strategy: str
    source: str
    details: str


def _normalize(text: str) -> str:
    text = text.lower().strip()
    text = re.sub(r"[^a-z0-9\s]", " ", text)
    fillers = {
        "fresh", "cooked", "steamed", "boiled", "fried", "grilled", "roasted", "baked",
        "raw", "homemade", "style", "indian", "a", "an", "of", "with", "on", "the",
        "one", "some", "plate", "bowl", "cup", "piece", "pieces", "serving",
    }
    tokens = [t for t in text.split() if t and t not in fillers]
    return " ".join(tokens)


class NutritionDatabase:
    def __init__(self, data_path: Path):
        raw = json.loads(data_path.read_text(encoding="utf-8"))
        self.version: str = raw.get("version", "unknown")
        self.foods: list[dict] = raw["foods"]
        self._alias_index: dict[str, list[dict]] = {}
        for food in self.foods:
            keys = {_normalize(food["name"])}
            for alias in food.get("aliases", []):
                keys.add(_normalize(alias))
            for key in keys:
                if key:
                    self._alias_index.setdefault(key, []).append(food)

    def lookup(self, name: str) -> NutritionMatch:
        raw = name.lower().strip()
        if not raw:
            return NutritionMatch(False, None, 0.0, "empty", "unavailable", "Empty food name.")
        norm = _normalize(raw)
        if not norm:
            return NutritionMatch(False, None, 0.0, "empty", "unavailable", "Empty food name.")

        # 1. Exact alias/name match (raw or normalized).
        for food in self.foods:
            if food["name"].lower() == raw:
                return self._match(food, 100.0, "exact-name")
            if any(a.lower() == raw for a in food.get("aliases", [])):
                return self._match(food, 98.0, "exact-alias")
            if _normalize(food["name"]) == norm:
                return self._match(food, 95.0, "normalized-name")
            if any(_normalize(a) == norm for a in food.get("aliases", [])):
                return self._match(food, 92.0, "normalized-alias")

        # 2. Whole-phrase containment (both directions), scored by length ratio
        #    so "apple" does not beat "pineapple" and "curry" stays generic.
        best_food = None
        best_score = 0.0
        best_strategy = "none"
        norm_tokens = set(norm.split())
        for food in self.foods:
            candidates = [food["name"], *food.get("aliases", [])]
            for alias in candidates:
                an = _normalize(alias)
                if not an:
                    continue
                if norm == an:
                    score = 92.0
                elif norm.startswith(an + " ") or an.startswith(norm + " "):
                    shorter = min(len(norm), len(an))
                    longer = max(len(norm), len(an))
                    score = 75.0 + 15.0 * (shorter / longer)
                elif len(norm) >= 4 and (norm in an or an in norm):
                    score = 60.0
                else:
                    alias_tokens = set(an.split())
                    if alias_tokens and alias_tokens <= norm_tokens:
                        score = 55.0 + 20.0 * (len(alias_tokens) / max(1, len(norm_tokens)))
                    elif norm_tokens and norm_tokens <= alias_tokens:
                        score = 50.0 + 20.0 * (len(norm_tokens) / max(1, len(alias_tokens)))
                    elif alias_tokens and norm_tokens:
                        overlap = len(alias_tokens & norm_tokens) / len(alias_tokens | norm_tokens)
                        score = 50.0 * overlap
                    else:
                        score = 0.0
                if score > best_score:
                    best_score, best_food, best_strategy = score, food, "token-containment"

        if best_food and best_score >= 70:
            return self._match(best_food, best_score, best_strategy)
        if best_food and best_score >= 50:
            match = self._match(best_food, best_score, best_strategy)
            match.matched = False
            match.source = "estimated"
            match.details = (
                f"Weak match ({best_strategy}, score={best_score:.0f}): {best_food['name']}. "
                "Check the food name before saving."
            )
            return match
        return NutritionMatch(False, None, 0.0, best_strategy, "unavailable", f'No nutrition data for "{name}".')

    @staticmethod
    def _match(food: dict, score: float, strategy: str) -> NutritionMatch:
        return NutritionMatch(
            matched=True,
            entry=food,
            score=round(score, 1),
            strategy=strategy,
            source="verified",
            details=f"From database: {food['name']} ({food.get('source', 'database')})",
        )

    def find(self, name: str) -> dict | None:
        match = self.lookup(name)
        return match.entry if match.matched else None


def calculate_nutrition(
    food: dict,
    grams: float,
    cooking_method: str | None = None,
    hidden_ingredients: list[str] | None = None,
) -> dict:
    """Scale per-100 g database values to `grams` and add a calorie range.

    Hidden fat (oil, butter, ghee) and frying add real calories that a photo
    cannot show. We keep the database value as the point estimate and widen
    the calorie range for these cases instead of changing the value silently.
    """
    factor = max(0.0, grams) / 100.0
    per = food["per_100g"]
    kcal = per["kcal"] * factor
    protein = per["protein_g"] * factor
    carbs = per["carbs_g"] * factor
    fat = per["fat_g"] * factor
    fibre = per["fibre_g"] * factor

    method = (cooking_method or "").lower()
    hidden = [h.lower() for h in (hidden_ingredients or [])]
    low_pct, high_pct = 0.10, 0.15
    if "fried" in method or "deep" in method or any("oil" in h or "ghee" in h or "butter" in h for h in hidden):
        low_pct, high_pct = 0.15, 0.35
    elif "curry" in method or "gravy" in method or "masala" in method:
        low_pct, high_pct = 0.12, 0.25
    elif "grilled" in method or "boiled" in method or "steamed" in method or "raw" in method:
        low_pct, high_pct = 0.05, 0.12

    return {
        "calories": round(kcal),
        "protein": round(protein, 1),
        "carbs": round(carbs, 1),
        "fat": round(fat, 1),
        "fibre": round(fibre, 1),
        "per_100g": {
            "calories": round(per["kcal"], 1),
            "protein": round(per["protein_g"], 2),
            "carbs": round(per["carbs_g"], 2),
            "fat": round(per["fat_g"], 2),
            "fibre": round(per["fibre_g"], 2),
        },
        "calorie_range": {
            "low": max(0, round(kcal * (1 - low_pct))),
            "high": round(kcal * (1 + high_pct)),
        },
        "uncertainty_pct": {"low": round(low_pct * 100), "high": round(high_pct * 100)},
    }
