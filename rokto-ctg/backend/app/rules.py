"""Rules that admins can change without touching code: medical policy and matching."""
import math
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session

from .models import AppSetting, DonorProfile

DHAKA = ZoneInfo("Asia/Dhaka")

DEFAULTS = {
    # The interval is a placeholder until a qualified reviewer is recorded in Admin > Policy.
    "policy": {
        "interval_days": 120, "min_age": 18, "max_age": 60,
        "allow_compatible": False, "approved_by": "", "approved_on": "",
    },
    "matching": {"start_km": 3, "step_km": 3, "max_km": 15, "wait_minutes": 10, "batch_size": 25, "daily_alert_cap": 3},
    "privacy": {"document_retention_days": 30},
}

# Which donor groups can give red cells to each patient group. Only used when an
# admin turns on "allow_compatible". Hospital cross-matching is always required.
COMPATIBLE_DONORS = {
    "A+": ["A+", "A-", "O+", "O-"], "A-": ["A-", "O-"],
    "B+": ["B+", "B-", "O+", "O-"], "B-": ["B-", "O-"],
    "AB+": ["AB+", "AB-", "A+", "A-", "B+", "B-", "O+", "O-"], "AB-": ["AB-", "A-", "B-", "O-"],
    "O+": ["O+", "O-"], "O-": ["O-"],
}


def get_rules(db: Session, key: str) -> dict:
    row = db.get(AppSetting, key)
    return {**DEFAULTS[key], **(row.value if row else {})}


def donor_groups_for(group: str, policy: dict) -> list[str]:
    return COMPATIBLE_DONORS[group] if policy["allow_compatible"] else [group]


def today() -> date:
    return datetime.now(DHAKA).date()


def reminder_date(donor: DonorProfile, policy: dict) -> date | None:
    if not donor.last_donation_date:
        return None
    return donor.last_donation_date + timedelta(days=policy["interval_days"])


def age_on(born: date, day: date) -> int:
    return day.year - born.year - ((day.month, day.day) < (born.month, born.day))


def may_be_asked(donor: DonorProfile, policy: dict) -> bool:
    """Could this donor be invited for screening? Never a statement of medical eligibility."""
    due = reminder_date(donor, policy)
    age = age_on(donor.date_of_birth, today())
    return (due is None or due <= today()) and policy["min_age"] <= age <= policy["max_age"]


def distance_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = (math.sin((p2 - p1) / 2) ** 2
         + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lng2 - lng1) / 2) ** 2)
    return 2 * 6371 * math.asin(math.sqrt(a))
