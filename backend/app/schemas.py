from datetime import datetime
from typing import Literal
import re
import uuid

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

ComplaintCategory = Literal["roads", "water_drainage", "waste_cleanliness", "streetlights", "other"]
ComplaintStatus = Literal["submitted", "under_review", "in_progress", "resolved", "closed"]
ContactType = Literal["email", "phone"]


class ComplaintCreateRequest(BaseModel):
    """Citizen-submitted report fields; no resident account is required."""
    model_config = ConfigDict(str_strip_whitespace=True)
    category: ComplaintCategory
    title: str = Field(min_length=1, max_length=90)
    description: str = Field(min_length=1, max_length=1000)
    location_text: str = Field(min_length=1, max_length=180)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    contact_type: ContactType | None = None
    contact_value: str | None = Field(default=None, min_length=1, max_length=254)

    @model_validator(mode="after")
    def validate_optional_contact(self) -> "ComplaintCreateRequest":
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Provide both coordinates or leave both empty.")
        if (self.contact_type is None) != (self.contact_value is None):
            raise ValueError("Provide both contact_type and contact_value, or leave both empty.")
        if self.contact_type == "email" and self.contact_value:
            if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", self.contact_value):
                raise ValueError("Enter a valid email address.")
        if self.contact_type == "phone" and self.contact_value:
            if not re.fullmatch(r"\+?[0-9 ().-]{7,24}", self.contact_value):
                raise ValueError("Enter a phone number using digits and common separators.")
            if not 7 <= len(re.sub(r"\D", "", self.contact_value)) <= 15:
                raise ValueError("Phone numbers must contain between 7 and 15 digits.")
        return self


class ComplaintCreateResponse(BaseModel):
    reference_code: str
    tracking_code: str
    status: ComplaintStatus
    message: str


class ComplaintTrackRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    reference_code: str = Field(min_length=10, max_length=20)
    tracking_code: str = Field(min_length=32, max_length=64)

    @field_validator("reference_code")
    @classmethod
    def normalize_reference(cls, value: str) -> str:
        return value.upper()


class PublicStatusEvent(BaseModel):
    from_status: ComplaintStatus | None
    to_status: ComplaintStatus
    public_message: str
    created_at: datetime


class ComplaintTrackResponse(BaseModel):
    """Resident-facing projection; excludes contact information."""
    reference_code: str
    category: ComplaintCategory
    title: str
    description: str
    location_text: str
    status: ComplaintStatus
    created_at: datetime
    updated_at: datetime
    timeline: list[PublicStatusEvent]
    has_photo: bool = False


class AdminLoginRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=200)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return value.lower()


class AdminSessionResponse(BaseModel):
    email: str
    authenticated: Literal[True] = True


class AdminComplaintSummary(BaseModel):
    id: uuid.UUID
    reference_code: str
    category: ComplaintCategory
    title: str
    location_text: str
    status: ComplaintStatus
    created_at: datetime


class AdminQueueResponse(BaseModel):
    items: list[AdminComplaintSummary]
    total: int
    limit: int
    offset: int


class AdminComplaintDetail(AdminComplaintSummary):
    description: str
    updated_at: datetime
    contact_type: ContactType | None = None
    contact_value: str | None = None
    timeline: list[PublicStatusEvent]
    has_photo: bool = False


class AdminStatusUpdateRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    status: ComplaintStatus
    public_message: str = Field(min_length=5, max_length=500)


class AdminStatusUpdateResponse(BaseModel):
    complaint: AdminComplaintSummary
    event: PublicStatusEvent


class ComplaintTriageRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    use_ai: bool = False
    title: str = Field(min_length=1, max_length=90)
    description: str = Field(min_length=1, max_length=1000)
    location_text: str = Field(min_length=1, max_length=180)

class ComplaintTriageResponse(BaseModel):
    suggested_category: ComplaintCategory
    confidence: float
    reason: str
    method: Literal["ai", "rules"] = "rules"
    possible_duplicate: bool
