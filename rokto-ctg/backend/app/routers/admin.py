"""Staff tools. Verifiers review donors and requests; admins also manage users and policy."""
from datetime import timedelta
from statistics import median
from typing import Literal

from fastapi import APIRouter, Depends, Response
from pydantic import Field
from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session

from ..common import Body, area_out, audit, get_area, text
from ..db import get_db
from ..errors import fail, not_found
from ..models import (
    BLOOD_GROUPS, MATCHING_STATUSES, OPEN_STATUSES, AppSetting, Area, AuditLog, BloodRequest, Campaign, Delivery,
    Donation, DonorMatch, DonorProfile, Hospital, Report, SecureDocument, User, VerificationSubmission, now,
)
from ..notify import notify
from ..queue import enqueue
from ..rules import DEFAULTS, get_rules, today
from ..security import admin_user, decrypt, staff_user
from .public import campaign_out, hospital_out
from .requests import close_request, counts, public_out

router = APIRouter(prefix="/admin", tags=["staff"])


class ReviewIn(Body):
    decision: Literal["verified", "rejected"]
    note: text(500, 0) = ""


class ModerateIn(Body):
    action: Literal["start", "approve", "reject"]
    note: text(500, 0) = ""


class ResolveIn(Body):
    status: Literal["resolved", "dismissed"]
    action_taken: text(500, 0) = ""


class UserIn(Body):
    role: Literal["user", "organizer", "verifier", "admin"] | None = None
    account_status: Literal["active", "suspended"] | None = None
    reason: text(300, 0) = ""


class PolicyIn(Body):
    interval_days: int = Field(ge=56, le=365)
    min_age: int = Field(ge=18, le=25)
    max_age: int = Field(ge=45, le=75)
    allow_compatible: bool
    approved_by: text(160, 0) = ""


class MatchingIn(Body):
    start_km: float = Field(ge=1, le=20)
    step_km: float = Field(ge=1, le=20)
    max_km: float = Field(ge=1, le=60)
    wait_minutes: int = Field(ge=2, le=240)
    batch_size: int = Field(ge=1, le=200)
    daily_alert_cap: int = Field(ge=1, le=20)


class HospitalIn(Body):
    name: text(160, 3)
    name_bn: text(160, 0) = ""
    kind: Literal["hospital", "blood_bank"] = "hospital"
    area_id: int
    address: text(250, 0) = ""
    phone: text(60, 0) = ""
    verified: bool = False


class DecisionIn(Body):
    status: Literal["approved", "rejected"]


# ---- donor verification ----

@router.get("/verifications")
def verifications(staff: User = Depends(staff_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(VerificationSubmission).where(VerificationSubmission.review_status == "pending")
                      .order_by(VerificationSubmission.id).limit(50)).all()
    return [{"id": s.id, "name": s.user.name, "phone": s.user.phone, "email": s.user.email, "blood_group": s.blood_group,
             "date_of_birth": s.user.donor.date_of_birth if s.user.donor else None, "created_at": s.created_at,
             "area": area_out(s.user.donor.area) if s.user.donor else None,
             "documents": [{"id": d.id, "type": d.document_type, "content_type": d.content_type} for d in s.documents]}
            for s in rows]


@router.get("/documents/{document_id}")
def view_document(document_id: int, staff: User = Depends(staff_user), db: Session = Depends(get_db)):
    doc = db.get(SecureDocument, document_id)
    if not doc or doc.deleted_at or not doc.ciphertext:
        raise not_found()
    audit(db, staff, "document_viewed", "verification", doc.submission_id, doc.document_type)
    db.commit()
    headers = {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline"}
    if doc.content_type != "application/pdf":  # browsers refuse to show a sandboxed PDF
        headers["Content-Security-Policy"] = "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox"
    return Response(decrypt(doc.ciphertext), media_type=doc.content_type, headers=headers)


@router.post("/verifications/{submission_id}")
def review(submission_id: int, data: ReviewIn, staff: User = Depends(staff_user), db: Session = Depends(get_db)):
    sub = db.scalars(select(VerificationSubmission).where(VerificationSubmission.id == submission_id)
                     .with_for_update(of=VerificationSubmission)).first()
    if not sub:
        raise not_found()
    if sub.review_status != "pending":
        raise fail(409, "This was already reviewed.", "এটি আগেই যাচাই করা হয়েছে।")
    if sub.user_id == staff.id:
        raise fail(403, "Another reviewer must check your own documents.", "আপনার নিজের কাগজপত্র অন্য কেউ যাচাই করবেন।")
    if data.decision == "rejected" and not data.note:
        raise fail(422, "Tell the donor what to fix.", "রক্তদাতাকে কী ঠিক করতে হবে লিখুন।")
    sub.review_status, sub.review_note = data.decision, data.note or None
    sub.reviewer_id, sub.reviewed_at = staff.id, now()
    sub.user.donor.verification_status = data.decision
    if data.decision == "verified":
        notify(db, sub.user, "account", ("You're a verified donor", "Your documents are approved. You can now receive emergency alerts."),
               ("আপনি এখন যাচাইকৃত রক্তদাতা", "আপনার কাগজপত্র অনুমোদিত হয়েছে। এখন জরুরি অ্যালার্ট পাবেন।"), "/dashboard")
    else:
        notify(db, sub.user, "account", ("Your documents need a change", data.note),
               ("আপনার কাগজপত্রে পরিবর্তন দরকার", data.note), "/verify")
    audit(db, staff, f"donor_{data.decision}", "user", sub.user_id, data.note)
    db.commit()
    enqueue("deliver")
    return {"ok": True}


# ---- blood requests ----

@router.get("/requests")
def requests(view: Literal["queue", "active", "closed"] = "queue", staff: User = Depends(staff_user), db: Session = Depends(get_db)):
    statuses = {"queue": ("pending", "verifying"), "active": MATCHING_STATUSES, "closed": ("fulfilled", "cancelled", "expired")}[view]
    q = select(BloodRequest).where(BloodRequest.status.in_(statuses))
    q = q.order_by(BloodRequest.id.desc()) if view == "closed" else q.order_by(
        (BloodRequest.urgency == "urgent").desc(), BloodRequest.required_at)
    return [{**public_out(r), "hospital": r.hospital, "contact_name": r.contact_name, "contact_phone": r.contact_phone,
             "details": r.details, "flags": r.flags, "requester": r.requester.name, "moderation_note": r.moderation_note,
             "summary": counts(db, r.id)} for r in db.scalars(q.limit(60))]


@router.post("/requests/{request_id}")
def moderate(request_id: int, data: ModerateIn, staff: User = Depends(staff_user), db: Session = Depends(get_db)):
    r = db.scalars(select(BloodRequest).where(BloodRequest.id == request_id).with_for_update(of=BloodRequest)).first()
    if not r:
        raise not_found()
    if data.action == "start" and r.status == "pending":
        r.status = "verifying"
    elif data.action == "approve" and r.status in ("pending", "verifying"):
        if r.required_at <= now():
            raise fail(409, "The needed time has already passed.", "প্রয়োজনের সময় পার হয়ে গেছে।")
        r.status, r.approved_at, r.next_match_at = "notifying", now(), now()
        notify(db, r.requester, "request_update", ("Your request is approved", "We are alerting suitable donors nearby."),
               ("আপনার অনুরোধ অনুমোদিত", "আমরা কাছাকাছি উপযুক্ত রক্তদাতাদের জানাচ্ছি।"), f"/requests/{r.id}", r.id)
    elif data.action == "reject" and r.status in OPEN_STATUSES:
        if not data.note:
            raise fail(422, "Write the reason for the requester.", "অনুরোধকারীর জন্য কারণ লিখুন।")
        r.moderation_note = data.note
        close_request(db, r, "cancelled", (data.note, data.note))
    else:
        raise fail(409, "This request has already moved on. Refresh the page.", "অনুরোধটির অবস্থা বদলে গেছে। পেজটি রিফ্রেশ করুন।")
    audit(db, staff, f"request_{data.action}", "request", r.id, data.note)
    db.commit()
    enqueue("match", request_id=r.id)
    return {"ok": True}


# ---- reports ----

@router.get("/reports")
def reports(staff: User = Depends(staff_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Report).where(Report.status == "open").order_by(Report.id).limit(100)).all()
    return [{"id": r.id, "target_type": r.target_type, "target_id": r.target_id, "reason": r.reason, "contact": r.contact,
             "reporter": r.reporter.name if r.reporter else None, "created_at": r.created_at} for r in rows]


@router.post("/reports/{report_id}")
def resolve(report_id: int, data: ResolveIn, staff: User = Depends(staff_user), db: Session = Depends(get_db)):
    r = db.get(Report, report_id)
    if not r or r.status != "open":
        raise not_found()
    r.status, r.action_taken = data.status, data.action_taken
    audit(db, staff, f"report_{data.status}", r.target_type, r.target_id or r.id, data.action_taken)
    db.commit()
    return {"ok": True}


# ---- users ----

@router.get("/users")
def users(search: str = "", admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    q = select(User).where(User.account_status != "deleted")
    if search.strip():
        like = f"%{search.strip()}%"
        q = q.where(or_(User.name.ilike(like), User.email.ilike(like), User.phone.ilike(like)))
    return [{"id": u.id, "name": u.name, "email": u.email, "phone": u.phone, "role": u.role, "account_status": u.account_status,
             "created_at": u.created_at, "blood_group": u.donor.blood_group if u.donor else None,
             "verification_status": u.donor.verification_status if u.donor else None}
            for u in db.scalars(q.order_by(User.id.desc()).limit(60))]


@router.patch("/users/{user_id}")
def update_user(user_id: int, data: UserIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    user = db.get(User, user_id)
    if not user or user.account_status == "deleted":
        raise not_found()
    if user.id == admin.id:
        raise fail(409, "You can't change your own role or status.", "নিজের ভূমিকা বা অবস্থা বদলানো যায় না।")
    if data.role and data.role != user.role:
        audit(db, admin, "role_changed", "user", user.id, f"{user.role} to {data.role}. {data.reason}")
        user.role = data.role
    if data.account_status and data.account_status != user.account_status:
        audit(db, admin, f"user_{data.account_status}", "user", user.id, data.reason)
        user.account_status = data.account_status
        user.session_version += 1
        if data.account_status == "suspended":
            for r in db.scalars(select(BloodRequest).where(
                    BloodRequest.requester_id == user.id, BloodRequest.status.in_(OPEN_STATUSES))):
                close_request(db, r, "cancelled")
    db.commit()
    return {"ok": True}


# ---- policy, matching, directory, campaigns, audit ----

@router.get("/settings")
def read_settings(staff: User = Depends(staff_user), db: Session = Depends(get_db)):
    return {key: get_rules(db, key) for key in DEFAULTS}


def save_setting(db: Session, admin: User, key: str, value: dict) -> dict:
    row = db.get(AppSetting, key)
    if row:
        row.value = value
    else:
        db.add(AppSetting(key=key, value=value))
    audit(db, admin, "settings_changed", key, None, ", ".join(f"{k}={v}" for k, v in value.items()))
    db.commit()
    return value


@router.put("/settings/policy")
def save_policy(data: PolicyIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    return save_setting(db, admin, "policy", {**data.model_dump(), "approved_on": str(today()) if data.approved_by else ""})


@router.put("/settings/matching")
def save_matching(data: MatchingIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    if data.max_km < data.start_km:
        raise fail(422, "The widest distance must be larger than the first one.", "সর্বোচ্চ দূরত্ব শুরুর দূরত্বের চেয়ে বেশি হতে হবে।")
    return save_setting(db, admin, "matching", data.model_dump())


@router.get("/hospitals")
def all_hospitals(admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    return [hospital_out(h) for h in db.scalars(select(Hospital).order_by(Hospital.name))]


@router.put("/hospitals/{hospital_id}")
def save_hospital(hospital_id: int, data: HospitalIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    """Use id 0 to add a new entry."""
    get_area(db, data.area_id)
    if data.verified and not (data.phone and data.address):
        raise fail(422, "Add the phone number and address before marking this as checked.", "যাচাইকৃত করার আগে ফোন ও ঠিকানা দিন।")
    h = db.get(Hospital, hospital_id) if hospital_id else Hospital()
    if not h:
        raise not_found()
    for key, value in data.model_dump().items():
        setattr(h, key, value)
    db.add(h)
    db.flush()
    audit(db, admin, "hospital_saved", "hospital", h.id, h.name)
    db.commit()
    db.refresh(h)
    return hospital_out(h)


@router.delete("/hospitals/{hospital_id}", status_code=204)
def remove_hospital(hospital_id: int, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    h = db.get(Hospital, hospital_id)
    if not h:
        raise not_found()
    audit(db, admin, "hospital_removed", "hospital", h.id, h.name)
    db.delete(h)
    db.commit()


@router.get("/campaigns")
def waiting_campaigns(admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    return [campaign_out(db, c, admin) for c in db.scalars(select(Campaign).where(Campaign.status == "pending").order_by(Campaign.id))]


@router.post("/campaigns/{campaign_id}")
def decide_campaign(campaign_id: int, data: DecisionIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    c = db.get(Campaign, campaign_id)
    if not c or c.status != "pending":
        raise not_found()
    c.status = data.status
    ok = data.status == "approved"
    notify(db, c.organizer, "campaign",
           ("Your campaign is approved" if ok else "Your campaign was not approved", c.title),
           ("আপনার ক্যাম্পেইন অনুমোদিত" if ok else "আপনার ক্যাম্পেইন অনুমোদিত হয়নি", c.title), f"/campaigns/{c.id}")
    audit(db, admin, f"campaign_{data.status}", "campaign", c.id, c.title)
    db.commit()
    if ok:
        enqueue("campaign", campaign_id=c.id)
    return {"ok": True}


@router.get("/audit")
def audit_log(admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    return [{"id": a.id, "actor": a.actor.name if a.actor else None, "action": a.action, "target_type": a.target_type,
             "target_id": a.target_id, "details": a.details, "created_at": a.created_at}
            for a in db.scalars(select(AuditLog).order_by(AuditLog.id.desc()).limit(150))]


# ---- analytics ----

@router.get("/analytics")
def analytics(staff: User = Depends(staff_user), db: Session = Depends(get_db)):
    count = lambda q: db.scalar(q) or 0  # noqa: E731
    active = select(func.count()).select_from(DonorProfile).join(User).where(User.account_status == "active")
    groups = dict(db.execute(select(DonorProfile.blood_group, func.count()).join(User).where(
        DonorProfile.verification_status == "verified", User.account_status == "active").group_by(DonorProfile.blood_group)).all())
    by_status = dict(db.execute(select(BloodRequest.status, func.count()).group_by(BloodRequest.status)).all())
    total = sum(by_status.values())
    closed = sum(by_status.get(s, 0) for s in ("fulfilled", "cancelled", "expired"))
    waits = [(first - approved).total_seconds() / 60 for approved, first in db.execute(
        select(BloodRequest.approved_at, BloodRequest.first_response_at).where(
            BloodRequest.first_response_at.is_not(None), BloodRequest.approved_at.is_not(None)))]
    asked, answered = db.execute(select(func.count(), func.count(case((DonorMatch.response_status != "notified", 1))))
                                 .select_from(DonorMatch)).one()
    deliveries = dict(db.execute(select(Delivery.status, func.count()).group_by(Delivery.status)).all())
    tried = deliveries.get("sent", 0) + deliveries.get("failed", 0)
    day = func.date(func.timezone("Asia/Dhaka", BloodRequest.created_at))
    daily = {str(d): n for d, n in db.execute(select(day, func.count()).where(
        BloodRequest.created_at > now() - timedelta(days=15)).group_by(day))}
    area_rows = db.execute(select(Area.name, Area.name_bn, func.count(BloodRequest.id).label("n")).join(BloodRequest)
                           .group_by(Area.id).order_by(func.count(BloodRequest.id).desc()).limit(8)).all()
    pct = lambda a, b: round(100 * a / b) if b else None  # noqa: E731
    return {
        "waiting": {
            "verifications": count(select(func.count()).select_from(VerificationSubmission).where(VerificationSubmission.review_status == "pending")),
            "requests": by_status.get("pending", 0) + by_status.get("verifying", 0),
            "reports": count(select(func.count()).select_from(Report).where(Report.status == "open")),
            "campaigns": count(select(func.count()).select_from(Campaign).where(Campaign.status == "pending")),
        },
        "verified_donors": count(active.where(DonorProfile.verification_status == "verified")),
        "available_donors": count(active.where(DonorProfile.verification_status == "verified", DonorProfile.availability == "available")),
        "open_requests": sum(by_status.get(s, 0) for s in OPEN_STATUSES),
        "fulfilled_requests": by_status.get("fulfilled", 0),
        "confirmed_donations": count(select(func.count()).select_from(Donation).where(Donation.status == "confirmed")),
        "fulfilment_rate": pct(by_status.get("fulfilled", 0), closed),
        "response_rate": pct(answered, asked), "delivery_rate": pct(deliveries.get("sent", 0), tried),
        "report_rate": pct(count(select(func.count(func.distinct(Report.target_id))).where(Report.target_type == "request")), total),
        "median_minutes_to_response": round(median(waits)) if waits else None,
        "donors_by_group": [{"group": g, "count": groups.get(g, 0)} for g in BLOOD_GROUPS],
        "requests_by_status": by_status,
        "requests_by_day": [{"day": str(today() - timedelta(days=i)), "count": daily.get(str(today() - timedelta(days=i)), 0)} for i in range(13, -1, -1)],
        "requests_by_area": [{"name": n, "name_bn": b, "count": c} for n, b, c in area_rows],
    }
