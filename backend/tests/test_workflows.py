import asyncio
import asyncio
import hashlib
import unittest
import uuid
from unittest.mock import patch
from io import BytesIO

from PIL import Image

from fastapi import HTTPException, Request, Response
from starlette.datastructures import Headers, UploadFile
from starlette.datastructures import Headers
from starlette.datastructures import UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import engine
from app.models import Complaint, ComplaintContact, StaffUser, StatusEvent
from app.routers.admin import complaint_analytics, is_allowed_transition, login, update_status
from app.routers.complaints import track_complaint, upload_complaint_photo, view_tracked_photo, upload_complaint_photo, view_tracked_photo
from app.schemas import (
    AdminLoginRequest, AdminStatusUpdateRequest, ComplaintCreateRequest,
    ComplaintTrackRequest,
    ComplaintTriageRequest,
)
from app.security import hash_password, read_session_token, verify_password
from app.services.complaints import create_complaint, find_tracked_complaint
from app.services.triage import triage_report
from app.services.photos import sanitize_image
from app.services.ai import generate_text
from app.settings import settings


class SecurityUnitTests(unittest.TestCase):
    def test_photo_upload_is_reencoded_without_exif(self) -> None:
        original = Image.new("RGB", (12, 8), color="red")
        exif = Image.Exif()
        exif[0x010E] = "private photo metadata"
        source = BytesIO()
        original.save(source, format="JPEG", exif=exif)
        sanitized, content_type = sanitize_image(source.getvalue())
        self.assertEqual(content_type, "image/jpeg")
        with Image.open(BytesIO(sanitized)) as clean:
            self.assertEqual(clean.size, (12, 8))
            self.assertFalse(clean.getexif())

    def test_photo_upload_rejects_non_images(self) -> None:
        with self.assertRaises(HTTPException) as error:
            sanitize_image(b"not an image")
        self.assertEqual(error.exception.status_code, 415)

    def test_openai_responses_use_non_stored_requests(self) -> None:
        with patch.object(settings, "openai_api_key", "fake-key-for-test"), patch("app.services.ai.OpenAI") as client_class:
            client_class.return_value.responses.create.return_value.output_text = "Hello from a mocked model."
            answer = generate_text(instructions="Be concise.", user_text="Hello", max_output_tokens=20)
        self.assertEqual(answer, "Hello from a mocked model.")
        call = client_class.return_value.responses.create.call_args.kwargs
        self.assertFalse(call["store"])
        self.assertEqual(call["max_output_tokens"], 20)

    def test_password_hash_is_salted_and_verifiable(self) -> None:
        first = hash_password("a-long-local-admin-password")
        second = hash_password("a-long-local-admin-password")
        self.assertNotEqual(first, second)
        self.assertTrue(verify_password("a-long-local-admin-password", first))
        self.assertFalse(verify_password("wrong-password", first))

    def test_signed_sessions_reject_tampering_and_expiry(self) -> None:
        user_id = uuid.uuid4()
        secret = "a" * 48
        token = __import__("app.security", fromlist=["make_session_token"]).make_session_token(user_id, secret, 300)
        self.assertEqual(read_session_token(token, secret), user_id)
        self.assertIsNone(read_session_token(token + "x", secret))
        expired = __import__("app.security", fromlist=["make_session_token"]).make_session_token(user_id, secret, -1)
        self.assertIsNone(read_session_token(expired, secret))

    def test_only_documented_status_transitions_are_allowed(self) -> None:
        self.assertTrue(is_allowed_transition("submitted", "under_review"))
        self.assertTrue(is_allowed_transition("resolved", "in_progress"))
        self.assertTrue(is_allowed_transition("resolved", "closed"))
        self.assertFalse(is_allowed_transition("submitted", "resolved"))
        self.assertFalse(is_allowed_transition("closed", "in_progress"))


class DatabaseWorkflowTests(unittest.TestCase):
    def setUp(self) -> None:
        self.connection = engine.connect()
        self.outer_transaction = self.connection.begin()
        self.session = Session(bind=self.connection, join_transaction_mode="create_savepoint")

    def tearDown(self) -> None:
        self.session.close()
        self.outer_transaction.rollback()
        self.connection.close()

    def make_request(self) -> ComplaintCreateRequest:
        return ComplaintCreateRequest(
            category="roads", title="Pothole near the library",
            description="A deep pothole is affecting the left lane.",
            location_text="CivicLens local test location",
            contact_type="email", contact_value="resident@example.test",
        )

    def test_create_private_tracking_and_public_projection(self) -> None:
        complaint, secret = create_complaint(self.session, self.make_request())
        stored_hash = self.session.scalar(select(Complaint.tracking_secret_hash).where(
            Complaint.id == complaint.id))
        self.assertEqual(stored_hash, hashlib.sha256(secret.encode()).digest())
        self.assertIsNotNone(self.session.get(ComplaintContact, complaint.id))
        events = self.session.scalars(select(StatusEvent).where(
            StatusEvent.complaint_id == complaint.id)).all()
        self.assertEqual(len(events), 1)
        self.assertIsNone(events[0].from_status)
        self.assertEqual(events[0].to_status, "submitted")
        self.assertIsNotNone(find_tracked_complaint(self.session, complaint.reference_code, secret))
        self.assertIsNone(find_tracked_complaint(self.session, complaint.reference_code, secret + "x"))
        public = track_complaint(ComplaintTrackRequest(
            reference_code=complaint.reference_code, tracking_code=secret), Response(), self.session)
        self.assertNotIn("contact_value", public.model_dump())
        self.assertEqual(public.timeline[0].to_status, "submitted")

    def test_photo_upload_and_retrieval_require_private_tracking_code(self) -> None:
        complaint, secret = create_complaint(self.session, self.make_request())
        buffer = BytesIO()
        Image.new("RGB", (10, 10), color="blue").save(buffer, format="JPEG")
        upload = UploadFile(filename="issue.jpg", file=BytesIO(buffer.getvalue()),
                            headers=Headers({"content-type": "image/jpeg"}))
        result = asyncio.run(upload_complaint_photo(Response(), complaint.reference_code, secret, upload, self.session))
        self.assertEqual(result["message"], "Photo attached to the report.")
        tracked = track_complaint(ComplaintTrackRequest(reference_code=complaint.reference_code, tracking_code=secret), Response(), self.session)
        self.assertTrue(tracked.has_photo)
        image_response = view_tracked_photo(ComplaintTrackRequest(reference_code=complaint.reference_code, tracking_code=secret), Response(), self.session)
        self.assertEqual(image_response.media_type, "image/jpeg")
        self.assertEqual(image_response.headers["Cache-Control"], "no-store")
        with self.assertRaises(HTTPException) as error:
            view_tracked_photo(ComplaintTrackRequest(reference_code=complaint.reference_code, tracking_code=secret + "x"), Response(), self.session)
        self.assertEqual(error.exception.status_code, 404)

    def test_photo_upload_and_retrieval_require_private_tracking_code(self) -> None:
        complaint, secret = create_complaint(self.session, self.make_request())
        buffer = BytesIO()
        Image.new("RGB", (10, 10), color="blue").save(buffer, format="JPEG")
        upload = UploadFile(filename="issue.jpg", file=BytesIO(buffer.getvalue()),
                            headers=Headers({"content-type": "image/jpeg"}))
        result = asyncio.run(upload_complaint_photo(Response(), complaint.reference_code, secret, upload, self.session))
        self.assertEqual(result["message"], "Photo attached to the report.")
        tracked = track_complaint(ComplaintTrackRequest(reference_code=complaint.reference_code, tracking_code=secret), Response(), self.session)
        self.assertTrue(tracked.has_photo)
        image_response = view_tracked_photo(ComplaintTrackRequest(reference_code=complaint.reference_code, tracking_code=secret), Response(), self.session)
        self.assertEqual(image_response.media_type, "image/jpeg")
        self.assertEqual(image_response.headers["Cache-Control"], "no-store")
        with self.assertRaises(HTTPException) as error:
            view_tracked_photo(ComplaintTrackRequest(reference_code=complaint.reference_code, tracking_code=secret + "x"), Response(), self.session)
        self.assertEqual(error.exception.status_code, 404)

    def test_ai_triage_sends_only_consenting_text_not_location(self) -> None:
        request = ComplaintTriageRequest(title="Drain overflow", description="A storm drain is overflowing.",
            location_text="Private house number 123", use_ai=True)
        with patch("app.services.triage.generate_text", return_value="water_drainage") as model:
            result = triage_report(self.session, request)
        self.assertEqual(result.method, "ai")
        self.assertEqual(result.suggested_category, "water_drainage")
        self.assertNotIn("Private house number", model.call_args.kwargs["user_text"])

    def test_triage_suggests_category_and_anonymously_flags_duplicate(self) -> None:
        previous, _ = create_complaint(self.session, self.make_request())
        result = triage_report(self.session, ComplaintTriageRequest(
            title="Pothole near the library",
            description="A deep pothole is affecting the left lane.",
            location_text=previous.location_text,
        ))
        self.assertEqual(result.suggested_category, "roads")
        self.assertTrue(result.possible_duplicate)
        self.assertNotIn("reference_code", result.model_dump())

    def test_opt_in_coordinates_are_staff_only_and_feed_analytics(self) -> None:
        staff = StaffUser(email=f"map-{uuid.uuid4()}@civiclens.local", password_hash=hash_password("a-secure-local-password"))
        self.session.add(staff)
        self.session.flush()
        before = self.session.scalar(select(func.count()).select_from(Complaint)) or 0
        request = self.make_request().model_copy(update={"latitude": 23.0225, "longitude": 72.5714})
        complaint, secret = create_complaint(self.session, request)
        public = track_complaint(ComplaintTrackRequest(reference_code=complaint.reference_code, tracking_code=secret), Response(), self.session)
        self.assertNotIn("latitude", public.model_dump())
        report = complaint_analytics(Response(), self.session, staff)
        self.assertEqual(report["total"], before + 1)
        point = next(item for item in report["map_points"] if item["id"] == str(complaint.id))
        self.assertEqual(point["latitude"], 23.0225)

    def test_staff_login_uses_salted_hash_and_http_only_cookie(self) -> None:
        staff = StaffUser(email=f"staff-{uuid.uuid4()}@civiclens.local", password_hash=hash_password("a-secure-local-password"))
        self.session.add(staff)
        self.session.flush()
        request = Request({
            "type": "http", "method": "POST", "path": "/api/v1/admin/login",
            "headers": [], "query_string": b"", "scheme": "http",
            "server": ("127.0.0.1", 8000), "client": ("127.0.0.1", 45678),
            "root_path": "", "http_version": "1.1",
        })
        response = Response()
        result = login(AdminLoginRequest(email=staff.email, password="a-secure-local-password"), request, response, self.session)
        self.assertEqual(result.email, staff.email)
        cookie = response.headers["set-cookie"]
        self.assertIn("httponly", cookie.lower())
        self.assertIn("samesite=strict", cookie.lower())
        token = cookie.split(";", 1)[0].split("=", 1)[1]
        self.assertEqual(read_session_token(token, settings.admin_session_secret), staff.id)

    def test_status_change_is_audited_and_invalid_jump_is_rejected(self) -> None:
        staff = StaffUser(email=f"staff-{uuid.uuid4()}@civiclens.local", password_hash=hash_password("another-long-password"))
        self.session.add(staff)
        self.session.flush()
        complaint, _ = create_complaint(self.session, self.make_request())
        result = update_status(
            complaint.id,
            AdminStatusUpdateRequest(status="under_review", public_message="A city team is reviewing the report."),
            Response(), self.session, staff,
        )
        self.assertEqual(result.complaint.status, "under_review")
        self.assertEqual(result.event.from_status, "submitted")
        self.assertEqual(result.event.to_status, "under_review")
        audit_event = self.session.scalar(select(StatusEvent).where(
            StatusEvent.complaint_id == complaint.id, StatusEvent.to_status == "under_review"))
        self.assertEqual(audit_event.actor_type, "staff")
        self.assertEqual(audit_event.actor_id, staff.id)
        with self.assertRaises(HTTPException) as error:
            update_status(
                complaint.id,
                AdminStatusUpdateRequest(status="closed", public_message="Closing this report."),
                Response(), self.session, staff,
            )
        self.assertEqual(error.exception.status_code, 409)


if __name__ == "__main__":
    unittest.main()
