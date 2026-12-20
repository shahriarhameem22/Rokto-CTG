"""Sends a real encrypted push to a small local server."""
import base64
import os
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from sqlalchemy import select

from app import notify
from app.models import Delivery, PushSubscription, User


def b64(data):
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


def test_push_is_sent_and_dead_subscriptions_are_removed(join, db, monkeypatch):
    got, reply = [], [201]

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            got.append((dict(self.headers), self.rfile.read(int(self.headers["content-length"]))))
            self.send_response(reply[0])
            self.end_headers()

        def log_message(self, *a):
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    vapid = ec.generate_private_key(ec.SECP256R1())
    s = notify.get_settings()
    monkeypatch.setattr(s, "vapid_private_key", b64(vapid.private_numbers().private_value.to_bytes(32, "big")))
    monkeypatch.setattr(s, "vapid_subject", "mailto:test@example.com")
    browser = ec.generate_private_key(ec.SECP256R1()).public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)
    user = db.get(User, join().info["id"])
    db.add(PushSubscription(user_id=user.id, endpoint=f"http://127.0.0.1:{server.server_port}/x", p256dh=b64(browser), auth=b64(os.urandom(16))))
    for code in (201, 410):
        reply[0] = code
        notify.notify(db, user, "account", ("Secret title", "Body"), ("হাই", "লেখা"))
        db.commit()
        notify.deliver_queued(db)
    server.shutdown()
    assert [d.status for d in db.scalars(select(Delivery).order_by(Delivery.id))] == ["sent", "skipped"]
    assert b"Secret title" not in got[0][1] and "authorization" in {k.lower() for k in got[0][0]}
    assert db.scalars(select(PushSubscription)).all() == []
