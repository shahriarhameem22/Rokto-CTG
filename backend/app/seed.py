"""Adds areas, unverified directory entries and the first admin. Safe to run many times."""
from sqlalchemy import select

from .config import get_settings
from .db import SessionLocal
from .models import Area, Hospital, User, now
from .security import hash_password

# Approximate neighbourhood centres, used only to estimate distance.
AREAS = [
    ("Agrabad", "আগ্রাবাদ", 22.3256, 91.8123), ("Akbar Shah", "আকবর শাহ", 22.3700, 91.7790),
    ("Anderkilla", "আন্দরকিল্লা", 22.3410, 91.8370), ("Anwara", "আনোয়ারা", 22.2150, 91.8850),
    ("Bahaddarhat", "বহদ্দারহাট", 22.3695, 91.8475), ("Bakalia", "বাকলিয়া", 22.3500, 91.8530),
    ("Bandar", "বন্দর", 22.3080, 91.7990), ("Bayezid Bostami", "বায়েজিদ বোস্তামী", 22.3950, 91.8200),
    ("Boalkhali", "বোয়ালখালী", 22.3860, 91.9230), ("Chandgaon", "চান্দগাঁও", 22.3830, 91.8560),
    ("Chawkbazar", "চকবাজার", 22.3573, 91.8386), ("Double Mooring", "ডবলমুরিং", 22.3300, 91.8130),
    ("EPZ", "ইপিজেড", 22.2890, 91.7790), ("GEC Circle", "জিইসি মোড়", 22.3590, 91.8215),
    ("Halishahar", "হালিশহর", 22.3190, 91.7850), ("Hathazari", "হাটহাজারী", 22.5050, 91.8080),
    ("Jamal Khan", "জামালখান", 22.3450, 91.8330), ("Khulshi", "খুলশী", 22.3620, 91.8080),
    ("Kotwali", "কোতোয়ালী", 22.3350, 91.8340), ("Lalkhan Bazar", "লালখান বাজার", 22.3490, 91.8200),
    ("Muradpur", "মুরাদপুর", 22.3690, 91.8370), ("Nasirabad", "নাসিরাবাদ", 22.3685, 91.8215),
    ("Oxygen", "অক্সিজেন", 22.3960, 91.8290), ("Pahartali", "পাহাড়তলী", 22.3640, 91.7850),
    ("Panchlaish", "পাঁচলাইশ", 22.3665, 91.8330), ("Patenga", "পতেঙ্গা", 22.2420, 91.7900),
    ("Patiya", "পটিয়া", 22.2950, 91.9790), ("Raozan", "রাউজান", 22.5350, 91.9170),
    ("Sadarghat", "সদরঘাট", 22.3270, 91.8300), ("Sitakunda", "সীতাকুণ্ড", 22.6160, 91.6610),
]
# Names only. They stay hidden until an admin confirms the phone number and address.
HOSPITALS = [
    ("Chittagong Medical College Hospital", "চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল", "Panchlaish"),
    ("Chattogram General Hospital", "চট্টগ্রাম জেনারেল হাসপাতাল", "Anderkilla"),
    ("Chattogram Maa-O-Shishu Hospital", "চট্টগ্রাম মা ও শিশু হাসপাতাল", "Agrabad"),
]


def seed() -> None:
    s = get_settings()
    with SessionLocal() as db:
        known = set(db.scalars(select(Area.name)))
        db.add_all(Area(name=n, name_bn=b, lat=lat, lng=lng) for n, b, lat, lng in AREAS if n not in known)
        db.flush()
        if not db.scalar(select(Hospital.id).limit(1)):
            ids = dict(db.execute(select(Area.name, Area.id)).all())
            db.add_all(Hospital(name=n, name_bn=b, area_id=ids[a]) for n, b, a in HOSPITALS)
        email = s.admin_email.strip().lower()
        if email and s.admin_password and not db.scalar(select(User.id).where(User.role == "admin").limit(1)):
            if len(s.admin_password) < 10:
                raise RuntimeError("ADMIN_PASSWORD must have at least 10 characters")
            user = db.scalar(select(User).where(User.email == email))
            if user:
                user.role = "admin"
            else:
                db.add(User(name="Admin", email=email, password_hash=hash_password(s.admin_password), role="admin", terms_accepted_at=now()))
        db.commit()


if __name__ == "__main__":
    seed()
