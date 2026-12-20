from datetime import date, datetime, timezone

from sqlalchemy import (
    JSON, Boolean, CheckConstraint, Date, DateTime, Float, ForeignKey, Index, Integer,
    LargeBinary, String, Text, UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base

BLOOD_GROUPS = ("A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-")
OPEN_STATUSES = ("pending", "verifying", "notifying", "responses_received")
MATCHING_STATUSES = ("notifying", "responses_received")


def now() -> datetime:
    return datetime.now(timezone.utc)


TS = DateTime(timezone=True)


def fk(target: str, ondelete: str = "CASCADE", **kw):
    return mapped_column(ForeignKey(target, ondelete=ondelete), index=True, **kw)


class Area(Base):
    __tablename__ = "areas"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80), unique=True)
    name_bn: Mapped[str] = mapped_column(String(80))
    city: Mapped[str] = mapped_column(String(80), default="Chattogram")
    lat: Mapped[float] = mapped_column(Float)  # approximate centre of the neighbourhood
    lng: Mapped[float] = mapped_column(Float)


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(254), unique=True)
    phone: Mapped[str | None] = mapped_column(String(20), unique=True)
    password_hash: Mapped[str] = mapped_column(String(200))
    role: Mapped[str] = mapped_column(String(20), default="user")  # user, organizer, verifier, admin
    account_status: Mapped[str] = mapped_column(String(20), default="active")  # active, suspended, deleted
    language: Mapped[str] = mapped_column(String(2), default="en")
    email_alerts: Mapped[bool] = mapped_column(Boolean, default=True)
    push_alerts: Mapped[bool] = mapped_column(Boolean, default=True)
    campaign_news: Mapped[bool] = mapped_column(Boolean, default=False)
    session_version: Mapped[int] = mapped_column(Integer, default=1)
    terms_accepted_at: Mapped[datetime | None] = mapped_column(TS)
    created_at: Mapped[datetime] = mapped_column(TS, default=now)
    donor: Mapped["DonorProfile | None"] = relationship(back_populates="user", uselist=False)


class DonorProfile(Base):
    __tablename__ = "donor_profiles"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    blood_group: Mapped[str] = mapped_column(String(3), index=True)
    area_id: Mapped[int] = fk("areas.id", "RESTRICT")
    date_of_birth: Mapped[date] = mapped_column(Date)
    availability: Mapped[str] = mapped_column(String(20), default="available")  # available, unavailable, dnd
    verification_status: Mapped[str] = mapped_column(String(20), default="unverified")  # unverified, pending, verified, rejected
    last_donation_date: Mapped[date | None] = mapped_column(Date)
    emergency_consent: Mapped[bool] = mapped_column(Boolean, default=False)
    reminder_consent: Mapped[bool] = mapped_column(Boolean, default=True)
    listed_publicly: Mapped[bool] = mapped_column(Boolean, default=False)
    reminder_sent_for: Mapped[date | None] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(TS, default=now)
    user: Mapped[User] = relationship(back_populates="donor")
    area: Mapped[Area] = relationship()


class VerificationSubmission(Base):
    __tablename__ = "verification_submissions"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = fk("users.id")
    blood_group: Mapped[str] = mapped_column(String(3))
    review_status: Mapped[str] = mapped_column(String(20), default="pending", index=True)
    review_note: Mapped[str | None] = mapped_column(String(500))
    reviewer_id: Mapped[int | None] = fk("users.id", "SET NULL", nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(TS)
    consent_text: Mapped[str] = mapped_column(Text)
    consented_at: Mapped[datetime] = mapped_column(TS, default=now)
    created_at: Mapped[datetime] = mapped_column(TS, default=now)
    user: Mapped[User] = relationship(foreign_keys=[user_id])
    documents: Mapped[list["SecureDocument"]] = relationship(cascade="all, delete-orphan")


class SecureDocument(Base):
    """Encrypted file. Only the reviewer endpoint can decrypt it, and each view is logged."""
    __tablename__ = "secure_documents"
    id: Mapped[int] = mapped_column(primary_key=True)
    submission_id: Mapped[int] = fk("verification_submissions.id")
    document_type: Mapped[str] = mapped_column(String(20))  # identity, blood_group
    content_type: Mapped[str] = mapped_column(String(50))
    ciphertext: Mapped[bytes | None] = mapped_column(LargeBinary, deferred=True)
    deleted_at: Mapped[datetime | None] = mapped_column(TS)


class Donation(Base):
    __tablename__ = "donations"
    id: Mapped[int] = mapped_column(primary_key=True)
    donor_id: Mapped[int] = fk("users.id")
    request_id: Mapped[int | None] = fk("blood_requests.id", "SET NULL", nullable=True)
    donation_date: Mapped[date] = mapped_column(Date)
    donation_type: Mapped[str] = mapped_column(String(30), default="whole_blood")
    place: Mapped[str] = mapped_column(String(160), default="")
    status: Mapped[str] = mapped_column(String(20), default="self_reported")  # self_reported, confirmed
    created_at: Mapped[datetime] = mapped_column(TS, default=now)


class BloodRequest(Base):
    __tablename__ = "blood_requests"
    id: Mapped[int] = mapped_column(primary_key=True)
    requester_id: Mapped[int] = fk("users.id")
    blood_group: Mapped[str] = mapped_column(String(3), index=True)
    quantity: Mapped[int] = mapped_column(Integer)
    hospital: Mapped[str] = mapped_column(String(160))
    area_id: Mapped[int] = fk("areas.id", "RESTRICT")
    required_at: Mapped[datetime] = mapped_column(TS)
    expires_at: Mapped[datetime] = mapped_column(TS, index=True)
    urgency: Mapped[str] = mapped_column(String(10), default="normal")  # normal, urgent
    contact_name: Mapped[str] = mapped_column(String(100))
    contact_phone: Mapped[str] = mapped_column(String(20))
    details: Mapped[str] = mapped_column(String(500), default="")
    # pending, verifying, notifying, responses_received, fulfilled, cancelled, expired
    status: Mapped[str] = mapped_column(String(20), default="pending", index=True)
    moderation_note: Mapped[str | None] = mapped_column(String(500))
    flags: Mapped[list] = mapped_column(JSON, default=list)
    radius_km: Mapped[float | None] = mapped_column(Float)
    next_match_at: Mapped[datetime | None] = mapped_column(TS, index=True)
    created_at: Mapped[datetime] = mapped_column(TS, default=now)
    approved_at: Mapped[datetime | None] = mapped_column(TS)
    first_response_at: Mapped[datetime | None] = mapped_column(TS)
    closed_at: Mapped[datetime | None] = mapped_column(TS)
    requester: Mapped[User] = relationship()
    area: Mapped[Area] = relationship()
    matches: Mapped[list["DonorMatch"]] = relationship(back_populates="request")
    __table_args__ = (CheckConstraint("quantity between 1 and 10", name="quantity_range"),)


class DonorMatch(Base):
    __tablename__ = "donor_matches"
    id: Mapped[int] = mapped_column(primary_key=True)
    request_id: Mapped[int] = fk("blood_requests.id")
    donor_id: Mapped[int] = fk("users.id")
    match_reason: Mapped[str] = mapped_column(String(200))
    distance_km: Mapped[float] = mapped_column(Float)
    response_status: Mapped[str] = mapped_column(String(20), default="notified")  # notified, accepted, declined, withdrawn
    responded_at: Mapped[datetime | None] = mapped_column(TS)
    outcome: Mapped[str | None] = mapped_column(String(20))  # connected, donated, no_contact
    donor_feedback: Mapped[str | None] = mapped_column(String(20))  # connected, no_contact
    created_at: Mapped[datetime] = mapped_column(TS, default=now)
    request: Mapped[BloodRequest] = relationship(back_populates="matches")
    donor: Mapped[User] = relationship()
    # The database itself guarantees a donor is never alerted twice for one request.
    __table_args__ = (UniqueConstraint("request_id", "donor_id", name="one_alert_per_donor"),)


class Notification(Base):
    __tablename__ = "notifications"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = fk("users.id")
    request_id: Mapped[int | None] = fk("blood_requests.id", nullable=True)
    type: Mapped[str] = mapped_column(String(30))  # emergency, reminder, request_update, campaign, account, staff
    title: Mapped[str] = mapped_column(String(200))
    title_bn: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(String(600))
    body_bn: Mapped[str] = mapped_column(String(600))
    link: Mapped[str] = mapped_column(String(200), default="/notifications")
    read_at: Mapped[datetime | None] = mapped_column(TS)
    created_at: Mapped[datetime] = mapped_column(TS, default=now, index=True)


class Delivery(Base):
    """One email or push attempt for a notification."""
    __tablename__ = "notification_deliveries"
    id: Mapped[int] = mapped_column(primary_key=True)
    notification_id: Mapped[int] = fk("notifications.id")
    channel: Mapped[str] = mapped_column(String(10))  # email, push
    status: Mapped[str] = mapped_column(String(10), default="queued", index=True)  # queued, sent, failed, skipped
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    error: Mapped[str | None] = mapped_column(String(300))
    created_at: Mapped[datetime] = mapped_column(TS, default=now)
    sent_at: Mapped[datetime | None] = mapped_column(TS)
    notification: Mapped[Notification] = relationship()


class PushSubscription(Base):
    __tablename__ = "push_subscriptions"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = fk("users.id")
    endpoint: Mapped[str] = mapped_column(Text, unique=True)
    p256dh: Mapped[str] = mapped_column(String(200))
    auth: Mapped[str] = mapped_column(String(100))


class Hospital(Base):
    __tablename__ = "hospitals"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(160))
    name_bn: Mapped[str] = mapped_column(String(160), default="")
    kind: Mapped[str] = mapped_column(String(20), default="hospital")  # hospital, blood_bank
    area_id: Mapped[int] = fk("areas.id", "RESTRICT")
    address: Mapped[str] = mapped_column(String(250), default="")
    phone: Mapped[str] = mapped_column(String(60), default="")
    verified: Mapped[bool] = mapped_column(Boolean, default=False)  # only verified entries are public
    area: Mapped[Area] = relationship()


class Campaign(Base):
    __tablename__ = "campaigns"
    id: Mapped[int] = mapped_column(primary_key=True)
    organizer_id: Mapped[int] = fk("users.id")
    title: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(String(2000))
    venue: Mapped[str] = mapped_column(String(200))
    area_id: Mapped[int] = fk("areas.id", "RESTRICT")
    starts_at: Mapped[datetime] = mapped_column(TS)
    ends_at: Mapped[datetime] = mapped_column(TS)
    capacity: Mapped[int] = mapped_column(Integer, default=100)
    status: Mapped[str] = mapped_column(String(20), default="pending", index=True)  # pending, approved, rejected, cancelled
    created_at: Mapped[datetime] = mapped_column(TS, default=now)
    organizer: Mapped[User] = relationship()
    area: Mapped[Area] = relationship()


class CampaignRegistration(Base):
    __tablename__ = "campaign_registrations"
    id: Mapped[int] = mapped_column(primary_key=True)
    campaign_id: Mapped[int] = fk("campaigns.id")
    user_id: Mapped[int] = fk("users.id")
    created_at: Mapped[datetime] = mapped_column(TS, default=now)
    user: Mapped[User] = relationship()
    __table_args__ = (UniqueConstraint("campaign_id", "user_id", name="one_seat_per_user"),)


class Report(Base):
    __tablename__ = "reports"
    id: Mapped[int] = mapped_column(primary_key=True)
    reporter_id: Mapped[int | None] = fk("users.id", "SET NULL", nullable=True)
    contact: Mapped[str] = mapped_column(String(254), default="")
    target_type: Mapped[str] = mapped_column(String(20))  # request, user, campaign, contact
    target_id: Mapped[int | None] = mapped_column(Integer)
    reason: Mapped[str] = mapped_column(String(1000))
    status: Mapped[str] = mapped_column(String(20), default="open", index=True)  # open, resolved, dismissed
    action_taken: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(TS, default=now)
    reporter: Mapped[User | None] = relationship()


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id: Mapped[int] = mapped_column(primary_key=True)
    actor_id: Mapped[int | None] = fk("users.id", "SET NULL", nullable=True)
    action: Mapped[str] = mapped_column(String(60))
    target_type: Mapped[str] = mapped_column(String(30))
    target_id: Mapped[int | None] = mapped_column(Integer)
    details: Mapped[str] = mapped_column(String(600), default="")
    created_at: Mapped[datetime] = mapped_column(TS, default=now, index=True)
    actor: Mapped[User | None] = relationship()


class AppSetting(Base):
    __tablename__ = "app_settings"
    key: Mapped[str] = mapped_column(String(40), primary_key=True)
    value: Mapped[dict] = mapped_column(JSON)


Index("ix_requests_status_group", BloodRequest.status, BloodRequest.blood_group)
