import uuid
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    LargeBinary,
    String,
    Text,
    Uuid,
    func,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    """Base class Alembic uses to discover the application's tables."""


class Complaint(Base):
    __tablename__ = "complaints"
    __table_args__ = (
        CheckConstraint(
            "category IN ('roads', 'water_drainage', 'waste_cleanliness', 'streetlights', 'other')",
            name="ck_complaints_category",
        ),
        CheckConstraint(
            "status IN ('submitted', 'under_review', 'in_progress', 'resolved', 'closed')",
            name="ck_complaints_status",
        ),
        Index("ix_complaints_status_created_at", "status", "created_at"),
        Index("ix_complaints_category_created_at", "category", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    reference_code: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    tracking_secret_hash: Mapped[bytes] = mapped_column(LargeBinary(32), nullable=False)
    category: Mapped[str] = mapped_column(String(30), nullable=False)
    title: Mapped[str] = mapped_column(String(90), nullable=False)
    description: Mapped[str] = mapped_column(String(1000), nullable=False)
    location_text: Mapped[str] = mapped_column(String(180), nullable=False)
    latitude: Mapped[float | None] = mapped_column(nullable=True)
    longitude: Mapped[float | None] = mapped_column(nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="submitted")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    contact: Mapped["ComplaintContact | None"] = relationship(
        back_populates="complaint", cascade="all, delete-orphan", uselist=False
    )
    status_events: Mapped[list["StatusEvent"]] = relationship(back_populates="complaint", order_by="StatusEvent.created_at")
    photo: Mapped["ComplaintPhoto | None"] = relationship(back_populates="complaint", uselist=False, cascade="all, delete-orphan")


class ComplaintContact(Base):
    __tablename__ = "complaint_contacts"
    __table_args__ = (
        CheckConstraint("contact_type IN ('email', 'phone')", name="ck_contact_type"),
    )

    complaint_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("complaints.id", ondelete="CASCADE"), primary_key=True
    )
    contact_type: Mapped[str] = mapped_column(String(10), nullable=False)
    contact_value: Mapped[str] = mapped_column(String(254), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    complaint: Mapped[Complaint] = relationship(back_populates="contact")


class StatusEvent(Base):
    __tablename__ = "status_events"
    __table_args__ = (
        CheckConstraint(
            "from_status IS NULL OR from_status IN ('submitted', 'under_review', 'in_progress', 'resolved', 'closed')",
            name="ck_status_events_from_status",
        ),
        CheckConstraint(
            "to_status IN ('submitted', 'under_review', 'in_progress', 'resolved', 'closed')",
            name="ck_status_events_to_status",
        ),
        CheckConstraint("actor_type IN ('citizen', 'staff', 'system')", name="ck_status_events_actor_type"),
        Index("ix_status_events_complaint_created_at", "complaint_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    complaint_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("complaints.id", name="fk_status_events_complaint_id_complaints"), nullable=False
    )
    from_status: Mapped[str | None] = mapped_column(String(20))
    to_status: Mapped[str] = mapped_column(String(20), nullable=False)
    public_message: Mapped[str] = mapped_column(Text, nullable=False)
    actor_type: Mapped[str] = mapped_column(String(10), nullable=False)
    actor_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("staff_users.id", ondelete="SET NULL", name="fk_status_events_actor_staff_user_id"))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    complaint: Mapped[Complaint] = relationship(back_populates="status_events")


class StaffUser(Base):
    __tablename__ = "staff_users"
    __table_args__ = (Index("ix_staff_users_email", "email", unique=True),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(254), nullable=False)
    password_hash: Mapped[str] = mapped_column(String(200), nullable=False)
    is_active: Mapped[bool] = mapped_column(default=True, nullable=False, server_default="true")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class ComplaintPhoto(Base):
    __tablename__ = "complaint_photos"

    complaint_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("complaints.id", ondelete="CASCADE"), primary_key=True
    )
    content_type: Mapped[str] = mapped_column(String(20), nullable=False)
    image_data: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    complaint: Mapped[Complaint] = relationship(back_populates="photo")
