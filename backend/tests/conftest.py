import os

os.environ.update(
    DATABASE_URL=os.environ.get("TEST_DATABASE_URL", "postgresql://postgres@localhost:5432/rokto_test"),
    REDIS_URL="", RUN_WORKER_IN_WEB="false", ADMIN_EMAIL="admin@example.com", ADMIN_PASSWORD="admin-pass-123",
    BREVO_API_KEY="", VAPID_PRIVATE_KEY="", ANTHROPIC_API_KEY="",
)
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import select  # noqa: E402

from app import queue  # noqa: E402
from app.db import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Area, DonorProfile  # noqa: E402
from app.seed import seed  # noqa: E402


@pytest.fixture(autouse=True)
def fresh():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    queue._hits.clear()
    seed()


@pytest.fixture
def db():
    with SessionLocal() as session:
        yield session


class Person(TestClient):
    def ok(self, method, path, code=200, **kw):
        r = self.request(method, "/api" + path, **kw)
        assert r.status_code == code, f"{method} {path}: {r.status_code} {r.text}"
        return r.json() if r.content and "json" in r.headers.get("content-type", "") else r


def client():
    return Person(app, headers={"x-rokto": "1"})


@pytest.fixture
def anon():
    return client()


@pytest.fixture
def area(db):
    return lambda name: db.scalar(select(Area.id).where(Area.name == name))


@pytest.fixture
def admin():
    c = client()
    c.ok("POST", "/auth/login", json={"email": "admin@example.com", "password": "admin-pass-123"})
    return c


_n = iter(range(10000))


@pytest.fixture
def join(area):
    """Register someone. Pass a blood group to make them a donor."""
    def make(name="Rahim Ahmed", group=None, at="Chawkbazar", verified=False, **donor):
        n = next(_n)
        c = client()
        body = {"name": name, "email": f"p{n}@example.com", "phone": f"017{n:08d}", "password": "secret-pass-1", "accept_terms": True}
        if group:
            body["donor"] = {"blood_group": group, "area_id": area(at), "date_of_birth": "1998-05-01", "emergency_consent": True, **donor}
        c.info = c.ok("POST", "/auth/register", 201, json=body)
        if verified:
            with SessionLocal() as s:
                s.get(DonorProfile, c.info["id"]).verification_status = "verified"
                s.commit()
        return c
    return make
