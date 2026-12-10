import hashlib
import hmac
import secrets
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import Complaint, ComplaintContact, StatusEvent
from app.schemas import ComplaintCreateRequest

INITIAL_PUBLIC_MESSAGE = "Your report has been received and is awaiting review."


def create_complaint(session: Session, request: ComplaintCreateRequest) -> tuple[Complaint, str]:
    """Save the complaint and first timeline event atomically; return the secret once."""
    tracking_code = secrets.token_urlsafe(24)
    reference_code = f"CL-{datetime.now(timezone.utc).year}-{secrets.token_hex(6).upper()}"
    complaint = Complaint(
        reference_code=reference_code,
        tracking_secret_hash=hashlib.sha256(tracking_code.encode("utf-8")).digest(),
        category=request.category,
        title=request.title,
        description=request.description,
        location_text=request.location_text,
        latitude=request.latitude,
        longitude=request.longitude,
        status="submitted",
    )
    if request.contact_type and request.contact_value:
        complaint.contact = ComplaintContact(
            contact_type=request.contact_type,
            contact_value=request.contact_value,
        )
    complaint.status_events.append(StatusEvent(
        from_status=None,
        to_status="submitted",
        public_message=INITIAL_PUBLIC_MESSAGE,
        actor_type="citizen",
    ))
    session.add(complaint)
    try:
        session.commit()
        session.refresh(complaint)
    except Exception:
        session.rollback()
        raise
    return complaint, tracking_code


def find_tracked_complaint(session: Session, reference_code: str, tracking_code: str) -> Complaint | None:
    """Return a report only if the reference and private secret both match."""
    complaint = session.scalar(
        select(Complaint).options(selectinload(Complaint.status_events))
        .where(Complaint.reference_code == reference_code)
    )
    candidate = hashlib.sha256(tracking_code.encode("utf-8")).digest()
    stored = complaint.tracking_secret_hash if complaint else bytes(32)
    if complaint is None or not hmac.compare_digest(stored, candidate):
        return None
    complaint.status_events.sort(key=lambda event: event.created_at)
    return complaint
