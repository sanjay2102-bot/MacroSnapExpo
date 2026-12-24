"""
Download the ONNX models used by the ML service into ml-service/models/.

Only the quantized Depth Anything V2 Small model (~27 MB) is downloaded here.
Model files are gitignored; run this script after cloning.

Usage:
    python tools/download_models.py
"""
from __future__ import annotations

import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MODELS = [
    {
        "name": "Depth Anything V2 Small (int8 ONNX, relative depth)",
        "url": "https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model_quantized.onnx",
        "dest": ROOT / "models" / "depth-anything-v2-small" / "model_quantized.onnx",
        "license": "Apache-2.0 (model weights: Depth Anything V2 Small, CC-BY-NC-4.0 for commercial check)",
    }
]


def download(url: str, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": "macrosnap-ml-setup/1.0"})
    with urllib.request.urlopen(req, timeout=60) as res, tmp.open("wb") as out:
        total = 0
        while True:
            chunk = res.read(1024 * 256)
            if not chunk:
                break
            out.write(chunk)
            total += len(chunk)
            if total % (1024 * 1024 * 8) < 1024 * 256:
                print(f"  {dest.name}: {total / 1024 / 1024:.1f} MB")
    tmp.replace(dest)
    print(f"Saved {dest} ({dest.stat().st_size / 1024 / 1024:.1f} MB)")


def main() -> int:
    for model in MODELS:
        print(f"== {model['name']} ==\nLicense note: {model['license']}")
        if model["dest"].exists() and model["dest"].stat().st_size > 1_000_000:
            print(f"Already present: {model['dest']}")
            continue
        try:
            download(model["url"], model["dest"])
        except Exception as exc:
            print(f"Download failed: {exc}", file=sys.stderr)
            return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
