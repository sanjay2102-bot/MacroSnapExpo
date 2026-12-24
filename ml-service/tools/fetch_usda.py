"""
Fetch real per-100 g nutrient values from USDA FoodData Central.

Usage:
    python tools/fetch_usda.py "apple raw" "rice white cooked" ...

Reads FDC_API_KEY from the environment. If it is not set, falls back to
DEMO_KEY (heavily rate limited: use for small batches only).
This is a build-time helper for ml-service/data/nutrition_db.json. It never
runs during inference.
"""
import json
import os
import sys
import urllib.parse
import urllib.request

NUTRIENT_IDS = {
    "calories": {1008, 2047, 2048},
    "protein": {1003},
    "fat": {1004},
    "carbs": {1005},
    "fibre": {1079},
}
DATA_TYPES = {"SR Legacy", "Foundation", "Survey (FNDDS)"}


def lookup(query: str, api_key: str) -> None:
    params = urllib.parse.urlencode(
        {
            "query": query,
            "pageSize": "6",
            "dataType": ",".join(sorted(DATA_TYPES)),
            "api_key": api_key,
        }
    )
    url = f"https://api.nal.usda.gov/fdc/v1/foods/search?{params}"
    with urllib.request.urlopen(url, timeout=25) as res:
        data = json.load(res)
    print(f"\n=== {query} ===")
    for food in data.get("foods", [])[:4]:
        values = {}
        for n in food.get("foodNutrients", []):
            nid = n.get("nutrientId")
            for key, ids in NUTRIENT_IDS.items():
                if nid in ids and key not in values:
                    values[key] = n.get("value")
        print(
            f"- fdcId={food.get('fdcId')} | {food.get('description')} "
            f"| {food.get('dataType')} | "
            + ", ".join(f"{k}={v}" for k, v in values.items())
        )


def main() -> None:
    api_key = os.environ.get("FDC_API_KEY") or "DEMO_KEY"
    for q in sys.argv[1:]:
        try:
            lookup(q, api_key)
        except Exception as exc:  # network/rate limit: keep going
            print(f"\n=== {q} ===\n- ERROR: {exc}")


if __name__ == "__main__":
    main()
