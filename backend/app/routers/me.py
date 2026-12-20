"""Everything a person does with their own account and donor profile."""
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, Response, UploadFile
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..common import Body, Group, Phone, area_out, get_area, limit, text
from ..config import get_settings
from ..db import get_db
from ..errors import fail, not_found
from ..models import (
    OPEN_STATUSES, BloodRequest, CampaignRegistration, Delivery, Donation, DonorMatch, DonorProfile,
    Notification, PushSubscription, Report, SecureDocument, User, VerificationSubmission, now,
)
from ..notify import notify_staff
from ..queue import enqueue
from ..rules import get_rules, may_be_asked, reminder_date, today
from ..security import COOKIE, current_user, donor_user, encrypt, password_ok
from .auth import DonorIn, make_donor, user_out

router = APIRouter(prefix="/me", tags=["my account"])
MAX_FILE = 5 * 1024 * 1024
CONSENT_TEXT = (
    "I agree that authorised Rokto CTG reviewers may view my identity and blood-group documents "
    "only to verify my donor profile. Documents are encrypted and deleted after review."
)


class ProfileIn(Body):
    name: text(100, 2) | None = None
    phone: Phone | None = None
    language: Literal["en", "bn"] | None = None
    email_alerts: bool | None = None
    push_alerts: bool | None = None
    campaign_news: bool | None = None


class DonorPatch(Body):
    blood_group: Group | None = None
    area_id: int | None = None
    availability: Literal["available", "unavailable", "dnd"] | None = None
    emergency_consent: bool | None = None
    reminder_consent: bool | None = None
    listed_publicly: bool | None = None


class DonationIn(Body):
    donation_date: date
    place: text(160, 0) = ""
    donation_type: Literal["whole_blood", "platelets", "plasma"] = "whole_blood"


class DeleteIn(Body):
    password: str


class SubscriptionIn(Body):
    endpoint: text(2000)
    p256dh: text(200)
    auth: text(100)


def badges(confirmed: int) -> list[str]:
    steps = [(1, "first_donation"), (3, "regular_donor"), (10, "community_hero")]
    return [name for need, name in steps if confirmed >= need]


def donor_out(db: Session, donor: DonorProfile) -> dict:
    policy = get_rules(db, "policy")
    due = reminder_date(donor, policy)
    donations = db.scalars(select(Donation).where(Donation.donor_id == donor.user_id)
                           .order_by(Donation.donation_date.desc(), Donation.id.desc())).all()
    last = db.scalars(select(VerificationSubmission).where(VerificationSubmission.user_id == donor.user_id)
                      .order_by(VerificationSubmission.id.desc()).limit(1)).first()
    return {
        "blood_group": donor.blood_group, "area": area_out(donor.area), "availability": donor.availability,
        "verification_status": donor.verification_status, "last_donation_date": donor.last_donation_date,
        "reminder_date": due, "may_be_ready": may_be_asked(donor, policy),
        "policy_reviewed": bool(policy["approved_by"]),
        "emergency_consent": donor.emergency_consent, "reminder_consent": donor.reminder_consent,
        "listed_publicly": donor.listed_publicly,
        "review_note": last.review_note if last and donor.verification_status == "rejected" else None,
        "badges": badges(sum(d.status == "confirmed" for d in donations)),
        "donations": [{"id": d.id, "date": d.donation_date, "place": d.place, "type": d.donation_type,
                       "status": d.status} for d in donations],
    }


def refresh_last_donation(db: Session, user_id: int) -> None:
    db.flush()
    newest = db.scalar(select(func.max(Donation.donation_date)).where(Donation.donor_id == user_id))
    if newest:
        donor = db.get(DonorProfile, user_id)
        if donor:
            donor.last_donation_date = newest


@router.patch("")
def update_profile(data: ProfileIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    changes = data.model_dump(exclude_none=True)
    renamed = "name" in changes and changes["name"] != user.name
    for key, value in changes.items():
        setattr(user, key, value)
    if renamed and user.donor and user.donor.verification_status in ("verified", "pending"):
        user.donor.verification_status = "unverified"
        close_pending_reviews(db, user.id)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise fail(409, "Another account uses this phone number.", "এই ফোন নম্বরে অন্য অ্যাকাউন্ট আছে।")
    return user_out(user)


def close_pending_reviews(db: Session, user_id: int) -> None:
    db.execute(update(VerificationSubmission).where(
        VerificationSubmission.user_id == user_id, VerificationSubmission.review_status == "pending")
        .values(review_status="withdrawn", reviewed_at=now()))


@router.get("/donor")
def my_donor(user: User = Depends(donor_user), db: Session = Depends(get_db)):
    return donor_out(db, user.donor)


@router.post("/donor", status_code=201)
def become_donor(data: DonorIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.donor:
        raise fail(409, "You already have a donor profile.", "আপনার রক্তদাতা প্রোফাইল আগে থেকেই আছে।")
    donor = make_donor(db, user, data)
    db.commit()
    return donor_out(db, donor)


@router.patch("/donor")
def update_donor(data: DonorPatch, user: User = Depends(donor_user), db: Session = Depends(get_db)):
    donor = user.donor
    changes = data.model_dump(exclude_none=True)
    if "area_id" in changes:
        get_area(db, changes["area_id"])
    if changes.get("blood_group", donor.blood_group) != donor.blood_group:
        donor.verification_status = "unverified"  # new group needs new evidence
        close_pending_reviews(db, user.id)
    for key, value in changes.items():
        setattr(donor, key, value)
    db.commit()
    db.refresh(donor)
    return donor_out(db, donor)


@router.post("/donations", status_code=201)
def add_donation(data: DonationIn, user: User = Depends(donor_user), db: Session = Depends(get_db)):
    if data.donation_date > today():
        raise fail(422, "The donation date can't be in the future.", "রক্তদানের তারিখ ভবিষ্যতের হতে পারে না।")
    if db.scalar(select(Donation.id).where(Donation.donor_id == user.id, Donation.donation_date == data.donation_date)):
        raise fail(409, "You already recorded a donation on this date.", "এই তারিখের রক্তদান আগেই যোগ করা হয়েছে।")
    db.add(Donation(donor_id=user.id, **data.model_dump()))
    refresh_last_donation(db, user.id)
    db.commit()
    return donor_out(db, user.donor)


@router.delete("/donations/{donation_id}")
def remove_donation(donation_id: int, user: User = Depends(donor_user), db: Session = Depends(get_db)):
    d = db.get(Donation, donation_id)
    if not d or d.donor_id != user.id:
        raise not_found()
    if d.status == "confirmed":
        raise fail(409, "Confirmed donations can't be removed.", "নিশ্চিত করা রক্তদান মুছে ফেলা যায় না।")
    removed = d.donation_date
    db.delete(d)
    db.flush()
    newest = db.scalar(select(func.max(Donation.donation_date)).where(Donation.donor_id == user.id))
    if newest or user.donor.last_donation_date == removed:
        user.donor.last_donation_date = newest
    db.commit()
    return donor_out(db, user.donor)


def sniff(data: bytes) -> str | None:
    """Trust the file's own bytes, not its name."""
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"%PDF-"):
        return "application/pdf"
    return None


@router.post("/verification", status_code=201)
def submit_verification(
    consent: bool = Form(...), identity: UploadFile = File(...), blood_group: UploadFile = File(...),
    user: User = Depends(donor_user), db: Session = Depends(get_db),
):
    limit(f"verify:{user.id}", 5, 86400)
    donor = db.scalars(select(DonorProfile).where(DonorProfile.user_id == user.id).with_for_update()).one()
    if not consent:
        raise fail(422, "We need your consent to review your documents.", "কাগজপত্র যাচাই করতে আপনার সম্মতি প্রয়োজন।")
    if donor.verification_status in ("pending", "verified"):
        raise fail(409, "Your profile is already verified or being reviewed.", "আপনার প্রোফাইল ইতিমধ্যে যাচাইকৃত বা যাচাই চলছে।")
    sub = VerificationSubmission(user_id=user.id, blood_group=donor.blood_group, consent_text=CONSENT_TEXT)
    for kind, file in (("identity", identity), ("blood_group", blood_group)):
        data = file.file.read(MAX_FILE + 1)
        if len(data) > MAX_FILE:
            raise fail(413, "Each file must be smaller than 5 MB.", "প্রতিটি ফাইল ৫ মেগাবাইটের কম হতে হবে।")
        content_type = sniff(data)
        if not content_type:
            raise fail(422, "Use a JPG, PNG or PDF file.", "JPG, PNG বা PDF ফাইল দিন।")
        sub.documents.append(SecureDocument(document_type=kind, content_type=content_type, ciphertext=encrypt(data)))
    db.add(sub)
    donor.verification_status = "pending"
    notify_staff(db, ("New donor to verify", "A donor sent documents for review."),
                 ("নতুন রক্তদাতা যাচাই", "একজন রক্তদাতা যাচাইয়ের জন্য কাগজপত্র পাঠিয়েছেন।"), "/admin?tab=verify")
    db.commit()
    enqueue("deliver")
    return donor_out(db, donor)


@router.get("/alerts")
def my_alerts(user: User = Depends(donor_user), db: Session = Depends(get_db)):
    rows = db.execute(select(DonorMatch, BloodRequest).join(BloodRequest).where(DonorMatch.donor_id == user.id)
                      .order_by(DonorMatch.id.desc()).limit(20)).all()
    return [{"request_id": r.id, "blood_group": r.blood_group, "quantity": r.quantity, "area": area_out(r.area),
             "hospital": r.hospital, "required_at": r.required_at, "urgency": r.urgency, "status": r.status,
             "distance_km": m.distance_km, "response": m.response_status} for m, r in rows]


# ---- notifications ----

@router.get("/notifications")
def notifications(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Notification).where(Notification.user_id == user.id)
                      .order_by(Notification.id.desc()).limit(60)).all()
    return [{"id": n.id, "type": n.type, "title": n.title, "title_bn": n.title_bn, "body": n.body, "body_bn": n.body_bn,
             "link": n.link, "read": n.read_at is not None, "created_at": n.created_at} for n in rows]


@router.get("/notifications/unread")
def unread(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return {"count": db.scalar(select(func.count()).select_from(Notification).where(
        Notification.user_id == user.id, Notification.read_at.is_(None)))}


@router.post("/notifications/read", status_code=204)
def mark_read(user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.execute(update(Notification).where(Notification.user_id == user.id, Notification.read_at.is_(None))
               .values(read_at=now()))
    db.commit()


@router.get("/push/key")
def push_key():
    return {"key": get_settings().vapid_public_key or None}


PUSH_HOSTS = (".googleapis.com", ".mozilla.com", ".mozilla.org", ".push.apple.com", ".notify.windows.com", ".microsoft.com")


@router.post("/push", status_code=204)
def subscribe(data: SubscriptionIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    from urllib.parse import urlsplit
    url = urlsplit(data.endpoint)
    # Only real browser push services, so nobody can make the server call other addresses.
    if url.scheme != "https" or not ("." + (url.hostname or "")).endswith(PUSH_HOSTS):
        raise fail(422, "This browser's push service isn't supported.", "এই ব্রাউজারের পুশ সেবা সমর্থিত নয়।")
    db.execute(delete(PushSubscription).where(PushSubscription.endpoint == data.endpoint))
    db.add(PushSubscription(user_id=user.id, **data.model_dump()))
    user.push_alerts = True
    db.commit()


@router.post("/delete", status_code=204)
def delete_account(data: DeleteIn, response: Response, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Erase personal data. Anonymous counts stay for the statistics."""
    limit(f"password:{user.id}", 10, 900)
    if not password_ok(data.password, user.password_hash):
        raise fail(400, "That password is not right.", "পাসওয়ার্ডটি ঠিক নয়।")
    if user.role == "admin":
        raise fail(409, "Admin accounts can't be deleted here.", "অ্যাডমিন অ্যাকাউন্ট এখান থেকে মুছে ফেলা যায় না।")
    for req in db.scalars(select(BloodRequest).where(BloodRequest.requester_id == user.id)):
        if req.status in OPEN_STATUSES:
            req.status, req.closed_at, req.next_match_at = "cancelled", now(), None
        req.contact_name, req.contact_phone, req.details = "Deleted", "", ""
    for match in db.scalars(select(DonorMatch).where(
            DonorMatch.donor_id == user.id, DonorMatch.response_status.in_(("notified", "accepted")),
            DonorMatch.outcome.is_(None))):
        match.response_status = "withdrawn"
    notes = select(Notification.id).where(Notification.user_id == user.id)
    db.execute(delete(Delivery).where(Delivery.notification_id.in_(notes)))
    db.execute(delete(Notification).where(Notification.user_id == user.id))
    for sub in db.scalars(select(VerificationSubmission).where(VerificationSubmission.user_id == user.id)):
        db.delete(sub)
    db.execute(delete(PushSubscription).where(PushSubscription.user_id == user.id))
    db.execute(delete(CampaignRegistration).where(CampaignRegistration.user_id == user.id))
    db.execute(delete(Donation).where(Donation.donor_id == user.id))
    db.execute(update(Report).where(Report.reporter_id == user.id).values(contact=""))
    if user.donor:
        db.delete(user.donor)
    user.name, user.email, user.phone = "Deleted user", f"deleted-{user.id}@deleted.invalid", None
    user.password_hash, user.account_status, user.session_version = "-", "deleted", user.session_version + 1
    db.commit()
    response.delete_cookie(COOKIE, path="/")
