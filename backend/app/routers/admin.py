from collections import deque
import threading
import time
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy import desc, func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import Complaint, StaffUser, StatusEvent
from app.schemas import (
    AdminComplaintDetail, AdminComplaintSummary, AdminLoginRequest,
    AdminQueueResponse, AdminSessionResponse, AdminStatusUpdateRequest,
    AdminStatusUpdateResponse, ComplaintCategory, ComplaintStatus, PublicStatusEvent,
)
from app.security import hash_password, make_session_token, read_session_token, verify_password
from app.settings import settings

router = APIRouter(prefix="/admin", tags=["admin"])
COOKIE_NAME = "civiclens_admin"
COOKIE_PATH = "/api/v1/admin"
RATE_WINDOW_SECONDS = 900
RATE_MAX_FAILURES = 8
_login_attempts: dict[str, deque[float]] = {}
_login_lock = threading.Lock()
_dummy_hash = hash_password("civiclens-invalid-account-placeholder")

ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "submitted": {"under_review"},
    "under_review": {"in_progress"},
    "in_progress": {"resolved"},
    "resolved": {"in_progress", "closed"},
    "closed": set(),
}


def is_allowed_transition(current: str, target: str) -> bool:
    return target in ALLOWED_TRANSITIONS.get(current, set())


def _secret() -> str:
    secret = settings.admin_session_secret
    if not secret or len(secret) < 32:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Staff sign-in is not configured on this installation.",
        )
    return secret


def _no_store(response: Response) -> None:
    response.headers["Cache-Control"] = "no-store"
    response.headers["Pragma"] = "no-cache"


def _rate_key(request: Request) -> str:
    return request.client.host if request.client else "unknown-client"


def _rate_limited(key: str, *, record_failure: bool = False) -> tuple[bool, int]:
    now = time.monotonic()
    with _login_lock:
        attempts = _login_attempts.setdefault(key, deque())
        while attempts and attempts[0] <= now - RATE_WINDOW_SECONDS:
            attempts.popleft()
        limited = len(attempts) >= RATE_MAX_FAILURES
        retry_after = max(1, int(RATE_WINDOW_SECONDS - (now - attempts[0]))) if limited else 0
        if record_failure and not limited:
            attempts.append(now)
        if not attempts:
            _login_attempts.pop(key, None)
    return limited, retry_after


def require_staff(
    request: Request, session: Session = Depends(get_db)
) -> StaffUser:
    token = request.cookies.get(COOKIE_NAME)
    staff_id = read_session_token(token, settings.admin_session_secret) if token else None
    staff = session.get(StaffUser, staff_id) if staff_id else None
    if staff is None or not staff.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sign in to continue.")
    return staff


def _summary(complaint: Complaint) -> AdminComplaintSummary:
    return AdminComplaintSummary(
        id=complaint.id, reference_code=complaint.reference_code,
        category=complaint.category, title=complaint.title,
        location_text=complaint.location_text, status=complaint.status,
        created_at=complaint.created_at,
    )


def _detail(complaint: Complaint) -> AdminComplaintDetail:
    return AdminComplaintDetail(
        **_summary(complaint).model_dump(), description=complaint.description,
        updated_at=complaint.updated_at,
        contact_type=complaint.contact.contact_type if complaint.contact else None,
        contact_value=complaint.contact.contact_value if complaint.contact else None,
        has_photo=complaint.photo is not None,
        timeline=[PublicStatusEvent(
            from_status=event.from_status, to_status=event.to_status,
            public_message=event.public_message, created_at=event.created_at,
        ) for event in complaint.status_events],
    )


@router.post("/login", response_model=AdminSessionResponse)
def login(payload: AdminLoginRequest, request: Request, response: Response,
          session: Session = Depends(get_db)) -> AdminSessionResponse:
    _no_store(response)
    secret = _secret()
    key = _rate_key(request)
    limited, retry_after = _rate_limited(key)
    if limited:
        response.headers["Retry-After"] = str(retry_after)
        raise HTTPException(status_code=429, detail="Too many sign-in attempts. Try again later.")

    staff = session.scalar(select(StaffUser).where(StaffUser.email == payload.email))
    password_ok = verify_password(payload.password, staff.password_hash if staff else _dummy_hash)
    if staff is None or not staff.is_active or not password_ok:
        _rate_limited(key, record_failure=True)
        raise HTTPException(status_code=401, detail="Email or password is incorrect.")

    with _login_lock:
        _login_attempts.pop(key, None)
    token = make_session_token(staff.id, secret, settings.admin_session_ttl_seconds)
    response.set_cookie(
        COOKIE_NAME, token, max_age=settings.admin_session_ttl_seconds,
        httponly=True, secure=settings.admin_cookie_secure,
        samesite="strict", path=COOKIE_PATH,
    )
    return AdminSessionResponse(email=staff.email)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(response: Response) -> Response:
    _no_store(response)
    response.delete_cookie(COOKIE_NAME, path=COOKIE_PATH, httponly=True,
                          secure=settings.admin_cookie_secure, samesite="strict")
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.get("/session", response_model=AdminSessionResponse)
def current_session(response: Response, staff: StaffUser = Depends(require_staff)) -> AdminSessionResponse:
    _no_store(response)
    return AdminSessionResponse(email=staff.email)


@router.get("/complaints", response_model=AdminQueueResponse)
def list_complaints(
    response: Response,
    complaint_status: ComplaintStatus | None = Query(default=None, alias="status"),
    category: ComplaintCategory | None = None,
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    session: Session = Depends(get_db),
    _staff: StaffUser = Depends(require_staff),
) -> AdminQueueResponse:
    _no_store(response)
    filters = []
    if complaint_status:
        filters.append(Complaint.status == complaint_status)
    if category:
        filters.append(Complaint.category == category)
    total = session.scalar(select(func.count()).select_from(Complaint).where(*filters)) or 0
    rows = session.scalars(
        select(Complaint).where(*filters).order_by(desc(Complaint.created_at))
        .limit(limit).offset(offset)
    ).all()
    return AdminQueueResponse(items=[_summary(row) for row in rows], total=total,
                              limit=limit, offset=offset)


@router.get("/complaints/{complaint_id}", response_model=AdminComplaintDetail)
def get_complaint(
    complaint_id: uuid.UUID, response: Response,
    session: Session = Depends(get_db), _staff: StaffUser = Depends(require_staff),
) -> AdminComplaintDetail:
    _no_store(response)
    complaint = session.scalar(select(Complaint).options(
        selectinload(Complaint.contact), selectinload(Complaint.status_events)
    ).where(Complaint.id == complaint_id))
    if complaint is None:
        raise HTTPException(status_code=404, detail="Report not found.")
    return _detail(complaint)


@router.patch("/complaints/{complaint_id}/status", response_model=AdminStatusUpdateResponse)
def update_status(
    complaint_id: uuid.UUID, payload: AdminStatusUpdateRequest, response: Response,
    session: Session = Depends(get_db), staff: StaffUser = Depends(require_staff),
) -> AdminStatusUpdateResponse:
    _no_store(response)
    complaint = session.scalar(select(Complaint).options(
        selectinload(Complaint.status_events)
    ).where(Complaint.id == complaint_id))
    if complaint is None:
        raise HTTPException(status_code=404, detail="Report not found.")
    if not is_allowed_transition(complaint.status, payload.status):
        raise HTTPException(status_code=409, detail="That status change is not allowed from the current state.")

    previous_status = complaint.status
    complaint.status = payload.status
    event = StatusEvent(
        complaint_id=complaint.id, from_status=previous_status,
        to_status=payload.status, public_message=payload.public_message,
        actor_type="staff", actor_id=staff.id,
    )
    session.add(event)
    try:
        session.commit()
        session.refresh(complaint)
        session.refresh(event)
    except SQLAlchemyError:
        session.rollback()
        raise HTTPException(status_code=503, detail="Status update is unavailable right now.") from None
    return AdminStatusUpdateResponse(
        complaint=_summary(complaint),
        event=PublicStatusEvent(
            from_status=event.from_status, to_status=event.to_status,
            public_message=event.public_message, created_at=event.created_at,
        ),
    )


@router.get("/analytics")
def complaint_analytics(response: Response, session: Session = Depends(get_db),
                        _staff: StaffUser = Depends(require_staff)) -> dict:
    """Return aggregate metrics and opted-in coordinates to authenticated staff."""
    _no_store(response)
    totals = session.execute(select(Complaint.status, func.count()).group_by(Complaint.status)).all()
    categories = session.execute(select(Complaint.category, func.count()).group_by(Complaint.category)).all()
    geocoded = session.scalars(select(Complaint).where(
        Complaint.latitude.is_not(None), Complaint.longitude.is_not(None),
        Complaint.latitude.between(22.90, 23.20), Complaint.longitude.between(72.40, 72.80)
    ).order_by(desc(Complaint.created_at)).limit(500)).all()
    total = sum(count for _, count in totals)
    resolved = sum(count for value, count in totals if value in ("resolved", "closed"))
    return {
        "total": total,
        "open": sum(count for value, count in totals if value not in ("resolved", "closed")),
        "resolved": resolved,
        "resolution_rate": round(resolved * 100 / total) if total else 0,
        "by_status": {key: count for key, count in totals},
        "by_category": {key: count for key, count in categories},
        "map_points": [{"id": str(row.id), "title": row.title, "location_text": row.location_text,
                        "category": row.category, "status": row.status,
                        "latitude": row.latitude, "longitude": row.longitude}
                       for row in geocoded],
    }


@router.get("/complaints/{complaint_id}/photo")
def get_complaint_photo(complaint_id: uuid.UUID, response: Response,
                       session: Session = Depends(get_db), _staff: StaffUser = Depends(require_staff)) -> Response:
    """Only signed-in staff can view the report's attached image."""
    _no_store(response)
    complaint = session.scalar(select(Complaint).options(selectinload(Complaint.photo))
                               .where(Complaint.id == complaint_id))
    if complaint is None or complaint.photo is None:
        raise HTTPException(status_code=404, detail="Photo not found.")
    return Response(content=complaint.photo.image_data, media_type=complaint.photo.content_type,
                    headers={"Cache-Control":"no-store", "X-Content-Type-Options":"nosniff"})
