"""Small helpers shared by the routers."""
import re
from typing import Annotated, Literal

from fastapi import Request
from pydantic import AfterValidator, BaseModel, ConfigDict, StringConstraints
from sqlalchemy.orm import Session

from .errors import fail
from .models import Area, AuditLog, User
from .queue import over_limit

Group = Literal["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"]


def text(max_length: int, min_length: int = 1):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)]


def _phone(value: str) -> str:
    digits = re.sub(r"[\s\-()]", "", value)
    m = re.fullmatch(r"(?:\+?88)?(01[3-9]\d{8})", digits)
    if not m:
        raise ValueError("Enter a Bangladeshi mobile number, such as 01712345678")
    return m.group(1)


Phone = Annotated[str, AfterValidator(_phone)]
Password = Annotated[str, StringConstraints(min_length=8, max_length=128)]


class Body(BaseModel):
    model_config = ConfigDict(extra="forbid")


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    return forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")


def limit(key: str, count: int, seconds: int) -> None:
    if over_limit(key, count, seconds):
        raise fail(429, "Too many tries. Please wait a while and try again.",
                   "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।")


def audit(db: Session, actor: User, action: str, target_type: str, target_id: int | None, details: str = "") -> None:
    db.add(AuditLog(actor_id=actor.id, action=action, target_type=target_type, target_id=target_id,
                    details=details[:600]))


def get_area(db: Session, area_id: int) -> Area:
    area = db.get(Area, area_id)
    if not area:
        raise fail(422, "Choose an area from the list.", "তালিকা থেকে এলাকা বেছে নিন।")
    return area


def area_out(a: Area) -> dict:
    return {"id": a.id, "name": a.name, "name_bn": a.name_bn, "lat": a.lat, "lng": a.lng}


def short_name(name: str) -> str:
    """Public display name: first name and an initial only."""
    parts = name.split()
    return f"{parts[0]} {parts[-1][0]}." if len(parts) > 1 else parts[0]
