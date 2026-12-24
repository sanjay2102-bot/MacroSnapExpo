"""
Download a small, reproducible sample of the public Nutrition5k dataset.

Source: https://github.com/google-research-datasets/Nutrition5k
Bucket: gs://nutrition5k_dataset/nutrition5k_dataset (public HTTPS objects)
License: Nutrition5k is released by Google Research for research use; check
the repository LICENSE/terms before commercial use.

The full dataset is hundreds of gigabytes. This script downloads only the
overhead RGB and raw depth frame for a seeded random sample of dishes, which
is enough to build and evaluate a first portion-weight regressor on a normal
computer.

Usage:
    python training/download_nutrition5k_sample.py --samples 400 --workers 8
"""
from __future__ import annotations

import argparse
import csv
import io
import random
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = "https://storage.googleapis.com/nutrition5k_dataset/nutrition5k_dataset"
METADATA_URLS = [f"{BASE}/metadata/dish_metadata_cafe1.csv", f"{BASE}/metadata/dish_metadata_cafe2.csv"]
DATASET_DIR = ROOT / "datasets" / "nutrition5k_sample"


def fetch(url: str, timeout: int = 60) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "macrosnap-training/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as res:
        return res.read()


def parse_metadata(raw: str) -> list[dict]:
    dishes = []
    reader = csv.reader(io.StringIO(raw))
    for row in reader:
        if len(row) < 8 or not row[0].startswith("dish_"):
            continue
        try:
            dish = {
                "dish_id": row[0].strip(),
                "total_calories": float(row[1]),
                "total_mass_g": float(row[2]),
                "total_fat_g": float(row[3]),
                "total_carb_g": float(row[4]),
                "total_protein_g": float(row[5]),
                "ingredients": [],
            }
        except ValueError:
            continue
        idx = 6
        while idx + 6 < len(row) + 1 and idx + 5 < len(row):
            try:
                dish["ingredients"].append(
                    {
                        "id": row[idx],
                        "name": row[idx + 1],
                        "grams": float(row[idx + 2]),
                        "calories": float(row[idx + 3]),
                        "fat_g": float(row[idx + 4]),
                        "carbs_g": float(row[idx + 5]),
                        "protein_g": float(row[idx + 6]) if idx + 6 < len(row) else 0.0,
                    }
                )
            except (ValueError, IndexError):
                break
            idx += 7
        if dish["total_mass_g"] > 0:
            dishes.append(dish)
    return dishes


def download_dish(dish_id: str, out_dir: Path) -> tuple[str, bool, str]:
    rgb_path = out_dir / "rgb" / f"{dish_id}.png"
    depth_path = out_dir / "depth" / f"{dish_id}.png"
    try:
        if not rgb_path.exists():
            rgb_path.parent.mkdir(parents=True, exist_ok=True)
            tmp = rgb_path.with_suffix(".part")
            tmp.write_bytes(fetch(f"{BASE}/imagery/realsense_overhead/{dish_id}/rgb.png"))
            tmp.replace(rgb_path)
        if not depth_path.exists():
            depth_path.parent.mkdir(parents=True, exist_ok=True)
            tmp = depth_path.with_suffix(".part")
            tmp.write_bytes(fetch(f"{BASE}/imagery/realsense_overhead/{dish_id}/depth_raw.png"))
            tmp.replace(depth_path)
        return dish_id, True, ""
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        return dish_id, False, str(exc)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--samples", type=int, default=400)
    parser.add_argument("--workers", type=int, default=8)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    DATASET_DIR.mkdir(parents=True, exist_ok=True)
    raw_parts = []
    for url in METADATA_URLS:
        try:
            print(f"Fetching metadata: {url}")
            raw_parts.append(fetch(url).decode("utf-8", errors="replace"))
        except Exception as exc:
            print(f"  skipped ({exc})")
    if not raw_parts:
        print("Could not download Nutrition5k metadata.", file=sys.stderr)
        return 1
    dishes = parse_metadata("\n".join(raw_parts))
    # Keep only plausible dishes (Nutrition5k total mass is normally 50-2500 g).
    dishes = [d for d in dishes if 20 <= d["total_mass_g"] <= 3000]
    dishes.sort(key=lambda d: d["dish_id"])
    rng = random.Random(args.seed)
    sample = rng.sample(dishes, min(args.samples, len(dishes)))

    meta_path = DATASET_DIR / "metadata_sample.csv"
    fieldnames = [
        "dish_id", "total_calories", "total_mass_g", "total_fat_g", "total_carb_g", "total_protein_g",
        "n_ingredients", "ingredient_names",
    ]
    with meta_path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=fieldnames)
        writer.writeheader()
        for d in sample:
            writer.writerow(
                {
                    "dish_id": d["dish_id"],
                    "total_calories": d["total_calories"],
                    "total_mass_g": d["total_mass_g"],
                    "total_fat_g": d["total_fat_g"],
                    "total_carb_g": d["total_carb_g"],
                    "total_protein_g": d["total_protein_g"],
                    "n_ingredients": len(d["ingredients"]),
                    "ingredient_names": "; ".join(i["name"] for i in d["ingredients"]),
                }
            )
    print(f"Sampled {len(sample)} dishes (seed={args.seed}). Metadata: {meta_path}")

    ok = failed = 0
    start = time.time()
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures = [pool.submit(download_dish, d["dish_id"], DATASET_DIR) for d in sample]
        for idx, fut in enumerate(as_completed(futures), 1):
            dish_id, success, err = fut.result()
            if success:
                ok += 1
            else:
                failed += 1
                if failed <= 5:
                    print(f"  failed {dish_id}: {err}")
            if idx % 25 == 0 or idx == len(futures):
                print(f"  {idx}/{len(futures)} done ({ok} ok, {failed} failed) in {time.time() - start:.0f}s", flush=True)
    print(f"Finished: {ok} dishes downloaded, {failed} failed.")
    return 0 if ok > 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
