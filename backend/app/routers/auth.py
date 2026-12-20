from datetime import date, timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, Request, Response
from pydantic import EmailStr
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..common import Body, Group, Password, Phone, client_ip, get_area, limit, text
from ..config import get_settings
from ..db import get_db
from ..errors import fail
from ..models import DonorProfile, User, now
from ..notify import send_email
from ..rules import age_on, get_rules, today
from ..security import (
    COOKIE, current_user, hash_password, make_token, optional_user, password_ok, read_token, set_session,
)

router = APIRouter(prefix="/auth", tags=["accounts"])


class DonorIn(Body):
    blood_group: Group
    area_id: int
    date_of_birth: date
    last_donation_date: date | None = None
    emergency_consent: bool = False
    listed_publicly: bool = False


class RegisterIn(Body):
    name: text(100, 2)
    email: EmailStr
    phone: Phone
    password: Password
    accept_terms: bool
    language: str = "en"
    donor: DonorIn | None = None


class LoginIn(Body):
    email: EmailStr
    password: str


class ForgotIn(Body):
    email: EmailStr


class ResetIn(Body):
    token: str
    password: Password


def make_donor(db: Session, user: User, data: DonorIn) -> DonorProfile:
    get_area(db, data.area_id)
    min_age = get_rules(db, "policy")["min_age"]
    if data.date_of_birth > today() or age_on(data.date_of_birth, today()) < min_age:
        raise fail(422, f"Donors must be at least {min_age} years old.", f"রক্তদাতার বয়স কমপক্ষে {min_age} বছর হতে হবে।")
    if data.last_donation_date and data.last_donation_date > today():
        raise fail(422, "The last donation date can't be in the future.", "শেষ রক্তদানের তারিখ ভবিষ্যতের হতে পারে না।")
    donor = DonorProfile(user_id=user.id, **data.model_dump())
    db.add(donor)
    return donor


def user_out(user: User) -> dict:
    return {
        "id": user.id, "name": user.name, "email": user.email, "phone": user.phone, "role": user.role,
        "language": user.language, "email_alerts": user.email_alerts, "push_alerts": user.push_alerts,
        "campaign_news": user.campaign_news, "is_donor": user.donor is not None,
    }


@router.post("/register", status_code=201)
def register(data: RegisterIn, request: Request, response: Response, db: Session = Depends(get_db)):
    limit(f"register:{client_ip(request)}", 10, 3600)
    if not data.accept_terms:
        raise fail(422, "Please accept the terms and privacy notice.", "শর্তাবলি ও গোপনীয়তা নীতিতে সম্মতি দিন।")
    email = data.email.lower()
    taken = fail(409, "An account already uses this email or phone number.", "এই ইমেইল বা ফোন নম্বরে আগে থেকেই অ্যাকাউন্ট আছে।")
    if db.scalar(select(User.id).where(or_(User.email == email, User.phone == data.phone))):
        raise taken
    user = User(name=data.name, email=email, phone=data.phone, password_hash=hash_password(data.password),
                language="bn" if data.language == "bn" else "en", terms_accepted_at=now())
    db.add(user)
    try:
        db.flush()
        if data.donor:
            make_donor(db, user, data.donor)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise taken
    db.refresh(user)
    set_session(response, user)
    return user_out(user)


@router.post("/login")
def login(data: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    email = data.email.lower()
    limit(f"login:{client_ip(request)}", 30, 900)
    limit(f"login:{email}", 10, 900)
    user = db.scalar(select(User).where(User.email == email))
    if not password_ok(data.password, user.password_hash if user else None):
        raise fail(401, "That email and password don't match.", "ইমেইল ও পাসওয়ার্ড মিলছে না।")
    if user.account_status != "active":
        raise fail(403, "This account is suspended. Contact us if you think this is a mistake.",
                   "এই অ্যাকাউন্টটি স্থগিত। ভুল মনে হলে আমাদের সাথে যোগাযোগ করুন।")
    set_session(response, user)
    return user_out(user)


@router.post("/logout", status_code=204)
def logout(response: Response):
    response.delete_cookie(COOKIE, path="/")


@router.get("/me")
def me(user: User | None = Depends(optional_user)):
    return {"user": user_out(user) if user else None}


@router.post("/forgot", status_code=202)
def forgot(data: ForgotIn, request: Request, tasks: BackgroundTasks, db: Session = Depends(get_db)):
    limit(f"forgot:{client_ip(request)}", 10, 3600)
    limit(f"forgot:{data.email.lower()}", 3, 3600)
    user = db.scalar(select(User).where(User.email == data.email.lower(), User.account_status == "active"))
    if user and get_settings().brevo_api_key:
        link = "/reset?token=" + make_token(user, "reset", timedelta(minutes=30))
        bn = user.language == "bn"
        tasks.add_task(
            send_email, user.email, user.name,
            "নতুন পাসওয়ার্ড দিন" if bn else "Choose a new password",
            "এই লিংকটি ৩০ মিনিট কাজ করবে। আপনি অনুরোধ না করে থাকলে এটি উপেক্ষা করুন।" if bn
            else "This link works for 30 minutes. If you didn't ask for it, you can ignore this email.",
            link, "পাসওয়ার্ড বদলান" if bn else "Change password",
        )
    return {"email_enabled": bool(get_settings().brevo_api_key)}


@router.post("/reset")
def reset(data: ResetIn, request: Request, response: Response, db: Session = Depends(get_db)):
    limit(f"reset:{client_ip(request)}", 20, 3600)
    user = read_token(data.token, "reset", db)
    if not user:
        raise fail(400, "This link has expired. Ask for a new one.", "এই লিংকের মেয়াদ শেষ। নতুন লিংক নিন।")
    user.password_hash = hash_password(data.password)
    user.session_version += 1  # logs out every other device and spends the link
    db.commit()
    set_session(response, user)
    return user_out(user)


class PasswordIn(Body):
    current: str
    new: Password


@router.post("/password", status_code=204)
def change_password(data: PasswordIn, response: Response, user: User = Depends(current_user), db: Session = Depends(get_db)):
    limit(f"password:{user.id}", 10, 900)
    if not password_ok(data.current, user.password_hash):
        raise fail(400, "Your current password is not right.", "বর্তমান পাসওয়ার্ডটি ঠিক নয়।")
    user.password_hash = hash_password(data.new)
    user.session_version += 1
    db.commit()
    set_session(response, user)
