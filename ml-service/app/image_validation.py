"""Stage 1: validate and compress an uploaded image.

Rejects unreadable, tiny, or decompression-bomb images. Measures brightness
and blur (variance of the Laplacian) and reports them so downstream stages can
lower confidence or warn the user about poor photos.
"""
from __future__ import annotations

import base64
import binascii
import io
from dataclasses import dataclass

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "HEIF", "MPO"}


class ImageValidationError(ValueError):
    """Raised when an image cannot be accepted for analysis."""


@dataclass
class ValidatedImage:
    image: Image.Image  # decoded, EXIF-corrected RGB image (not yet resized)
    original_width: int
    original_height: int
    source_format: str
    original_bytes: int
    compressed_bytes: int
    brightness: float  # 0-255 mean luma
    blur_score: float  # variance of Laplacian; higher is sharper
    warnings: list[str]


def decode_base64_image(payload: str, max_bytes: int) -> bytes:
    if not isinstance(payload, str) or not payload.strip():
        raise ImageValidationError("No image data was provided.")
    raw = payload.strip()
    if raw.startswith("data:"):
        if "," not in raw:
            raise ImageValidationError("Image data URL is malformed.")
        raw = raw.split(",", 1)[1]
    raw = "".join(raw.split())
    try:
        data = base64.b64decode(raw, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise ImageValidationError("Image data is not valid base64.") from exc
    if len(data) < 128:
        raise ImageValidationError("Image data is too small to analyze.")
    if len(data) > max_bytes:
        raise ImageValidationError(
            f"Image is too large ({len(data) / 1024 / 1024:.1f} MB). Limit is {max_bytes / 1024 / 1024:.1f} MB."
        )
    return data


def _blur_and_brightness(image: Image.Image) -> tuple[float, float]:
    small = image.convert("L").resize((256, 256))
    pixels = np.asarray(small, dtype=np.float32)
    brightness = float(pixels.mean())
    # 3x3 Laplacian convolution implemented with numpy slicing.
    lap = (
        -4.0 * pixels[1:-1, 1:-1]
        + pixels[:-2, 1:-1]
        + pixels[2:, 1:-1]
        + pixels[1:-1, :-2]
        + pixels[1:-1, 2:]
    )
    return brightness, float(lap.var())


def validate_image_bytes(data: bytes, max_pixels: int = 40_000_000) -> ValidatedImage:
    try:
        with Image.open(io.BytesIO(data)) as probe:
            fmt = (probe.format or "").upper()
            width, height = probe.size
            if fmt not in ALLOWED_FORMATS and fmt != "":
                raise ImageValidationError(f"Unsupported image format: {fmt}.")
            if width < 64 or height < 64:
                raise ImageValidationError("Image is too small. Use a photo at least 64x64 pixels.")
            if width * height > max_pixels:
                raise ImageValidationError("Image resolution is too large.")
            probe.verify()
        # Re-open after verify(); Pillow closes the image on verify.
        with Image.open(io.BytesIO(data)) as img:
            img = ImageOps.exif_transpose(img)
            image = img.convert("RGB")
    except ImageValidationError:
        raise
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError) as exc:
        raise ImageValidationError("The file is not a readable image.") from exc

    brightness, blur_score = _blur_and_brightness(image)
    warnings: list[str] = []
    if brightness < 45:
        warnings.append("The photo is dark. Better lighting gives a more reliable result.")
    elif brightness > 225:
        warnings.append("The photo is very bright. Glare can hide food details.")
    if blur_score < 35:
        warnings.append("The photo looks blurry. Hold the camera steady for a sharper result.")

    return ValidatedImage(
        image=image,
        original_width=image.width,
        original_height=image.height,
        source_format=fmt or "UNKNOWN",
        original_bytes=len(data),
        compressed_bytes=len(data),
        brightness=round(brightness, 1),
        blur_score=round(blur_score, 1),
        warnings=warnings,
    )


def compress_for_model(validated: ValidatedImage, max_side: int = 1024, quality: int = 85) -> tuple[str, bytes]:
    """Resizes to a model-friendly JPEG and returns (data_url, jpeg_bytes)."""
    img = validated.image.copy()
    img.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=quality, optimize=True)
    jpeg = buf.getvalue()
    validated.compressed_bytes = len(jpeg)
    b64 = base64.b64encode(jpeg).decode("ascii")
    return f"data:image/jpeg;base64,{b64}", jpeg
