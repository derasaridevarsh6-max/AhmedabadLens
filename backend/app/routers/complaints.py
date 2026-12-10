from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.schemas import (
    ComplaintCreateRequest,
    ComplaintCreateResponse,
    ComplaintTrackRequest,
    ComplaintTrackResponse,
    ComplaintTriageRequest,
    ComplaintTriageResponse,
    PublicStatusEvent,
)
from app.services.triage import triage_report
from app.services.photos import MAX_PHOTO_BYTES, save_complaint_photo
from app.models import Complaint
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
        has_photo=complaint.photo is not None,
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


@router.post("/complaints/check", response_model=ComplaintTriageResponse)
def check_complaint(payload: ComplaintTriageRequest, session: Session = Depends(get_db)) -> ComplaintTriageResponse:
    """Suggest a category and flag a possible nearby duplicate without disclosing its details."""
    return triage_report(session, payload)


@router.post("/complaints/photo", status_code=status.HTTP_201_CREATED)
async def upload_complaint_photo(
    response: Response,
    reference_code: str = Form(min_length=10, max_length=20),
    tracking_code: str = Form(min_length=32, max_length=64),
    image: UploadFile = File(),
    session: Session = Depends(get_db),
) -> dict[str, str]:
    """Attach one validated photo after proving ownership with the private tracking code."""
    prevent_caching(response)
    complaint = find_tracked_complaint(session, reference_code.strip().upper(), tracking_code)
    if complaint is None:
        raise HTTPException(status_code=404, detail="We couldn't find a report with those details.")
    data = await image.read(MAX_PHOTO_BYTES + 1)
    if len(data) > MAX_PHOTO_BYTES:
        raise HTTPException(status_code=413, detail="Photos must be 5 MB or smaller.")
    try:
        if complaint.photo is not None:
            session.delete(complaint.photo)
        save_complaint_photo(session, complaint, data)
        session.commit()
    except Exception:
        session.rollback()
        raise
    return {"message": "Photo attached to the report."}


@router.post("/complaints/photo/view")
def view_tracked_photo(payload: ComplaintTrackRequest, response: Response,
                       session: Session = Depends(get_db)) -> Response:
    """Stream the photo only after the same private proof required for report tracking."""
    prevent_caching(response)
    complaint = find_tracked_complaint(session, payload.reference_code, payload.tracking_code)
    if complaint is None or complaint.photo is None:
        raise HTTPException(status_code=404, detail="Photo not found.")
    return Response(content=complaint.photo.image_data, media_type=complaint.photo.content_type,
                    headers={"Cache-Control":"no-store", "X-Content-Type-Options":"nosniff"})
