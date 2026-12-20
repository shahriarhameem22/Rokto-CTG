"""Create notifications, and deliver them by email and browser push."""
import html
import json
import logging
from datetime import timedelta

import httpx
from pywebpush import WebPushException, webpush
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import get_settings
from .models import Delivery, Notification, PushSubscription, User, now

log = logging.getLogger("rokto.notify")
MAX_ATTEMPTS = 3


def notify(db: Session, user: User, type: str, en: tuple[str, str], bn: tuple[str, str],
           link: str = "/notifications", request_id: int | None = None) -> None:
    """Save an in-app notification and queue the channels this user agreed to."""
    if user.account_status != "active":
        return
    s = get_settings()
    note = Notification(user_id=user.id, request_id=request_id, type=type, title=en[0], body=en[1],
                        title_bn=bn[0], body_bn=bn[1], link=link)
    db.add(note)
    db.flush()
    if user.email_alerts and s.brevo_api_key:
        db.add(Delivery(notification_id=note.id, channel="email"))
    if user.push_alerts and s.vapid_private_key:
        db.add(Delivery(notification_id=note.id, channel="push"))


def notify_staff(db: Session, en: tuple[str, str], bn: tuple[str, str], link: str) -> None:
    for user in db.scalars(select(User).where(User.role.in_(("admin", "verifier")))):
        notify(db, user, "staff", en, bn, link)


def send_email(to: str, name: str, subject: str, body: str, link: str, button: str) -> None:
    s = get_settings()
    url = s.frontend_url.rstrip("/") + link
    page = f"""<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#171B25">
<p style="font-size:22px;font-weight:bold">Rokto <span style="color:#DC2626">CTG</span></p>
<h1 style="font-size:22px">{html.escape(subject)}</h1>
<p style="font-size:16px;line-height:1.6">{html.escape(body)}</p>
<p><a href="{html.escape(url)}" style="background:#DC2626;color:#fff;padding:13px 24px;border-radius:99px;text-decoration:none;font-weight:bold;display:inline-block">{button}</a></p></div>"""
    res = httpx.post(
        "https://api.brevo.com/v3/smtp/email", headers={"api-key": s.brevo_api_key}, timeout=15,
        json={"sender": {"name": "Rokto CTG", "email": s.email_from}, "to": [{"email": to, "name": name}],
              "subject": subject, "htmlContent": page, "textContent": f"{body}\n\n{url}"},
    )
    res.raise_for_status()


def _push(db: Session, user: User, title: str, body: str, note: Notification) -> bool:
    s = get_settings()
    sent = False
    last_error: Exception | None = None
    for sub in db.scalars(select(PushSubscription).where(PushSubscription.user_id == user.id)).all():
        try:
            webpush(
                {"endpoint": sub.endpoint, "keys": {"p256dh": sub.p256dh, "auth": sub.auth}},
                json.dumps({"title": title, "body": body, "link": note.link, "tag": f"n{note.id}"}),
                vapid_private_key=s.vapid_private_key,
                vapid_claims={"sub": s.vapid_subject or s.frontend_url}, ttl=3600, timeout=10,
            )
            sent = True
        except WebPushException as e:
            if e.response is not None and e.response.status_code in (404, 410):
                db.delete(sub)  # the browser unsubscribed
            else:
                last_error = e
    if not sent and last_error:
        raise last_error
    return sent


def deliver_queued(db: Session, limit: int = 50) -> int:
    """Send waiting emails and pushes. Row locks stop two workers sending the same one."""
    done = 0
    for _ in range(limit):
        d = db.scalars(select(Delivery).where(Delivery.status == "queued").order_by(Delivery.id)
                       .limit(1).with_for_update(skip_locked=True)).first()
        if not d:
            db.commit()
            break
        note = d.notification
        user = db.get(User, note.user_id)
        wants = user.email_alerts if d.channel == "email" else user.push_alerts
        stale = note.type == "emergency" and d.created_at < now() - timedelta(hours=6)
        bn = user.language == "bn"
        title, body = (note.title_bn, note.body_bn) if bn else (note.title, note.body)
        try:
            if user.account_status != "active" or not wants or stale:
                d.status = "skipped"
            elif d.channel == "email":
                send_email(user.email, user.name, title, body, note.link, "রক্ত CTG খুলুন" if bn else "Open Rokto CTG")
                d.status = "sent"
            else:
                d.status = "sent" if _push(db, user, title, body, note) else "skipped"
        except Exception as e:  # a provider problem must not stop the queue
            d.attempts += 1
            d.error = f"{type(e).__name__}: {e}"[:300]
            d.status = "failed" if d.attempts >= MAX_ATTEMPTS else "queued"
            log.warning("Delivery %s failed (attempt %s): %s", d.id, d.attempts, type(e).__name__)
        if d.status == "sent":
            d.sent_at = now()
        failed_once = d.status == "queued"
        db.commit()
        done += 1
        if failed_once:
            break  # try again on the next sweep
    return done
