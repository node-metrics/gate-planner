"""Simple single-user login. Set APP_PASSWORD to turn it on (leave it unset for local use).
After a correct password the server sets a signed, HttpOnly cookie valid for 30 days."""
import asyncio
import hashlib
import hmac
import os
import time

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel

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


class LoginBody(BaseModel):
    password: str


@router.post("/login")
async def login(body: LoginBody, request: Request, response: Response):
    if APP_PASSWORD and not hmac.compare_digest(body.password.encode(), APP_PASSWORD.encode()):
        await asyncio.sleep(1)                       # slows down password guessing
        raise HTTPException(401, "Wrong password")
    secure = request.headers.get("x-forwarded-proto", request.url.scheme) == "https"
    response.set_cookie(COOKIE, make_token(), max_age=DAYS * 86400, httponly=True, samesite="lax", secure=secure)
    return {"ok": True}


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie(COOKIE)
    return {"ok": True}
