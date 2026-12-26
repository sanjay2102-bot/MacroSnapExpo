"""Food detection and identification with a multimodal vision model.

The provider receives the real image bytes (one to three views) and returns
structured JSON: which foods are visible, ingredient guesses, cooking method,
approximate boxes, and a visual portion estimate. Nutrition is NEVER requested
from this model; it comes only from the database stage.
"""
from __future__ import annotations

import base64
import json
import logging
import re
import time

import httpx

log = logging.getLogger("ml-service.vision")

PROMPT = """You are the food-recognition stage of a nutrition tracking app. You receive real photos of one meal (one to three camera angles of the SAME meal). Inspect the actual pixels.

Return ONLY a JSON object with this exact shape:
{
  "food_detected": boolean,
  "image_type": "food" | "non_food" | "unclear",
  "confidence": number (0.0-1.0, overall),
  "message": string (short explanation),
  "reference_object": null | {
      "type": "credit_card" | "coin_inr_10" | "coin_us_quarter" | "a4_paper" | "plate_dinner" | "plate_small" | "custom",
      "bbox": [ymin, xmin, ymax, xmax] (integers 0-1000 on the first image),
      "estimated_width_cm": number | null
  },
  "items": [
    {
      "name": string (specific English dish name, e.g. "Chicken Biryani", "Masala Dosa", "Cheeseburger", "Roti"),
      "quantity": number (>=1),
      "estimated_grams": number (total grams for all pieces of this item),
      "size_class": "small" | "medium" | "large",
      "confidence": number (0.0-1.0 for the identification),
      "cooking_method": "raw" | "boiled" | "steamed" | "grilled" | "roasted" | "fried" | "curry" | "baked" | "other",
      "hidden_ingredients": string[] (visible or likely oil, butter, ghee, sugar, cream, sauce; [] if none),
      "ingredients": [{"name": string, "share": number (0.0-1.0)}],
      "bbox": [ymin, xmin, ymax, xmax] (integers 0-1000 on the first image),
      "visual_cue": string (what you used to judge size, e.g. "standard dinner plate", "hand nearby")
    }
  ]
}

RULES:
1. Decide from the pixels. If there is no food (room, laptop, person, wall, screenshot), set food_detected=false, image_type="non_food", items=[].
2. If the photo is too dark/blurry to tell, food_detected=false, image_type="unclear", items=[].
3. Identify every distinct food item visible (up to 6). Use specific dish names. Never output "Spices" as an item. Name sides specifically (Raita, Sambar, Salad).
4. estimated_grams must reflect the visible portion size using real-world cues: plate or bowl size, utensils, hands, packaging, and knowledge of typical serving sizes. If photos show multiple angles, use all of them.
5. "quantity" = number of pieces; estimated_grams = TOTAL grams for that item.
6. If a common reference object is clearly visible (dinner plate, credit card, coin, A4 sheet), return its box in reference_object. Otherwise null.
7. Do NOT output calories, protein, carbs, fat or fibre.
8. Respond with only the JSON object. No markdown."""

FALLBACK_PROMPT = PROMPT + "\nReturn minified JSON on one line."


class VisionProviderError(RuntimeError):
    """Raised when every configured vision model fails."""


def _extract_json(text: str) -> dict:
    match = re.search(r"\{[\s\S]*\}", text)
    if not match:
        raise ValueError("no JSON object in model output")
    return json.loads(match.group(0))


def validate_provider_payload(payload: dict) -> dict:
    """Defensive validation of the model's JSON."""
    if not isinstance(payload, dict):
        raise ValueError("provider response is not an object")
    if not isinstance(payload.get("food_detected"), bool):
        raise ValueError("food_detected missing")
    conf = payload.get("confidence", 0.0)
    try:
        conf = float(conf)
    except (TypeError, ValueError):
        conf = 0.0
    if conf > 1.0:
        conf = conf / 100.0
    payload["confidence"] = max(0.0, min(1.0, conf))
    image_type = payload.get("image_type")
    if image_type not in ("food", "non_food", "unclear"):
        payload["image_type"] = "food" if payload["food_detected"] else "non_food"

    clean_items = []
    for raw in payload.get("items") or []:
        if not isinstance(raw, dict):
            continue
        name = str(raw.get("name") or "").strip()
        if not name:
            continue
        try:
            grams = float(raw.get("estimated_grams", 0))
        except (TypeError, ValueError):
            grams = 0.0
        if grams <= 0:
            continue
        try:
            qty = max(1, int(round(float(raw.get("quantity", 1)))))
        except (TypeError, ValueError):
            qty = 1
        try:
            ic = float(raw.get("confidence", 0.5))
        except (TypeError, ValueError):
            ic = 0.5
        if ic > 1.0:
            ic = ic / 100.0
        ic = max(0.0, min(1.0, ic))
        bbox = raw.get("bbox")
        if not (isinstance(bbox, list) and len(bbox) == 4 and all(isinstance(v, (int, float)) for v in bbox)):
            bbox = None
        else:
            bbox = [max(0.0, min(1000.0, float(v))) for v in bbox]
        ingredients = []
        for ing in raw.get("ingredients") or []:
            if isinstance(ing, dict) and str(ing.get("name", "")).strip():
                try:
                    share = max(0.0, min(1.0, float(ing.get("share", 0))))
                except (TypeError, ValueError):
                    share = 0.0
                ingredients.append({"name": str(ing["name"]).strip(), "share": round(share, 3)})
        hidden = [str(h).strip() for h in (raw.get("hidden_ingredients") or []) if str(h).strip()]
        clean_items.append(
            {
                "name": name,
                "quantity": qty,
                "estimated_grams": round(grams, 1),
                "size_class": raw.get("size_class") if raw.get("size_class") in ("small", "medium", "large") else None,
                "confidence": ic,
                "cooking_method": str(raw.get("cooking_method") or "other").lower(),
                "hidden_ingredients": hidden[:8],
                "ingredients": ingredients[:12],
                "bbox": bbox,
                "visual_cue": str(raw.get("visual_cue") or ""),
            }
        )
    payload["items"] = clean_items

    ref = payload.get("reference_object")
    if isinstance(ref, dict):
        rb = ref.get("bbox")
        if isinstance(rb, list) and len(rb) == 4 and all(isinstance(v, (int, float)) for v in rb):
            ref["bbox"] = [max(0.0, min(1000.0, float(v))) for v in rb]
        else:
            payload["reference_object"] = None
    else:
        payload["reference_object"] = None
    return payload


class ProviderCallError(RuntimeError):
    """A single model/attempt failure with retry/failover classification."""

    def __init__(self, message: str, *, retryable: bool = False, auth: bool = False):
        super().__init__(message)
        self.retryable = retryable
        self.auth = auth


class GeminiVisionProvider:
    def __init__(
        self,
        api_key: str,
        models: tuple[str, ...],
        timeout_seconds: float = 20.0,
        total_budget_seconds: float = 35.0,
    ):
        self.api_key = api_key
        self.models = models
        self.timeout_seconds = timeout_seconds
        self.total_budget_seconds = total_budget_seconds

    def identify(self, images_jpeg: list[bytes], scan_mode: str) -> tuple[dict, dict]:
        """Returns (validated_payload, meta). Raises VisionProviderError.

        Retry policy: one retry only for transient errors (429/5xx/network or
        malformed output). Timeouts, 404/400 (unknown model) and auth failures
        fail over to the next model immediately. The whole call is bounded by
        total_budget_seconds so the user never waits on an endless chain.
        """
        if not self.api_key:
            raise VisionProviderError("AI_API_KEY is not configured on the ML service.")
        errors: list[str] = []
        start = time.perf_counter()
        deadline = start + self.total_budget_seconds
        for model in self.models:
            for attempt in (1, 2):
                remaining = deadline - time.perf_counter()
                if remaining <= 0.5:
                    errors.append(f"{model}: time budget exhausted")
                    break
                try:
                    payload = self._call(
                        model,
                        images_jpeg,
                        scan_mode,
                        FALLBACK_PROMPT if attempt == 2 else PROMPT,
                        timeout=min(self.timeout_seconds, remaining),
                    )
                except ProviderCallError as exc:
                    errors.append(f"{model}#{attempt}: {exc}")
                    log.warning("vision %s attempt %s failed: %s", model, attempt, exc)
                    if exc.auth:
                        raise VisionProviderError(
                            "Vision provider authentication failed. Check AI_API_KEY on the server."
                        ) from exc
                    if not exc.retryable or attempt >= 2:
                        break
                    time.sleep(0.3 * attempt)
                    continue
                try:
                    validated = validate_provider_payload(payload)
                except ValueError as exc:
                    errors.append(f"{model}#{attempt}: invalid response: {exc}")
                    log.warning("vision %s attempt %s invalid response: %s", model, attempt, exc)
                    if attempt < 2:
                        continue
                    break
                return validated, {
                    "provider": "gemini",
                    "model": model,
                    "attempts": attempt,
                    "latency_ms": round((time.perf_counter() - start) * 1000, 1),
                }
        detail = " | ".join(errors[-3:]) if errors else "no models configured"
        raise VisionProviderError("Vision provider unavailable: " + detail)

    def _call(
        self,
        model: str,
        images_jpeg: list[bytes],
        scan_mode: str,
        prompt: str,
        timeout: float | None = None,
    ) -> dict:
        parts: list[dict] = [{"text": prompt + f"\nScan mode: {scan_mode}. Number of views: {len(images_jpeg)}."}]
        for jpeg in images_jpeg:
            parts.append(
                {
                    "inline_data": {
                        "mime_type": "image/jpeg",
                        "data": base64.b64encode(jpeg).decode("ascii"),
                    }
                }
            )
        body = {
            "contents": [{"parts": parts}],
            "generationConfig": {"temperature": 0.1, "maxOutputTokens": 1024, "responseMimeType": "application/json"},
        }
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        call_timeout = timeout if timeout is not None else self.timeout_seconds
        try:
            with httpx.Client(timeout=call_timeout) as client:
                res = client.post(url, headers={"Content-Type": "application/json", "x-goog-api-key": self.api_key}, json=body)
        except httpx.TimeoutException as exc:
            raise ProviderCallError("Vision request timed out", retryable=False) from exc
        except httpx.HTTPError as exc:
            raise ProviderCallError(f"Vision network error: {type(exc).__name__}", retryable=True) from exc
        if res.status_code in (401, 403):
            raise ProviderCallError("Vision provider authentication failed", auth=True)
        if res.status_code == 429:
            raise ProviderCallError("Vision provider rate limited (HTTP 429)", retryable=True)
        if res.status_code in (400, 404):
            # Unknown/unavailable model or invalid request: fail over now.
            snippet = res.text[:160].replace("\n", " ")
            raise ProviderCallError(f"model unavailable (HTTP {res.status_code}): {snippet}", retryable=False)
        if res.status_code >= 500:
            raise ProviderCallError(f"Vision provider HTTP {res.status_code}", retryable=True)
        if res.status_code >= 400:
            raise ProviderCallError(
                f"Vision provider HTTP {res.status_code}: {res.text[:160]}", retryable=False
            )
        try:
            data = res.json()
        except ValueError as exc:
            raise ProviderCallError("Vision provider returned unreadable JSON", retryable=True) from exc
        text = "".join(
            p.get("text", "")
            for p in (data.get("candidates") or [{}])[0].get("content", {}).get("parts", [])
        ).strip()
        if not text:
            raise ProviderCallError("Vision provider returned no text", retryable=True)
        try:
            return _extract_json(text)
        except (ValueError, json.JSONDecodeError) as exc:
            raise ProviderCallError("Vision provider returned unreadable JSON", retryable=True) from exc
