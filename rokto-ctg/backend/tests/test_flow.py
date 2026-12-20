"""The important test cases listed in section 11 of the project proposal, and more."""
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import func, select

from app import worker
from app.matching import run_matching
from app.models import AuditLog, BloodRequest, DonorMatch, DonorProfile, Notification, SecureDocument, User, VerificationSubmission
from app.rules import today

PNG = b"\x89PNG\r\n\x1a\n" + b"private-nid-image" * 20


def soon(hours=5):
    return (datetime.now(timezone.utc) + timedelta(hours=hours)).isoformat()


def ask(person, area, group="B+", at="Panchlaish", code=201, **extra):
    body = {"blood_group": group, "quantity": 1, "hospital": "Test Hospital", "area_id": area(at), "required_at": soon(),
            "urgency": "urgent", "contact_name": "Karim", "contact_phone": "01811111111", "details": "Surgery", **extra}
    return person.ok("POST", "/requests", code, json=body)


def approve(admin, db, rid):
    admin.ok("POST", f"/admin/requests/{rid}", json={"action": "approve"})
    return run_matching(db, rid)


def again(db, rid):
    db.get(BloodRequest, rid, populate_existing=True).next_match_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    db.commit()
    return run_matching(db, rid)


def send_docs(person, code=201, **data):
    return person.ok("POST", "/me/verification", code, data={"consent": "true", **data},
                     files={"identity": ("a.png", PNG), "blood_group": ("b.png", PNG)})


def test_whole_journey(admin, join, area, db, anon):
    requester, donor = join("Karim Uddin"), join("Rahim Ahmed", "B+")
    send_docs(donor)
    sub = admin.ok("GET", "/admin/verifications")[0]
    admin.ok("POST", f"/admin/verifications/{sub['id']}", json={"decision": "verified"})
    rid = ask(requester, area)["id"]
    anon.ok("GET", f"/requests/{rid}", 404)  # private until reviewed
    assert anon.ok("GET", "/requests") == []
    assert approve(admin, db, rid) == 1
    public = anon.ok("GET", f"/requests/{rid}")
    assert "hospital" not in public and "contact_phone" not in public
    before = donor.ok("GET", f"/requests/{rid}")
    assert "contact_phone" not in before and before["my_response"] == "notified"
    assert donor.ok("GET", "/me/notifications")[0]["type"] == "emergency"
    after = donor.ok("POST", f"/requests/{rid}/respond", json={"response": "accepted"})
    assert after["contact_phone"] == "01811111111" and after["status"] == "responses_received"
    mine = requester.ok("GET", f"/requests/{rid}")
    assert mine["summary"] == {"notified": 1, "interested": 1, "confirmed": 0}
    assert mine["donors"][0]["phone"] == donor.info["phone"]
    assert admin.ok("GET", f"/requests/{rid}")["donors"][0]["phone"] is None
    path = f"/requests/{rid}/donors/{mine['donors'][0]['match_id']}/outcome"
    requester.ok("POST", path, json={"outcome": "donated"})
    requester.ok("POST", path, 409, json={"outcome": "donated"})
    profile = donor.ok("GET", "/me/donor")
    assert profile["badges"] == ["first_donation"] and profile["last_donation_date"] == str(today())
    assert profile["may_be_ready"] is False
    closed = requester.ok("POST", f"/requests/{rid}/close", json={"status": "fulfilled"})
    assert closed["donors"][0]["phone"] is None
    assert "contact_phone" not in donor.ok("GET", f"/requests/{rid}")
    assert anon.ok("GET", "/stats") == {"verified_donors": 1, "active_requests": 0, "successful_connections": 1}
    data = admin.ok("GET", "/admin/analytics")
    assert data["fulfilment_rate"] == 100 and data["response_rate"] == 100
    assert data["requests_by_day"][-1]["count"] == 1


def test_unverified_pending_and_rejected_never_look_verified(admin, join, area, anon, db):
    donor = join(group="B+", listed_publicly=True)
    search = f"/donors?blood_group=B%2B&area_id={area('Chawkbazar')}"
    assert anon.ok("GET", search)["total"] == 0
    send_docs(donor)
    assert donor.ok("GET", "/me/donor")["verification_status"] == "pending"
    assert anon.ok("GET", search)["total"] == 0
    send_docs(donor, 409)
    sid = admin.ok("GET", "/admin/verifications")[0]["id"]
    admin.ok("POST", f"/admin/verifications/{sid}", 422, json={"decision": "rejected"})
    admin.ok("POST", f"/admin/verifications/{sid}", json={"decision": "rejected", "note": "The photo is blurry"})
    assert donor.ok("GET", "/me/donor")["review_note"] == "The photo is blurry"
    assert anon.ok("GET", search)["total"] == 0
    rid = ask(join("Karim Uddin"), area)["id"]
    assert approve(admin, db, rid) == 0
    donor.ok("POST", f"/requests/{rid}/respond", 403, json={"response": "accepted"})
    send_docs(donor)  # can resubmit
    sid = admin.ok("GET", "/admin/verifications")[0]["id"]
    admin.ok("POST", f"/admin/verifications/{sid}", json={"decision": "verified"})
    found = anon.ok("GET", search)
    assert found["total"] == 1 and found["donors"][0]["name"] == "Rahim A."
    assert not {"phone", "email", "id"} & set(found["donors"][0])


def test_changing_group_or_name_removes_verification(join, db):
    donor = join(group="B+", verified=True)
    assert donor.ok("PATCH", "/me/donor", json={"blood_group": "O+"})["verification_status"] == "unverified"
    donor = join(group="B+", verified=True)
    donor.ok("PATCH", "/me", json={"name": "Someone Else"})
    assert donor.ok("GET", "/me/donor")["verification_status"] == "unverified"


def test_who_gets_alerts(admin, join, area, db):
    good = join("Good Donor", "B+", verified=True)
    for state in ("unavailable", "dnd"):
        join("Paused", "B+", verified=True).ok("PATCH", "/me/donor", json={"availability": state})
    join("No consent", "B+", verified=True, emergency_consent=False)
    join("Wrong group", "A+", verified=True)
    join("Recent", "B+", verified=True, last_donation_date=str(date.today() - timedelta(days=20)))
    join("Too old", "B+", verified=True, date_of_birth="1940-01-01")
    own = join("Requester", "B+", verified=True)
    suspended = join("Suspended", "B+", verified=True)
    admin.ok("PATCH", f"/admin/users/{suspended.info['id']}", json={"account_status": "suspended"})
    suspended.ok("GET", "/me/donor", 401)
    rid = ask(own, area)["id"]
    assert approve(admin, db, rid) == 1
    assert db.scalars(select(DonorMatch.donor_id)).all() == [good.info["id"]]


def test_no_duplicate_alerts_and_search_widens(admin, join, area, db):
    near, far = join("Near", "B+", verified=True), join("Far", "B+", "Agrabad", verified=True)
    join("Out of range", "B+", "Sitakunda", verified=True)
    rid = ask(join(), area)["id"]
    assert approve(admin, db, rid) == 1
    assert run_matching(db, rid) == 0  # same round can't run twice
    assert again(db, rid) == 1  # wider circle, only the new donor
    assert again(db, rid) == 0
    for person in (near, far):
        n = db.scalar(select(func.count()).select_from(Notification).where(Notification.user_id == person.info["id"]))
        assert n == 1


def test_closed_and_expired_requests_stop_alerts(admin, join, area, db):
    requester = join()
    rid = ask(requester, area)["id"]
    approve(admin, db, rid)
    requester.ok("POST", f"/requests/{rid}/close", json={"status": "cancelled"})
    assert worker.sweep(db) is False  # nothing live, so the worker may rest
    late = join("Late", "B+", verified=True)
    assert again(db, rid) == 0
    late.ok("POST", f"/requests/{rid}/respond", 404, json={"response": "accepted"})
    rid = ask(requester, area)["id"]
    admin.ok("POST", f"/admin/requests/{rid}", json={"action": "approve"})
    r = db.get(BloodRequest, rid)
    r.required_at = r.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
    db.commit()
    worker.sweep(db)
    db.refresh(r)
    assert r.status == "expired"
    assert db.scalar(select(func.count()).select_from(DonorMatch)) == 0


def test_enough_donors_stops_alerts_and_withdrawal_restarts(admin, join, area, db):
    a = join("Asha", "B+", verified=True)
    rid = ask(join(), area)["id"]
    approve(admin, db, rid)
    a.ok("POST", f"/requests/{rid}/respond", json={"response": "accepted"})
    join("Bina", "B+", verified=True)
    assert again(db, rid) == 0
    a.ok("POST", f"/requests/{rid}/respond", json={"response": "withdrawn"})
    assert run_matching(db, rid) == 1


def test_compatible_groups_only_when_allowed(admin, join, area, db):
    join("O neg", "O-", verified=True)
    rid = ask(join(), area)["id"]
    assert approve(admin, db, rid) == 0
    admin.ok("PUT", "/admin/settings/policy", json={"interval_days": 120, "min_age": 18, "max_age": 60, "allow_compatible": True, "approved_by": "Dr Test"})
    assert again(db, rid) == 1


def test_incomplete_or_bad_requests_are_refused(join, area, anon):
    person = join()
    person.ok("POST", "/requests", 422, json={"blood_group": "B+"})
    ask(person, area, code=422, quantity=0)
    ask(person, area, code=422, quantity=50)
    ask(person, area, code=422, required_at=soon(-2))
    ask(person, area, code=422, contact_phone="12345")
    ask(anon, area, code=401)
    for n in range(5):
        ask(person, area, hospital=f"Hospital {n}")
    ask(person, area, code=429, hospital="One too many")


def test_duplicate_request_and_flags(join, area, admin):
    a, b = join(), join()
    ask(a, area)
    ask(a, area, code=409)
    ask(b, area)
    flags = [r["flags"] for r in admin.ok("GET", "/admin/requests")]
    assert any("same_phone_other_account" in f for f in flags)


def test_documents_are_private_encrypted_logged_and_deleted(admin, join, anon, db):
    donor, other = join(group="B+"), join()
    send_docs(donor)
    doc = db.scalars(select(SecureDocument)).first()
    assert b"private-nid-image" not in doc.ciphertext
    for person, code in ((anon, 401), (other, 403), (donor, 403)):
        person.ok("GET", f"/admin/documents/{doc.id}", code)
        person.ok("GET", "/admin/verifications", code)
    r = admin.ok("GET", f"/admin/documents/{doc.id}")
    assert r.content == PNG and r.headers["cache-control"] == "no-store"
    assert db.scalar(select(func.count()).select_from(AuditLog).where(AuditLog.action == "document_viewed")) == 1
    sid = db.scalar(select(VerificationSubmission.id))
    admin.ok("POST", f"/admin/verifications/{sid}", json={"decision": "verified"})
    s = db.get(VerificationSubmission, sid, populate_existing=True)
    s.reviewed_at = datetime.now(timezone.utc) - timedelta(days=31)
    db.commit()
    worker.delete_old_documents(db)
    assert db.scalar(select(func.count()).select_from(SecureDocument).where(SecureDocument.ciphertext.is_not(None))) == 0
    admin.ok("GET", f"/admin/documents/{doc.id}", 404)


def test_bad_uploads(join):
    donor = join(group="B+")
    files = {"identity": ("a.png", b"<html>"), "blood_group": ("b.png", PNG)}
    donor.ok("POST", "/me/verification", 422, data={"consent": "true"}, files=files)
    donor.ok("POST", "/me/verification", 422, data={"consent": "false"}, files={**files, "identity": ("a.png", PNG)})
    big = {"identity": ("a.png", PNG + b"0" * 5_300_000), "blood_group": ("b.png", PNG)}
    donor.ok("POST", "/me/verification", 413, data={"consent": "true"}, files=big)


def test_roles(join, admin, db, anon):
    verifier, member = join(), join()
    for path in ("/admin/users", "/admin/audit", "/admin/analytics", "/admin/reports"):
        member.ok("GET", path, 403)
        anon.ok("GET", path, 401)
    admin.ok("PATCH", f"/admin/users/{verifier.info['id']}", json={"role": "verifier"})
    verifier.ok("GET", "/admin/verifications")
    verifier.ok("GET", "/admin/users", 403)
    verifier.ok("PATCH", f"/admin/users/{member.info['id']}", 403, json={"role": "admin"})
    admin.ok("PATCH", f"/admin/users/{admin.ok('GET', '/auth/me')['user']['id']}", 409, json={"role": "user"})
    assert any(a["action"] == "role_changed" for a in admin.ok("GET", "/admin/audit"))


def test_reminders_once(join, db):
    donor = join(group="B+", last_donation_date=str(date.today() - timedelta(days=125)))
    worker.send_reminders(db)
    worker.send_reminders(db)
    notes = [n for n in donor.ok("GET", "/me/notifications") if n["type"] == "reminder"]
    assert len(notes) == 1 and "Medical staff" in notes[0]["body"]


def test_login_and_passwords(join, anon, db):
    person = join()
    email = person.info["email"]
    anon.ok("POST", "/auth/login", 401, json={"email": email, "password": "wrong"})
    r = anon.ok("POST", "/auth/register", 409, json={"name": "Copy Cat", "email": email.upper(), "phone": "01899999999", "password": "secret-pass-1", "accept_terms": True})
    assert "secret" not in str(r)
    anon.ok("POST", "/auth/login", json={"email": email, "password": "secret-pass-1"})
    person.ok("POST", "/auth/password", 204, json={"current": "secret-pass-1", "new": "another-pass-2"})
    anon.ok("GET", "/me/notifications", 401)  # other devices are logged out
    person.ok("GET", "/me/notifications")
    for _ in range(12):
        r = anon.post("/api/auth/login", json={"email": email, "password": "wrong"})
    assert r.status_code == 429


def test_underage_and_cross_site(join, area, anon):
    body = {"name": "Too Young", "email": "y@example.com", "phone": "01855555555", "password": "secret-pass-1", "accept_terms": True,
            "donor": {"blood_group": "B+", "area_id": area("Agrabad"), "date_of_birth": str(date.today() - timedelta(days=365 * 16))}}
    anon.ok("POST", "/auth/register", 422, json=body)
    assert anon.post("/api/auth/logout", headers={"x-rokto": "0"}).status_code == 403


def test_delete_account(join, area, db, admin):
    donor = join(group="B+", verified=True)
    rid = ask(donor, area)["id"]
    donor.ok("POST", "/me/delete", 400, json={"password": "nope"})
    donor.ok("POST", "/me/delete", 204, json={"password": "secret-pass-1"})
    user = db.get(User, donor.info["id"])
    assert user.phone is None and "deleted" in user.email and db.get(DonorProfile, user.id) is None
    r = db.get(BloodRequest, rid)
    assert r.status == "cancelled" and r.contact_phone == ""
    admin.ok("GET", "/admin/requests?view=closed")
    admin.ok("GET", "/admin/analytics")


def test_deleted_donor_still_renders_on_request(join, area, db, admin):
    donor, requester = join(group="B+", verified=True), join()
    rid = ask(requester, area)["id"]
    approve(admin, db, rid)
    donor.ok("POST", f"/requests/{rid}/respond", json={"response": "accepted"})
    donor.ok("POST", "/me/delete", 204, json={"password": "secret-pass-1"})
    assert requester.ok("GET", f"/requests/{rid}")["donors"] == []


def test_campaigns(join, admin, area, anon, db):
    organizer, person = join(), join()
    body = {"title": "Campus blood camp", "description": "A friendly donation day", "venue": "Main hall", "area_id": area("GEC Circle"),
            "starts_at": soon(48), "ends_at": soon(54), "capacity": 1}
    organizer.ok("POST", "/campaigns", 403, json=body)
    admin.ok("PATCH", f"/admin/users/{organizer.info['id']}", json={"role": "organizer"})
    cid = organizer.ok("POST", "/campaigns", 201, json=body)["id"]
    anon.ok("GET", f"/campaigns/{cid}", 404)
    person.ok("PATCH", "/me", json={"campaign_news": True})
    admin.ok("POST", f"/admin/campaigns/{cid}", json={"status": "approved"})
    worker.campaign_news(db, cid)
    assert person.ok("GET", "/me/notifications")[0]["type"] == "campaign"
    assert person.ok("POST", f"/campaigns/{cid}/register")["registered"] == 1
    assert "people" not in person.ok("GET", f"/campaigns/{cid}")
    assert organizer.ok("GET", f"/campaigns/{cid}")["people"][0]["phone"]
    join().ok("POST", f"/campaigns/{cid}/register", 409)
    person.ok("DELETE", f"/campaigns/{cid}/register")


def test_directory_reports_contact_assistant(anon, admin, join, area):
    assert anon.ok("GET", "/hospitals") == []  # nothing unverified is public
    h = admin.ok("GET", "/admin/hospitals")[0]
    data = {"name": h["name"], "area_id": h["area"]["id"], "verified": True}
    admin.ok("PUT", f"/admin/hospitals/{h['id']}", 422, json=data)
    admin.ok("PUT", f"/admin/hospitals/{h['id']}", json={**data, "phone": "031-000000", "address": "Test road"})
    assert len(anon.ok("GET", "/hospitals")) == 1
    anon.ok("POST", "/contact", 201, json={"email": "a@example.com", "message": "Hello there"})
    person = join()
    rid = ask(person, area)["id"]
    person.ok("POST", "/reports", 201, json={"target_type": "request", "target_id": rid, "reason": "Looks fake"})
    for r in admin.ok("GET", "/admin/reports"):
        admin.ok("POST", f"/admin/reports/{r['id']}", json={"status": "resolved", "action_taken": "Checked"})
    say = lambda m, l="en": anon.ok("POST", "/assistant", json={"message": m, "language": l})  # noqa: E731
    assert "Rest for 10" in say("What should I do after donating?")["reply"]
    assert "can't confirm" in say("Can I donate with diabetes?")["reply"]
    assert "১০ থেকে ১৫" in say("রক্ত দেওয়ার পরে কী করব?", "bn")["reply"]
    assert "approved answer" in say("Who won the football?")["reply"]
    assert "doctor" in say("hi")["notice"]


def test_push_endpoint_must_be_a_real_push_service(join):
    p = join()
    keys = {"p256dh": "x", "auth": "y"}
    p.ok("POST", "/me/push", 422, json={"endpoint": "https://169.254.169.254/x", **keys})
    p.ok("POST", "/me/push", 422, json={"endpoint": "https://evilgoogleapis.com/x", **keys})
    p.ok("POST", "/me/push", 204, json={"endpoint": "https://fcm.googleapis.com/fcm/send/abc", **keys})


def test_failed_email_is_retried_then_given_up(join, db, monkeypatch):
    from app import notify
    from app.models import Delivery
    monkeypatch.setattr(notify.get_settings(), "brevo_api_key", "key")
    person, sent = join(), []
    user = db.get(User, person.info["id"])
    notify.notify(db, user, "account", ("Hi", "Body"), ("হাই", "লেখা"))
    db.commit()
    monkeypatch.setattr(notify, "send_email", lambda *a: 1 / 0)
    for _ in range(4):
        notify.deliver_queued(db)
    d = db.scalars(select(Delivery)).one()
    assert d.status == "failed" and d.attempts == 3
    user.language = "bn"
    notify.notify(db, user, "account", ("Hi", "Body"), ("হাই", "লেখা"))
    db.commit()
    monkeypatch.setattr(notify, "send_email", lambda *a: sent.append(a))
    notify.deliver_queued(db)
    assert len(sent) == 1 and sent[0][2] == "হাই"
