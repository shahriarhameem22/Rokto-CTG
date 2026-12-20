"""Smart emergency matching: the right donors, nearest first, each asked once."""
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import MATCHING_STATUSES, Area, BloodRequest, DonorMatch, DonorProfile, User, now
from .notify import notify
from .rules import distance_km, donor_groups_for, get_rules, may_be_asked


def accepted_count(db: Session, request_id: int) -> int:
    return db.scalar(select(func.count()).select_from(DonorMatch).where(
        DonorMatch.request_id == request_id, DonorMatch.response_status == "accepted"))


def find_candidates(db: Session, req: BloodRequest, radius: float, matching: dict, policy: dict):
    """Verified, available donors who agreed to emergency alerts and have not been asked yet."""
    asked = select(DonorMatch.donor_id).where(DonorMatch.request_id == req.id)
    alerts_today = (
        select(func.count()).select_from(DonorMatch)
        .where(DonorMatch.donor_id == DonorProfile.user_id, DonorMatch.created_at > now() - timedelta(days=1))
        .scalar_subquery()
    )
    rows = db.execute(
        select(DonorProfile, User, Area).join(User, User.id == DonorProfile.user_id)
        .join(Area, Area.id == DonorProfile.area_id)
        .where(
            DonorProfile.blood_group.in_(donor_groups_for(req.blood_group, policy)),
            DonorProfile.verification_status == "verified",
            DonorProfile.availability == "available",
            DonorProfile.emergency_consent.is_(True),
            User.account_status == "active",
            User.id != req.requester_id,
            User.id.not_in(asked),
            alerts_today < matching["daily_alert_cap"],
        )
    ).all()
    found = []
    for donor, user, area in rows:
        km = distance_km(req.area.lat, req.area.lng, area.lat, area.lng)
        if km <= radius and may_be_asked(donor, policy):
            found.append((donor.blood_group != req.blood_group, km, donor, user))
    found.sort(key=lambda x: (x[0], x[1], x[3].id))  # same group first, then nearest
    return found


def run_matching(db: Session, request_id: int) -> int:
    """Alert the next batch of donors. Widens the search when too few are found."""
    req = db.scalars(select(BloodRequest).where(BloodRequest.id == request_id)
                     .with_for_update(of=BloodRequest)).first()
    if not req or req.status not in MATCHING_STATUSES:
        if req:
            req.next_match_at = None
        db.commit()
        return 0
    if req.next_match_at is None or req.next_match_at > now():  # another worker just did this round
        db.commit()
        return 0
    if req.required_at <= now() or accepted_count(db, req.id) >= req.quantity:
        req.next_match_at = None
        db.commit()
        return 0

    matching, policy = get_rules(db, "matching"), get_rules(db, "policy")
    radius = req.radius_km or matching["start_km"]
    if req.radius_km is not None:  # an earlier wave did not bring enough donors
        radius = min(radius + matching["step_km"], matching["max_km"])
    found = find_candidates(db, req, radius, matching, policy)
    while not found and radius < matching["max_km"]:
        radius = min(radius + matching["step_km"], matching["max_km"])
        found = find_candidates(db, req, radius, matching, policy)

    batch = found[: matching["batch_size"]]
    for _, km, donor, user in batch:
        db.add(DonorMatch(request_id=req.id, donor_id=user.id, distance_km=round(km, 1),
                          match_reason=f"{donor.blood_group} donor, available, about {km:.0f} km away"))
        urgent = req.urgency == "urgent"
        notify(
            db, user, "emergency",
            (f"{req.blood_group} blood needed in {req.area.name}",
             f"{'Urgent: ' if urgent else ''}{req.quantity} {'bag' if req.quantity == 1 else 'bags'} needed at {req.hospital}. Can you help?"),
            (f"{req.area.name_bn}-এ {req.blood_group} রক্ত প্রয়োজন",
             f"{'জরুরি: ' if urgent else ''}{req.hospital}-এ {req.quantity} ব্যাগ রক্ত প্রয়োজন। আপনি কি সাহায্য করতে পারবেন?"),
            f"/requests/{req.id}", req.id,
        )
    req.radius_km = radius
    wait = matching["wait_minutes"] if batch or radius < matching["max_km"] else 30
    req.next_match_at = now() + timedelta(minutes=wait)
    db.commit()
    return len(batch)
