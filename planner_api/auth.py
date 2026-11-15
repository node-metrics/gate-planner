"""Simple single-user login. Set APP_PASSWORD to turn it on (leave it unset for local use).
After a correct password the server sets a signed, HttpOnly cookie valid for 30 days.
You can change the password inside the app (Settings). The new one is stored (hashed) in the
database, so it survives redeploys and overrides APP_PASSWORD. If you ever get locked out, set
FORCE_ENV_PASSWORD=1 on the host and the APP_PASSWORD variable works again."""
import asyncio
import hashlib
import hmac
import os
import time

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel
from sqlalchemy.orm import Session

from . import models as m
from .database import get_db

APP_PASSWORD = os.getenv("APP_PASSWORD")
SECRET = (os.getenv("SESSION_SECRET") or APP_PASSWORD or "").encode()
COOKIE, DAYS = "gp_session", 30
OPEN_PATHS = {"/api/login", "/api/logout", "/api/push/tick"}   # tick has its own key check

router = APIRouter(prefix="/api")


def _sig(exp) -> str:
    return hmac.new(SECRET, str(exp).encode(), hashlib.sha256).hexdigest()


def make_token() -> str:
    exp = int(time.time()) + DAYS * 86400
    return f"{exp}.{_sig(exp)}"


def valid_token(token: str) -> bool:
    try:
        exp, sig = token.split(".")
        return int(exp) > time.time() and hmac.compare_digest(sig, _sig(exp))
    except Exception:
        return False


async def auth_middleware(request: Request, call_next):
    path = request.url.path
    if APP_PASSWORD and path.startswith("/api/") and path not in OPEN_PATHS \
            and not valid_token(request.cookies.get(COOKIE, "")):
        return Response('{"detail":"login required"}', status_code=401, media_type="application/json")
    return await call_next(request)


def _hash(password: str, salt: bytes = None) -> str:
    salt = salt or os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 200_000)
    return salt.hex() + "$" + digest.hex()


def _verify(stored: str, password: str) -> bool:
    try:
        salt_hex, _ = stored.split("$")
        return hmac.compare_digest(stored, _hash(password, bytes.fromhex(salt_hex)))
    except Exception:
        return False


def check_password(db: Session, password: str) -> bool:
    """Password saved in the app wins; otherwise the APP_PASSWORD environment variable."""
    row = None if os.getenv("FORCE_ENV_PASSWORD") == "1" else db.get(m.Setting, "password_hash")
    if row:
        return _verify(row.value, password)
    if APP_PASSWORD:
        return hmac.compare_digest(password.encode(), APP_PASSWORD.encode())
    return True


class LoginBody(BaseModel):
    password: str


@router.post("/login")
async def login(body: LoginBody, request: Request, response: Response, db: Session = Depends(get_db)):
    if not check_password(db, body.password):
        await asyncio.sleep(1)                       # slows down password guessing
        raise HTTPException(401, "Wrong password")
    secure = request.headers.get("x-forwarded-proto", request.url.scheme) == "https"
    response.set_cookie(COOKIE, make_token(), max_age=DAYS * 86400, httponly=True, samesite="lax", secure=secure)
    return {"ok": True}


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie(COOKIE)
    return {"ok": True}


class ChangeBody(BaseModel):
    current: str
    new: str


@router.post("/change-password")
async def change_password(body: ChangeBody, db: Session = Depends(get_db)):
    if not check_password(db, body.current):
        await asyncio.sleep(1)
        raise HTTPException(401, "Current password is wrong")
    if len(body.new) < 6:
        raise HTTPException(422, "New password must be at least 6 characters")
    row = db.get(m.Setting, "password_hash") or m.Setting(key="password_hash", value="")
    row.value = _hash(body.new)
    db.add(row)
    db.commit()
    return {"ok": True}
