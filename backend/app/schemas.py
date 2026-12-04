from typing import Literal
import re

from pydantic import BaseModel, ConfigDict, Field, model_validator


ComplaintCategory = Literal[
    "roads",
    "water_drainage",
    "waste_cleanliness",
    "streetlights",
    "other",
]
ComplaintStatus = Literal[
    "submitted",
    "under_review",
    "in_progress",
    "resolved",
    "closed",
]
ContactType = Literal["email", "phone"]


class ComplaintCreateRequest(BaseModel):
    """Citizen-submitted report fields; no resident account is required."""

    model_config = ConfigDict(str_strip_whitespace=True)

    category: ComplaintCategory
    title: str = Field(min_length=1, max_length=90)
    description: str = Field(min_length=1, max_length=1000)
    location_text: str = Field(min_length=1, max_length=180)
    contact_type: ContactType | None = None
    contact_value: str | None = Field(default=None, min_length=1, max_length=254)

    @model_validator(mode="after")
    def validate_optional_contact(self) -> "ComplaintCreateRequest":
        if (self.contact_type is None) != (self.contact_value is None):
            raise ValueError("Provide both contact_type and contact_value, or leave both empty.")

        if self.contact_type == "email" and self.contact_value:
            if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", self.contact_value):
                raise ValueError("Enter a valid email address.")

        if self.contact_type == "phone" and self.contact_value:
            if not re.fullmatch(r"\+?[0-9 ().-]{7,24}", self.contact_value):
                raise ValueError("Enter a phone number using digits and common separators.")
            digits = re.sub(r"\D", "", self.contact_value)
            if not 7 <= len(digits) <= 15:
                raise ValueError("Phone numbers must contain between 7 and 15 digits.")

        return self


class ComplaintCreateResponse(BaseModel):
    """One-time submission result. The tracking code is never stored in clear text."""

    reference_code: str
    tracking_code: str
    status: ComplaintStatus
    message: str
