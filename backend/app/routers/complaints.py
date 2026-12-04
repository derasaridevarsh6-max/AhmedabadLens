from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import ComplaintCreateRequest, ComplaintCreateResponse
from app.services.complaints import INITIAL_PUBLIC_MESSAGE, create_complaint

router = APIRouter(tags=["complaints"])


@router.post(
    "/complaints",
    status_code=status.HTTP_201_CREATED,
    response_model=ComplaintCreateResponse,
)
def submit_complaint(
    payload: ComplaintCreateRequest,
    response: Response,
    session: Session = Depends(get_db),
) -> ComplaintCreateResponse:
    """Create a complaint and return its tracking code exactly once."""
    response.headers["Cache-Control"] = "no-store"
    response.headers["Pragma"] = "no-cache"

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


