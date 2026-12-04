import hashlib
import secrets
from datetime import datetime, timezone

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.models import Complaint, ComplaintContact, StatusEvent
from app.schemas import ComplaintCreateRequest


INITIAL_PUBLIC_MESSAGE = "Your report has been received and is awaiting review."


def create_complaint(
    session: Session, request: ComplaintCreateRequest
) -> tuple[Complaint, str]:
    """Save a report and its initial timeline event in one transaction.

    The clear tracking code exists only long enough to return it once to the
    citizen. The database receives only its SHA-256 digest.
    """
    tracking_code = secrets.token_urlsafe(24)
    reference_code = (
        f"CL-{datetime.now(timezone.utc).year}-{secrets.token_hex(6).upper()}"
    )
    complaint = Complaint(
        reference_code=reference_code,
        tracking_secret_hash=hashlib.sha256(tracking_code.encode("utf-8")).digest(),
        category=request.category,
        title=request.title,
        description=request.description,
        location_text=request.location_text,
        status="submitted",
    )

    if request.contact_type and request.contact_value:
        complaint.contact = ComplaintContact(
            contact_type=request.contact_type,
            contact_value=request.contact_value,
        )

    complaint.status_events.append(
        StatusEvent(
            from_status=None,
            to_status="submitted",
            public_message=INITIAL_PUBLIC_MESSAGE,
            actor_type="citizen",
        )
    )
    session.add(complaint)

    try:
        session.commit()
        session.refresh(complaint)
    except SQLAlchemyError:
        session.rollback()
        raise

    return complaint, tracking_code
