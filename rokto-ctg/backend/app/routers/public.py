"""Public information: areas, statistics, donor search, directory, campaigns, reports."""
from datetime import datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Request
from pydantic import EmailStr
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..chatbot import answer
from ..common import Body, Group, area_out, client_ip, get_area, limit, short_name, text
from ..db import get_db
from ..errors import fail, forbidden, not_found
from ..models import (
    MATCHING_STATUSES, Area, BloodRequest, Campaign, CampaignRegistration, DonorMatch, DonorProfile,
    Hospital, Report, User, now,
)
from ..notify import notify_staff
from ..queue import enqueue
from ..rules import distance_km, get_rules, may_be_asked
from ..security import current_user, optional_user

router = APIRouter(tags=["public"])


@router.get("/areas")
def areas(db: Session = Depends(get_db)):
    return [area_out(a) for a in db.scalars(select(Area).order_by(Area.name))]


@router.get("/stats")
def stats(db: Session = Depends(get_db)):
    """Real database figures only."""
    count = lambda q: db.scalar(q) or 0  # noqa: E731
    return {
        "verified_donors": count(select(func.count()).select_from(DonorProfile).join(User).where(
            DonorProfile.verification_status == "verified", User.account_status == "active")),
        "active_requests": count(select(func.count()).select_from(BloodRequest).where(
            BloodRequest.status.in_(MATCHING_STATUSES), BloodRequest.expires_at > now())),
        "successful_connections": count(select(func.count()).select_from(DonorMatch).where(
            DonorMatch.outcome.in_(("connected", "donated")))),
    }


@router.get("/donors")
def find_donors(request: Request, blood_group: Group, area_id: int, radius_km: float = 5, db: Session = Depends(get_db)):
    """Counts every suitable donor, but lists only those who agreed to appear."""
    limit(f"search:{client_ip(request)}", 60, 600)
    here, policy = get_area(db, area_id), get_rules(db, "policy")
    radius = max(1, min(radius_km, 40))
    rows = db.execute(select(DonorProfile, User, Area).join(User, User.id == DonorProfile.user_id)
                      .join(Area, Area.id == DonorProfile.area_id).where(
        DonorProfile.blood_group == blood_group, DonorProfile.verification_status == "verified",
        DonorProfile.availability == "available", User.account_status == "active")).all()
    found = []
    for donor, user, area in rows:
        km = distance_km(here.lat, here.lng, area.lat, area.lng)
        if km <= radius and may_be_asked(donor, policy):
            found.append((km, donor, user, area))
    found.sort(key=lambda x: x[0])
    return {
        "total": len(found),
        "donors": [{"name": short_name(user.name), "blood_group": donor.blood_group, "area": area_out(area),
                    "distance_km": round(km)} for km, donor, user, area in found if donor.listed_publicly][:50],
    }


@router.get("/hospitals")
def hospitals(db: Session = Depends(get_db)):
    rows = db.scalars(select(Hospital).where(Hospital.verified.is_(True)).order_by(Hospital.name))
    return [hospital_out(h) for h in rows]


def hospital_out(h: Hospital) -> dict:
    return {"id": h.id, "name": h.name, "name_bn": h.name_bn, "kind": h.kind, "area": area_out(h.area),
            "address": h.address, "phone": h.phone, "verified": h.verified}


# ---- campaigns ----

class CampaignIn(Body):
    title: text(160, 4)
    description: text(2000, 10)
    venue: text(200, 3)
    area_id: int
    starts_at: datetime
    ends_at: datetime
    capacity: int = 100


def campaign_out(db: Session, c: Campaign, user: User | None) -> dict:
    seats = db.scalar(select(func.count()).select_from(CampaignRegistration).where(CampaignRegistration.campaign_id == c.id))
    mine = bool(user and db.scalar(select(CampaignRegistration.id).where(
        CampaignRegistration.campaign_id == c.id, CampaignRegistration.user_id == user.id)))
    manage = bool(user and (user.id == c.organizer_id or user.role == "admin"))
    out = {"id": c.id, "title": c.title, "description": c.description, "venue": c.venue, "area": area_out(c.area),
           "starts_at": c.starts_at, "ends_at": c.ends_at, "capacity": c.capacity, "registered": seats,
           "status": c.status, "organizer": c.organizer.name, "i_am_registered": mine, "can_manage": manage}
    if manage:
        people = db.scalars(select(CampaignRegistration).where(CampaignRegistration.campaign_id == c.id)).all()
        out["people"] = [{"name": p.user.name, "phone": p.user.phone,
                          "blood_group": p.user.donor.blood_group if p.user.donor else None} for p in people]
    return out


@router.get("/campaigns")
def campaigns(user: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    q = select(Campaign).where(Campaign.status == "approved", Campaign.ends_at > now())
    rows = list(db.scalars(q.order_by(Campaign.starts_at).limit(50)))
    if user and user.role in ("organizer", "admin"):
        own = db.scalars(select(Campaign).where(Campaign.organizer_id == user.id).order_by(Campaign.id.desc()).limit(50))
        rows += [c for c in own if c not in rows]
    return [campaign_out(db, c, user) for c in rows]


def visible_campaign(db: Session, campaign_id: int, user: User | None, lock: bool = False) -> Campaign:
    q = select(Campaign).where(Campaign.id == campaign_id)
    c = db.scalars(q.with_for_update(of=Campaign) if lock else q).first()
    if not c or (c.status != "approved" and not (user and (user.id == c.organizer_id or user.role == "admin"))):
        raise not_found()
    return c


@router.get("/campaigns/{campaign_id}")
def one_campaign(campaign_id: int, user: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    return campaign_out(db, visible_campaign(db, campaign_id, user), user)


@router.post("/campaigns", status_code=201)
def create_campaign(data: CampaignIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.role not in ("organizer", "admin"):
        raise forbidden()
    limit(f"campaign:{user.id}", 10, 86400)
    get_area(db, data.area_id)
    if not data.starts_at.tzinfo or not data.ends_at.tzinfo or not now() < data.starts_at < data.ends_at \
            or data.ends_at - data.starts_at > timedelta(days=14):
        raise fail(422, "Check the start and end times.", "শুরু ও শেষের সময় ঠিক আছে কি না দেখুন।")
    if not 1 <= data.capacity <= 5000:
        raise fail(422, "Choose between 1 and 5000 places.", "১ থেকে ৫০০০ জনের মধ্যে দিন।")
    c = Campaign(organizer_id=user.id, **data.model_dump())
    db.add(c)
    db.flush()
    notify_staff(db, ("Campaign to approve", c.title), ("ক্যাম্পেইন অনুমোদন করুন", c.title), "/admin?tab=campaigns")
    db.commit()
    enqueue("deliver")
    return campaign_out(db, c, user)


@router.post("/campaigns/{campaign_id}/register")
def join_campaign(campaign_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    c = visible_campaign(db, campaign_id, user, lock=True)
    if c.status != "approved" or c.ends_at <= now():
        raise fail(409, "Registration is closed.", "নিবন্ধন বন্ধ।")
    out = campaign_out(db, c, user)
    if not out["i_am_registered"]:
        if out["registered"] >= c.capacity:
            raise fail(409, "This camp is full.", "এই ক্যাম্পে আর জায়গা নেই।")
        db.add(CampaignRegistration(campaign_id=c.id, user_id=user.id))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
    return campaign_out(db, c, user)


@router.delete("/campaigns/{campaign_id}/register")
def leave_campaign(campaign_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    c = visible_campaign(db, campaign_id, user)
    row = db.scalars(select(CampaignRegistration).where(
        CampaignRegistration.campaign_id == c.id, CampaignRegistration.user_id == user.id)).first()
    if row:
        db.delete(row)
        db.commit()
    return campaign_out(db, c, user)


@router.post("/campaigns/{campaign_id}/cancel")
def cancel_campaign(campaign_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    c = visible_campaign(db, campaign_id, user)
    if user.id != c.organizer_id and user.role != "admin":
        raise forbidden()
    c.status = "cancelled"
    db.commit()
    return campaign_out(db, c, user)


# ---- reports, contact, assistant ----

class ReportIn(Body):
    target_type: Literal["request", "campaign"]
    target_id: int
    reason: text(1000, 5)


class ContactIn(Body):
    email: EmailStr
    message: text(1000, 5)


class ChatIn(Body):
    message: text(500)
    language: Literal["en", "bn"] = "en"


@router.post("/reports", status_code=201)
def report(data: ReportIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    limit(f"report:{user.id}", 10, 86400)
    model = BloodRequest if data.target_type == "request" else Campaign
    if not db.get(model, data.target_id):
        raise not_found()
    db.add(Report(reporter_id=user.id, **data.model_dump()))
    notify_staff(db, ("New report to check", f"Someone reported a {data.target_type}."),
                 ("নতুন অভিযোগ", "একজন ব্যবহারকারী একটি অভিযোগ করেছেন।"), "/admin?tab=reports")
    db.commit()
    enqueue("deliver")
    return {"ok": True}


@router.post("/contact", status_code=201)
def contact(data: ContactIn, request: Request, user: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    limit(f"contact:{client_ip(request)}", 5, 3600)
    db.add(Report(reporter_id=user.id if user else None, contact=data.email, target_type="contact", reason=data.message))
    db.commit()
    return {"ok": True}


@router.post("/assistant")
def assistant(data: ChatIn, request: Request, db: Session = Depends(get_db)):
    limit(f"chat:{client_ip(request)}", 30, 600)
    policy = get_rules(db, "policy")
    db.close()  # don't hold a database connection during a slow AI call
    return answer(data.message, data.language, policy)
