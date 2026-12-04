from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import (
    ComplaintCreateRequest,
    ComplaintCreateResponse,
    ComplaintTrackRequest,
    ComplaintTrackResponse,
    PublicStatusEvent,
)
from app.services.complaints import (
    INITIAL_PUBLIC_MESSAGE,
    create_complaint,
    find_tracked_complaint,
)

router = APIRouter(tags=["complaints"])


def prevent_caching(response: Response) -> None:
    """Keep one-time secrets and private report responses out of caches."""
    response.headers["Cache-Control"] = "no-store"
    response.headers["Pragma"] = "no-cache"


@router.post("/complaints", status_code=status.HTTP_201_CREATED, response_model=ComplaintCreateResponse)
def submit_complaint(
    payload: ComplaintCreateRequest,
    response: Response,
    session: Session = Depends(get_db),
) -> ComplaintCreateResponse:
    """Create a complaint and return its tracking code exactly once."""
    prevent_caching(response)
    try:
        complaint, tracking_code = create_complaint(session, payload)
    except SQLAlchemyError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="The report could not be saved right now. Please try again.",
        ) from None
    return ComplaintCreateResponse(
        reference_code=complaint.reference_code,
        tracking_code=tracking_code,
        status="submitted",
        message=INITIAL_PUBLIC_MESSAGE,
    )


@router.post("/complaints/track", response_model=ComplaintTrackResponse)
def track_complaint(
    payload: ComplaintTrackRequest,
    response: Response,
    session: Session = Depends(get_db),
) -> ComplaintTrackResponse:
    """Return citizen-visible details only after both credentials match."""
    prevent_caching(response)
    try:
        complaint = find_tracked_complaint(
            session, payload.reference_code, payload.tracking_code
        )
    except SQLAlchemyError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Status lookup is unavailable right now. Please try again.",
        ) from None
    if complaint is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="We couldn't find a report with those details. Check both values and try again.",
        )
    return ComplaintTrackResponse(
        reference_code=complaint.reference_code,
        category=complaint.category,
        title=complaint.title,
        description=complaint.description,
        location_text=complaint.location_text,
        status=complaint.status,
        created_at=complaint.created_at,
        updated_at=complaint.updated_at,
        timeline=[
            PublicStatusEvent(
                from_status=event.from_status,
                to_status=event.to_status,
                public_message=event.public_message,
                created_at=event.created_at,
            )
            for event in complaint.status_events
        ],
    )
