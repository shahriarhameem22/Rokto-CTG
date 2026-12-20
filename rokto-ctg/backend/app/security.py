"""Passwords, login sessions, roles and document encryption."""
import base64
import hashlib
from datetime import timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import Argon2Error, InvalidHashError
from cryptography.fernet import Fernet
from fastapi import Depends, Request, Response
from sqlalchemy.orm import Session

from .config import get_settings
from .db import get_db
from .errors import fail, forbidden
from .models import User, now

COOKIE = "rokto_session"
SESSION_DAYS = 7
hasher = PasswordHasher()
DUMMY_HASH = hasher.hash("no-such-user")


def hash_password(password: str) -> str:
    return hasher.hash(password)


def password_ok(password: str, hashed: str | None) -> bool:
    try:
        hasher.verify(hashed or DUMMY_HASH, password)
        return hashed is not None
    except (Argon2Error, InvalidHashError):
        return False


def make_token(user: User, purpose: str, lifetime: timedelta) -> str:
    claims = {"sub": str(user.id), "v": user.session_version, "p": purpose, "exp": now() + lifetime}
    return jwt.encode(claims, get_settings().secret_key, algorithm="HS256")


def read_token(token: str, purpose: str, db: Session) -> User | None:
    try:
        claims = jwt.decode(
            token, get_settings().secret_key, algorithms=["HS256"], options={"require": ["exp", "sub"]}
        )
        if claims.get("p") != purpose:
            return None
        user = db.get(User, int(claims["sub"]))
    except (jwt.PyJWTError, ValueError):
        return None
    if not user or user.account_status != "active" or user.session_version != claims.get("v"):
        return None
    return user


def set_session(response: Response, user: User) -> None:
    response.set_cookie(
        COOKIE, make_token(user, "session", timedelta(days=SESSION_DAYS)), max_age=SESSION_DAYS * 86400,
        httponly=True, secure=get_settings().is_production, samesite="lax", path="/",
    )


def optional_user(request: Request, db: Session = Depends(get_db)) -> User | None:
    token = request.cookies.get(COOKIE)
    return read_token(token, "session", db) if token else None


def current_user(user: User | None = Depends(optional_user)) -> User:
    if not user:
        raise fail(401, "Please log in first.", "আগে লগ ইন করুন।")
    return user


def donor_user(user: User = Depends(current_user)) -> User:
    if not user.donor:
        raise fail(403, "Create a donor profile first.", "আগে রক্তদাতা প্রোফাইল তৈরি করুন।")
    return user


def require_role(*roles: str):
    def check(user: User = Depends(current_user)) -> User:
        if user.role not in roles:
            raise forbidden()
        return user
    return check


staff_user = require_role("verifier", "admin")
admin_user = require_role("admin")


def _fernet() -> Fernet:
    s = get_settings()
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256((s.document_key or s.secret_key).encode()).digest()))


def encrypt(data: bytes) -> bytes:
    return _fernet().encrypt(data)


def decrypt(data: bytes) -> bytes:
    return _fernet().decrypt(data)
