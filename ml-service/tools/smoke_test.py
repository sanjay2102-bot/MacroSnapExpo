"""
Real-image smoke test against a running ML service.

This is NOT an accuracy benchmark. It sends real photos, checks that the
response is well-formed, and prints the latency, identified food, weight
range and macros. Use a kitchen scale and the evaluation protocol in
ml-service/EVALUATION.md for accuracy measurement.

Usage:
    python tools/smoke_test.py --base-url http://127.0.0.1:8010 --key dev-ml-secret
"""
from __future__ import annotations

import argparse
import base64
import json
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
CASES = [
    ("apple", ROOT / ".cloud-attachments" / "9eb8142d5ac0782005fba4c82b093f18c58d76a675f901d0d1144c8538065571.png", "quick", None),
    ("biryani", ROOT / "server" / "test-photos" / "biryani.jpg", "quick", None),
    ("roti", ROOT / "server" / "test-photos" / "roti.jpg", "quick", None),
    ("burger", ROOT / "server" / "test-photos" / "burger.jpg", "quick", None),
    ("laptop (non-food)", ROOT / "server" / "test-photos" / "laptop.jpg", "quick", None),
    ("apple exact 213g", ROOT / ".cloud-attachments" / "9eb8142d5ac0782005fba4c82b093f18c58d76a675f901d0d1144c8538065571.png", "exact", 213),
]


def post(url: str, key: str, body: dict) -> tuple[int, dict, float]:
    data = json.dumps(body).encode()
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json", "X-API-Key": key},
        method="POST",
    )
    start = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=240) as res:
            payload = json.load(res)
            status = res.status
    except urllib.error.HTTPError as exc:
        payload = json.loads(exc.read().decode() or "{}")
        status = exc.code
    return status, payload, time.perf_counter() - start


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default="http://127.0.0.1:8010")
    parser.add_argument("--key", default="dev-ml-secret")
    args = parser.parse_args()

    failures = 0
    for name, path, mode, grams in CASES:
        if not path.exists():
            print(f"[SKIP] {name}: missing file {path}")
            continue
        b64 = base64.b64encode(path.read_bytes()).decode()
        body = {"image": b64, "scan_mode": mode}
        if grams:
            body["measured_grams"] = grams
        status, res, elapsed = post(f"{args.base_url}/v1/analyze", args.key, body)
        ok = status == 200 and res.get("success") is True
        if ok and "laptop" in name:
            ok = res.get("food_detected") is False
        if ok and "laptop" not in name:
            ok = res.get("food_detected") is True and bool(res.get("items"))
        if not ok:
            failures += 1
        print(f"\n[{ 'OK' if ok else 'FAIL' }] {name} — HTTP {status}, {elapsed:.1f}s")
        if not ok:
            print(" ", json.dumps(res)[:400])
            continue
        if res.get("food_detected"):
            for item in res.get("items", []):
                rng = item.get("weight_range", {})
                print(
                    f"  {item.get('foodName')} | {item.get('estimated_grams')}g "
                    f"(range {rng.get('low_g')}-{rng.get('high_g')}g, "
                    f"portion {item.get('portion_confidence_label')}, {item.get('scale_source')}) "
                    f"| {item.get('calories')} kcal, P{item.get('protein')} C{item.get('carbs')} "
                    f"F{item.get('fat')} Fibre{item.get('fibre')} | {item.get('nutritionSource')}"
                )
            total = res.get("total", {})
            print(
                f"  TOTAL {total.get('calories')} kcal (range {total.get('calorie_range', {}).get('low')}-"
                f"{total.get('calorie_range', {}).get('high')}) | P{total.get('protein')} C{total.get('carbs')} "
                f"F{total.get('fat')} Fibre{total.get('fibre')}"
            )
            ms = res.get("pipeline", {}).get("timings_ms", {})
            print(f"  timings: {ms}")
        else:
            print(f"  correctly not food: {res.get('message')}")
    print(f"\n{'All smoke cases passed' if failures == 0 else f'{failures} smoke cases failed'}")
    return 0 if failures == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
