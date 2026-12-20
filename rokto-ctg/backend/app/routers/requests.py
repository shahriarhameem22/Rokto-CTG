from datetime import datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..common import Body, Group, Phone, area_out, get_area, short_name, text
from ..db import get_db
from ..errors import fail, forbidden, not_found
from ..matching import accepted_count
from ..models import MATCHING_STATUSES, OPEN_STATUSES, BloodRequest, Donation, DonorMatch, User, now
from ..notify import notify, notify_staff
from ..queue import enqueue
from ..rules import DHAKA, distance_km, donor_groups_for, get_rules, may_be_asked
from ..security import current_user, donor_user, optional_user
from .me import refresh_last_donation

router = APIRouter(prefix="/requests", tags=["blood requests"])
STAFF = ("verifier", "admin")


class RequestIn(Body):
    blood_group: Group
    quantity: int
    hospital: text(160, 3)
    area_id: int
    required_at: datetime
    urgency: Literal["normal", "urgent"] = "normal"
    contact_name: text(100, 2)
    contact_phone: Phone
    details: text(500, 0) = ""


class RespondIn(Body):
    response: Literal["accepted", "declined", "withdrawn"]


class OutcomeIn(Body):
    outcome: Literal["connected", "donated", "no_contact"]


class FeedbackIn(Body):
    feedback: Literal["connected", "no_contact"]


class CloseIn(Body):
    status: Literal["fulfilled", "cancelled"]


def public_out(r: BloodRequest) -> dict:
    """What anyone may see: no names, phone numbers, hospital or reason."""
    return {"id": r.id, "blood_group": r.blood_group, "quantity": r.quantity, "area": area_out(r.area),
            "required_at": r.required_at, "urgency": r.urgency, "status": r.status, "created_at": r.created_at}


def counts(db: Session, request_id: int) -> dict:
    rows = db.execute(select(DonorMatch.response_status, DonorMatch.outcome, func.count())
                      .where(DonorMatch.request_id == request_id)
                      .group_by(DonorMatch.response_status, DonorMatch.outcome)).all()
    return {
        "notified": sum(n for _, _, n in rows),
        "interested": sum(n for status, _, n in rows if status == "accepted"),
        "confirmed": sum(n for _, outcome, n in rows if outcome in ("connected", "donated")),
    }


def detail_out(db: Session, r: BloodRequest, user: User | None) -> dict:
    out = public_out(r)
    if not user:
        return {**out, "viewer": "public"}
    out["hospital"] = r.hospital
    is_open = r.status in OPEN_STATUSES
    match = db.scalars(select(DonorMatch).where(DonorMatch.request_id == r.id, DonorMatch.donor_id == user.id)).first()
    owner, staff = r.requester_id == user.id, user.role in STAFF
    if owner or staff:
        out.update(
            contact_name=r.contact_name, contact_phone=r.contact_phone, details=r.details,
            moderation_note=r.moderation_note, expires_at=r.expires_at, approved_at=r.approved_at,
            first_response_at=r.first_response_at, closed_at=r.closed_at, summary=counts(db, r.id),
        )
        accepted = db.scalars(select(DonorMatch).where(
            DonorMatch.request_id == r.id, DonorMatch.response_status == "accepted").order_by(DonorMatch.responded_at)).all()
        out["donors"] = [{
            "match_id": m.id, "name": m.donor.name if owner and is_open else short_name(m.donor.name),
            "phone": m.donor.phone if owner and is_open else None,
            "blood_group": m.donor.donor.blood_group if m.donor.donor else None,
            "distance_km": m.distance_km, "outcome": m.outcome} for m in accepted]
    if match:
        out["my_response"], out["my_feedback"] = match.response_status, match.donor_feedback
        if match.response_status == "accepted" and is_open:
            out.update(contact_name=r.contact_name, contact_phone=r.contact_phone, details=r.details)
    out["viewer"] = "owner" if owner else "staff" if staff else "donor" if user.donor else "member"
    return out


def load(db: Session, request_id: int, user: User | None, lock: bool = False) -> BloodRequest:
    q = select(BloodRequest).where(BloodRequest.id == request_id)
    r = db.scalars(q.with_for_update(of=BloodRequest) if lock else q).first()
    if not r:
        raise not_found()
    if r.status not in MATCHING_STATUSES:  # unreviewed and closed requests are private
        involved = user and (user.id == r.requester_id or user.role in STAFF or db.scalar(
            select(DonorMatch.id).where(DonorMatch.request_id == r.id, DonorMatch.donor_id == user.id)))
        if not involved:
            raise not_found()
    return r


def close_request(db: Session, r: BloodRequest, status: str, why: tuple[str, str] | None = None) -> None:
    r.status, r.closed_at, r.next_match_at = status, now(), None
    for m in db.scalars(select(DonorMatch).where(DonorMatch.request_id == r.id, DonorMatch.response_status == "accepted")):
        notify(db, m.donor, "request_update",
               ("Blood request closed", f"The {r.blood_group} request in {r.area.name} is closed. Thank you for offering to help."),
               ("রক্তের অনুরোধ বন্ধ হয়েছে", f"{r.area.name_bn}-এর {r.blood_group} রক্তের অনুরোধটি বন্ধ হয়েছে। সাহায্য করতে চাওয়ার জন্য ধন্যবাদ।"),
               f"/requests/{r.id}", r.id)
    if why:
        notify(db, r.requester, "request_update", ("Your blood request was closed", why[0]),
               ("আপনার রক্তের অনুরোধ বন্ধ করা হয়েছে", why[1]), f"/requests/{r.id}", r.id)


@router.get("")
def active_requests(blood_group: Group | None = None, area_id: int | None = None, db: Session = Depends(get_db)):
    q = select(BloodRequest).where(BloodRequest.status.in_(MATCHING_STATUSES), BloodRequest.expires_at > now())
    if blood_group:
        q = q.where(BloodRequest.blood_group == blood_group)
    if area_id:
        q = q.where(BloodRequest.area_id == area_id)
    q = q.order_by((BloodRequest.urgency == "urgent").desc(), BloodRequest.required_at).limit(60)
    return [public_out(r) for r in db.scalars(q)]


@router.get("/mine")
def my_requests(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(BloodRequest).where(BloodRequest.requester_id == user.id)
                      .order_by(BloodRequest.id.desc()).limit(50)).all()
    return [{**public_out(r), "hospital": r.hospital, "summary": counts(db, r.id)} for r in rows]


@router.post("", status_code=201)
def create_request(data: RequestIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not 1 <= data.quantity <= 10:
        raise fail(422, "Choose between 1 and 10 bags.", "১ থেকে ১০ ব্যাগের মধ্যে বেছে নিন।")
    when = data.required_at if data.required_at.tzinfo else data.required_at.replace(tzinfo=DHAKA)
    if not now() < when < now() + timedelta(days=30):
        raise fail(422, "Choose a needed time within the next 30 days.", "আগামী ৩০ দিনের মধ্যে সময় বেছে নিন।")
    get_area(db, data.area_id)
    db.scalars(select(User).where(User.id == user.id).with_for_update()).one()  # one at a time per person
    today_count = db.scalar(select(func.count()).select_from(BloodRequest).where(
        BloodRequest.requester_id == user.id, BloodRequest.created_at > now() - timedelta(days=1)))
    if today_count >= 5:
        raise fail(429, "You can create 5 requests a day. Contact us if you need more.",
                   "দিনে ৫টি অনুরোধ করা যায়। আরও প্রয়োজন হলে আমাদের সাথে যোগাযোগ করুন।")
    same = select(BloodRequest).where(BloodRequest.blood_group == data.blood_group, BloodRequest.status.in_(OPEN_STATUSES))
    if db.scalar(same.where(BloodRequest.requester_id == user.id,
                            func.lower(BloodRequest.hospital) == data.hospital.lower()).limit(1)):
        raise fail(409, "You already have an open request for this blood group at this hospital.",
                   "এই হাসপাতালে এই গ্রুপের রক্তের জন্য আপনার একটি অনুরোধ চালু আছে।")
    flags = []
    if db.scalar(same.where(BloodRequest.contact_phone == data.contact_phone, BloodRequest.requester_id != user.id).limit(1)):
        flags.append("same_phone_other_account")
    if user.created_at > now() - timedelta(minutes=15):
        flags.append("new_account")
    r = BloodRequest(requester_id=user.id, **{**data.model_dump(), "required_at": when},
                     expires_at=when + timedelta(hours=6), flags=flags)
    db.add(r)
    db.flush()
    urgent = data.urgency == "urgent"
    notify_staff(db, (f"{'Urgent' if urgent else 'New'} {r.blood_group} request to check", f"{r.quantity} {'bag' if r.quantity == 1 else 'bags'} at {r.hospital}."),
                 (f"{'জরুরি' if urgent else 'নতুন'} {r.blood_group} অনুরোধ যাচাই করুন", f"{r.hospital}-এ {r.quantity} ব্যাগ।"),
                 "/admin?tab=requests")
    db.commit()
    enqueue("deliver")
    return detail_out(db, r, user)


@router.get("/{request_id}")
def one_request(request_id: int, user: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    return detail_out(db, load(db, request_id, user), user)


@router.post("/{request_id}/respond")
def respond(request_id: int, data: RespondIn, user: User = Depends(donor_user), db: Session = Depends(get_db)):
    r = load(db, request_id, user, lock=True)
    if r.requester_id == user.id:
        raise fail(409, "This is your own request.", "এটি আপনার নিজের অনুরোধ।")
    if r.status not in MATCHING_STATUSES or r.expires_at <= now():
        raise fail(409, "This request is closed.", "এই অনুরোধটি বন্ধ হয়ে গেছে।")
    match = db.scalars(select(DonorMatch).where(DonorMatch.request_id == r.id, DonorMatch.donor_id == user.id)).first()
    if data.response == "accepted" and not (match and match.response_status == "accepted"):
        policy, donor = get_rules(db, "policy"), user.donor
        if donor.verification_status != "verified":
            raise fail(403, "Verify your donor profile before responding.", "সাড়া দেওয়ার আগে প্রোফাইল যাচাই করুন।")
        if donor.blood_group not in donor_groups_for(r.blood_group, policy):
            raise fail(409, f"This request needs {r.blood_group} donors.", f"এই অনুরোধে {r.blood_group} রক্তদাতা প্রয়োজন।")
        if not may_be_asked(donor, policy):
            raise fail(409, "Your next reminder date hasn't arrived yet, so please rest for now.",
                       "আপনার পরবর্তী রক্তদানের সময় এখনও হয়নি, আপাতত বিশ্রাম নিন।")
        if accepted_count(db, r.id) >= r.quantity * 2:
            raise fail(409, "Enough donors have already offered. Thank you!", "যথেষ্ট রক্তদাতা সাড়া দিয়েছেন। ধন্যবাদ!")
        if not match:
            km = distance_km(r.area.lat, r.area.lng, donor.area.lat, donor.area.lng)
            match = DonorMatch(request_id=r.id, donor_id=user.id, distance_km=round(km, 1), match_reason="Volunteered from the request page")
            db.add(match)
        r.status = "responses_received"
        r.first_response_at = r.first_response_at or now()
        notify(db, r.requester, "request_update",
               ("A donor wants to help", f"{short_name(user.name)} ({donor.blood_group}) offered to donate. Open your request to contact them."),
               ("একজন রক্তদাতা সাহায্য করতে চান", f"{short_name(user.name)} ({donor.blood_group}) রক্ত দিতে চেয়েছেন। যোগাযোগ করতে অনুরোধটি খুলুন।"),
               f"/requests/{r.id}", r.id)
    elif data.response == "withdrawn":
        if not match or match.response_status != "accepted":
            raise fail(409, "You haven't offered to help with this request.", "আপনি এই অনুরোধে সাড়া দেননি।")
        if r.next_match_at is None:
            r.next_match_at = now()  # look for someone else
        notify(db, r.requester, "request_update",
               ("A donor can no longer come", "We are looking for other donors."),
               ("একজন রক্তদাতা আসতে পারছেন না", "আমরা অন্য রক্তদাতা খুঁজছি।"), f"/requests/{r.id}", r.id)
    if not match:
        match = DonorMatch(request_id=r.id, donor_id=user.id, distance_km=0, match_reason="Responded from the request page")
        db.add(match)
    match.response_status, match.responded_at = data.response, now()
    db.commit()
    enqueue("match", request_id=r.id)
    return detail_out(db, r, user)


@router.post("/{request_id}/feedback")
def donor_feedback(request_id: int, data: FeedbackIn, user: User = Depends(donor_user), db: Session = Depends(get_db)):
    match = db.scalars(select(DonorMatch).where(DonorMatch.request_id == request_id, DonorMatch.donor_id == user.id,
                                                DonorMatch.response_status == "accepted")).first()
    if not match:
        raise not_found()
    match.donor_feedback = data.feedback
    db.commit()
    return detail_out(db, match.request, user)


@router.post("/{request_id}/donors/{match_id}/outcome")
def set_outcome(request_id: int, match_id: int, data: OutcomeIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    r = load(db, request_id, user, lock=True)
    if r.requester_id != user.id:
        raise forbidden()
    m = db.get(DonorMatch, match_id)
    if not m or m.request_id != r.id or m.response_status != "accepted":
        raise not_found()
    if r.status in ("cancelled", "pending", "verifying"):
        raise fail(409, "This request is closed.", "এই অনুরোধটি বন্ধ হয়ে গেছে।")
    if m.outcome == "donated":
        raise fail(409, "This donation is already recorded.", "এই রক্তদান আগেই রেকর্ড করা হয়েছে।")
    m.outcome = data.outcome
    if data.outcome == "donated" and m.donor.donor:
        day = now().astimezone(DHAKA).date()
        existing = db.scalars(select(Donation).where(Donation.donor_id == m.donor_id, Donation.donation_date == day)).first()
        if existing:
            existing.status, existing.request_id = "confirmed", r.id
        else:
            db.add(Donation(donor_id=m.donor_id, request_id=r.id, donation_date=day, place=r.hospital, status="confirmed"))
        refresh_last_donation(db, m.donor_id)
        notify(db, m.donor, "account",
               ("Thank you for donating", "The requester confirmed your donation. It is now in your history."),
               ("রক্তদানের জন্য ধন্যবাদ", "অনুরোধকারী আপনার রক্তদান নিশ্চিত করেছেন। এটি আপনার ইতিহাসে যোগ হয়েছে।"), "/dashboard")
    db.commit()
    enqueue("deliver")
    return detail_out(db, r, user)


@router.post("/{request_id}/close")
def close(request_id: int, data: CloseIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    r = load(db, request_id, user, lock=True)
    if r.requester_id != user.id:
        raise forbidden()
    if r.status not in OPEN_STATUSES:
        raise fail(409, "This request is already closed.", "এই অনুরোধটি আগেই বন্ধ হয়েছে।")
    if data.status == "fulfilled" and r.status not in MATCHING_STATUSES:
        raise fail(409, "Cancel the request instead; it hasn't been approved yet.", "অনুরোধটি এখনও অনুমোদিত হয়নি, তাই এটি বাতিল করুন।")
    close_request(db, r, data.status)
    db.commit()
    enqueue("deliver")
    return detail_out(db, r, user)
