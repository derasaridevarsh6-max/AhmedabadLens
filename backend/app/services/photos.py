"""Validate, strip metadata, and persist one small private image per complaint."""
from io import BytesIO
from fastapi import HTTPException
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy.orm import Session
from app.models import Complaint, ComplaintPhoto

MAX_PHOTO_BYTES = 5 * 1024 * 1024
MAX_IMAGE_PIXELS = 25_000_000

def sanitize_image(data: bytes) -> tuple[bytes, str]:
    if not data or len(data) > MAX_PHOTO_BYTES:
        raise HTTPException(status_code=413, detail="Photos must be 5 MB or smaller.")
    try:
        with Image.open(BytesIO(data)) as source:
            image_format = source.format
            if image_format not in ("JPEG", "PNG", "WEBP"):
                raise HTTPException(status_code=415, detail="Use a JPEG, PNG, or WebP image.")
            if source.width * source.height > MAX_IMAGE_PIXELS:
                raise HTTPException(status_code=413, detail="This image has too many pixels.")
            source.load()
            oriented = ImageOps.exif_transpose(source)
            mode = "RGBA" if "A" in oriented.getbands() else "RGB"
            clean = Image.frombytes(mode, oriented.size, oriented.convert(mode).tobytes())
        output = BytesIO()
        save_format = image_format
        options = {"optimize": True}
        if save_format in ("JPEG", "WEBP"):
            options["quality"] = 88
        clean.save(output, format=save_format, **options)
        sanitized = output.getvalue()
        if len(sanitized) > MAX_PHOTO_BYTES:
            raise HTTPException(status_code=413, detail="The processed photo exceeds 5 MB.")
        return sanitized, {"JPEG":"image/jpeg", "PNG":"image/png", "WEBP":"image/webp"}[save_format]
    except HTTPException:
        raise
    except (OSError, UnidentifiedImageError, Image.DecompressionBombError, ValueError):
        raise HTTPException(status_code=415, detail="The uploaded image could not be safely read.") from None

def save_complaint_photo(session: Session, complaint: Complaint, data: bytes) -> ComplaintPhoto:
    sanitized, content_type = sanitize_image(data)
    photo = ComplaintPhoto(complaint=complaint, content_type=content_type, image_data=sanitized)
    session.add(photo)
    return photo
