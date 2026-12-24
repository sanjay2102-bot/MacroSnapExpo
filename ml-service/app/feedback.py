"""Feedback and learning store.

Users can correct name, weight, ingredients, cooking method and nutrition.
Corrections are stored locally as JSON lines under data/feedback (gitignored).
Images are stored ONLY when the user gives explicit consent AND the request
marks the correction as consented. Every weight carries its provenance:
"scale" (weighed on a kitchen scale), "reference" (measured against a known
object/AR) or "guess" (entered by the user without measuring).

Training and retraining scripts read this store through export_dataset();
production model files are never updated automatically.
"""
from __future__ import annotations

import base64
import hashlib
import json
import threading
import time
import uuid
from pathlib import Path

WEIGHT_SOURCES = {"scale", "reference", "guess"}
MAX_IMAGES = 3


class FeedbackStore:
    def __init__(self, data_dir: Path):
        self.data_dir = data_dir
        self.feedback_dir = data_dir / "feedback"
        self.images_dir = self.feedback_dir / "images"
        self.feedback_file = self.feedback_dir / "feedback.jsonl"
        self.consent_file = self.feedback_dir / "consent.jsonl"
        self._lock = threading.Lock()

    def add(self, record: dict, images: list[bytes] | None = None, consent: bool = False) -> dict:
        feedback_id = uuid.uuid4().hex[:16]
        now = time.time()
        entry = {
            "feedback_id": feedback_id,
            "created_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now)),
            "consent_to_train": bool(consent),
            **record,
        }
        ws = entry.get("weight_source")
        if ws not in WEIGHT_SOURCES:
            entry["weight_source"] = "guess"
        saved_images: list[str] = []
        with self._lock:
            self.feedback_dir.mkdir(parents=True, exist_ok=True)
            if consent and images:
                self.images_dir.mkdir(parents=True, exist_ok=True)
                for idx, jpeg in enumerate(images[:MAX_IMAGES]):
                    image_hash = hashlib.sha256(jpeg).hexdigest()[:16]
                    name = f"{feedback_id}_{idx}_{image_hash}.jpg"
                    (self.images_dir / name).write_bytes(jpeg)
                    saved_images.append(name)
            entry["images"] = saved_images
            with self.feedback_file.open("a", encoding="utf-8") as fh:
                fh.write(json.dumps(entry, ensure_ascii=False) + "\n")
            with self.consent_file.open("a", encoding="utf-8") as fh:
                fh.write(
                    json.dumps(
                        {"feedback_id": feedback_id, "created_at": entry["created_at"], "consent": bool(consent)}
                    )
                    + "\n"
                )
        return entry

    def read_all(self) -> list[dict]:
        if not self.feedback_file.exists():
            return []
        out = []
        for line in self.feedback_file.read_text(encoding="utf-8").splitlines():
            try:
                out.append(json.loads(line))
            except json.JSONDecodeError:
                continue
        return out

    def stats(self) -> dict:
        rows = self.read_all()
        by_source: dict[str, int] = {}
        for row in rows:
            key = row.get("weight_source", "guess")
            by_source[key] = by_source.get(key, 0) + 1
        return {
            "total": len(rows),
            "consented": sum(1 for r in rows if r.get("consent_to_train")),
            "by_weight_source": by_source,
            "with_images": sum(1 for r in rows if r.get("images")),
        }

    def export_training_records(self, require_scale_weight: bool = True) -> list[dict]:
        """Records suitable for supervised training: consented corrections with
        images. Scale-measured weights are preferred; guesses are excluded from
        weight regression when require_scale_weight=True."""
        rows = self.read_all()
        out = []
        for row in rows:
            if not row.get("consent_to_train") or not row.get("images"):
                continue
            if require_scale_weight and row.get("weight_source") != "scale":
                continue
            out.append(row)
        return out
