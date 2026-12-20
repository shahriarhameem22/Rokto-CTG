"""Background worker. Run on its own with `python -m app.worker`, or inside the
web service when RUN_WORKER_IN_WEB=true (handy on free hosting)."""
import logging
import threading
import time
from datetime import timedelta

from sqlalchemy import select

from .db import SessionLocal
from .matching import run_matching
from .models import (
    MATCHING_STATUSES, OPEN_STATUSES, BloodRequest, Campaign, Delivery, DonorProfile, SecureDocument,
    User, VerificationSubmission, now,
)
from .notify import deliver_queued, notify
from .queue import next_job
from .rules import get_rules, reminder_date, today

log = logging.getLogger("rokto.worker")
SWEEP_SECONDS = 30  # while requests are open
IDLE_SECONDS = 20 * 60  # otherwise let a free database sleep; new jobs still run at once


def expire_requests(db) -> None:
    rows = db.scalars(select(BloodRequest).where(
        BloodRequest.status.in_(OPEN_STATUSES), BloodRequest.expires_at <= now())
        .with_for_update(skip_locked=True)).all()
    for req in rows:
        req.status, req.closed_at, req.next_match_at = "expired", now(), None
        notify(db, req.requester, "request_update",
               ("Your blood request has expired", "The needed time has passed, so we stopped alerting donors. You can create a new request if blood is still needed."),
               ("আপনার রক্তের অনুরোধের মেয়াদ শেষ", "নির্ধারিত সময় পার হওয়ায় রক্তদাতাদের জানানো বন্ধ করা হয়েছে। এখনও প্রয়োজন হলে নতুন অনুরোধ করুন।"),
               f"/requests/{req.id}", req.id)
    db.commit()


def send_reminders(db) -> None:
    policy = get_rules(db, "policy")
    cutoff = today() - timedelta(days=policy["interval_days"])
    donors = db.scalars(select(DonorProfile).join(User, User.id == DonorProfile.user_id).where(
        DonorProfile.reminder_consent.is_(True), User.account_status == "active",
        DonorProfile.last_donation_date.is_not(None), DonorProfile.last_donation_date <= cutoff,
        DonorProfile.reminder_sent_for.is_distinct_from(DonorProfile.last_donation_date),
    ).limit(200).with_for_update(of=DonorProfile, skip_locked=True)).all()
    for donor in donors:
        if reminder_date(donor, policy) > today():
            continue
        donor.reminder_sent_for = donor.last_donation_date
        notify(db, donor.user, "reminder",
               ("You may be ready for donation screening", "Enough time may have passed since your last donation. Medical staff make the final decision when they screen you."),
               ("আপনি আবার রক্তদানের স্ক্রিনিংয়ের জন্য প্রস্তুত হতে পারেন", "শেষ রক্তদানের পর যথেষ্ট সময় পার হয়ে থাকতে পারে। স্ক্রিনিংয়ের পর চিকিৎসাকর্মীরাই চূড়ান্ত সিদ্ধান্ত নেবেন।"),
               "/dashboard")
    db.commit()


def delete_old_documents(db) -> None:
    days = get_rules(db, "privacy")["document_retention_days"]
    docs = db.scalars(select(SecureDocument).join(VerificationSubmission).where(
        VerificationSubmission.reviewed_at < now() - timedelta(days=days),
        SecureDocument.deleted_at.is_(None))).all()
    for doc in docs:
        doc.ciphertext, doc.deleted_at = None, now()
    db.commit()


def campaign_news(db, campaign_id: int) -> None:
    c = db.get(Campaign, campaign_id)
    if not c or c.status != "approved":
        return
    for user in db.scalars(select(User).where(User.campaign_news.is_(True), User.account_status == "active")).all():
        notify(db, user, "campaign",
               (f"Blood donation camp: {c.title}", f"{c.venue}, {c.area.name}. Open to see the time and register."),
               (f"রক্তদান ক্যাম্প: {c.title}", f"{c.venue}, {c.area.name_bn}। সময় দেখতে ও নিবন্ধন করতে খুলুন।"),
               f"/campaigns/{c.id}")
    db.commit()


def sweep(db) -> bool:
    """Catch up on everything that is due. Returns True while there is live work."""
    expire_requests(db)
    due = db.scalars(select(BloodRequest.id).where(
        BloodRequest.status.in_(MATCHING_STATUSES), BloodRequest.next_match_at <= now())).all()
    for request_id in due:
        run_matching(db, request_id)
    send_reminders(db)
    delete_old_documents(db)
    deliver_queued(db)
    live = db.scalar(select(BloodRequest.id).where(BloodRequest.status.in_(MATCHING_STATUSES)).limit(1))
    waiting = db.scalar(select(Delivery.id).where(Delivery.status == "queued").limit(1))
    return bool(live or waiting)


def handle(db, job: dict) -> None:
    if job["job"] == "match":
        run_matching(db, job["request_id"])
    elif job["job"] == "campaign":
        campaign_news(db, job["campaign_id"])
    deliver_queued(db)


def run(stop: threading.Event | None = None) -> None:
    next_sweep = 0.0
    while not (stop and stop.is_set()):
        job = next_job(timeout=3)
        try:
            with SessionLocal() as db:
                if job:
                    handle(db, job)
                    next_sweep = min(next_sweep, time.monotonic() + SWEEP_SECONDS)
                if time.monotonic() >= next_sweep:
                    next_sweep = time.monotonic() + SWEEP_SECONDS
                    if not sweep(db):
                        next_sweep = time.monotonic() + IDLE_SECONDS
        except Exception:
            log.exception("Background job failed: %s", job)
            time.sleep(2)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    log.info("Worker started")
    run()
