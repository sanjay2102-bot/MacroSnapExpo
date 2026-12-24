"""Send one image and print the full JSON response (for debugging)."""
from __future__ import annotations

import argparse
import base64
import json
import urllib.request
from pathlib import Path


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("image")
    parser.add_argument("--mode", default="quick")
    parser.add_argument("--grams", type=float)
    parser.add_argument("--key", default="dev-ml-secret")
    parser.add_argument("--url", default="http://127.0.0.1:8010/v1/analyze")
    args = parser.parse_args()
    data = base64.b64encode(Path(args.image).read_bytes()).decode()
    body = {"image": data, "scan_mode": args.mode}
    if args.grams:
        body["measured_grams"] = args.grams
    req = urllib.request.Request(
        args.url,
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", "X-API-Key": args.key},
    )
    with urllib.request.urlopen(req, timeout=240) as res:
        payload = json.load(res)
    print(json.dumps(payload, indent=2)[:12000])


if __name__ == "__main__":
    main()
