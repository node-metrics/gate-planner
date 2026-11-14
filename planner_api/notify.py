"""Reminders. ONE function decides what is due (due_notifications). Two channels deliver it:
  - 'page' : the open website polls /api/notifications/due and shows browser notifications.
  - 'push' : a background loop sends Web Push, so reminders arrive even when the site is closed.
The `sent_notifications` table makes sure each reminder is delivered once per channel.
Times use this computer's local clock, so run the server on the machine in your timezone."""
import asyncio
import base64
import json
import os
import secrets
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from . import models as m
from .database import SessionLocal, get_db
from .routes import get_settings

try:
    from pywebpush import webpush, WebPushException
    from py_vapid import Vapid01
    from cryptography.hazmat.primitives import serialization
    PUSH_AVAILABLE = True
except ImportError:          # server still works; only background push is off
    PUSH_AVAILABLE = False

router = APIRouter(prefix="/api")
CRON_SECRET = os.getenv("CRON_SECRET")


def local_now() -> datetime:
    """Your local clock (servers like Vercel run in UTC). Set APP_TIMEZONE to change it."""
    return datetime.now(ZoneInfo(os.getenv("APP_TIMEZONE", "Asia/Kolkata"))).replace(tzinfo=None)

ACTIVE_TEST = ("scheduled", "rescheduled")


def due_notifications(db: Session, now: datetime) -> list[dict]:
    s, today = get_settings(db), now.date()
    out = []

    # Tests: from `testLeadMinutes` before the start until 6 hours after.
    lead = timedelta(minutes=int(s["testLeadMinutes"]))
    for t in db.query(m.Test).filter(m.Test.status.in_(ACTIVE_TEST)):
        if t.scheduled_at - lead <= now <= t.scheduled_at + timedelta(hours=6):
            out.append({"key": f"test-{t.id}-{t.scheduled_at:%Y%m%d%H%M}", "title": "Test reminder",
                        "body": f"{t.name} at {t.scheduled_at:%H:%M}"})

    # Daily digests start at the chosen time and are sent once per day.
    if s["dailyEnabled"] and now.strftime("%H:%M") >= s["dailyTime"]:
        planned = db.query(m.TopicState).filter(
            m.TopicState.planned_date == today, m.TopicState.status != "Completed").count()
        if planned:
            out.append({"key": f"daily-{today}", "title": "Today's study plan",
                        "body": f"{planned} topic(s) planned for today."})

        needs = db.query(m.TopicState).filter(m.TopicState.status == "Needs Revision").count()
        if needs:
            out.append({"key": f"rev-{today}", "title": "Revision", "body": f"{needs} topic(s) marked Needs Revision."})

        horizon = today + timedelta(days=int(s["deadlineLeadDays"]))
        topics = db.query(m.TopicState).filter(
            m.TopicState.deadline.isnot(None), m.TopicState.deadline <= horizon,
            m.TopicState.status != "Completed").all()
        overdue = sum(1 for t in topics if t.deadline < today)
        chapters_due = 0
        for c in db.query(m.ChapterState).filter(m.ChapterState.deadline.isnot(None), m.ChapterState.deadline <= horizon):
            done = db.query(func.count(m.TopicState.topic_id)).filter(
                m.TopicState.topic_id.like(f"{c.chapter_id}-t%"), m.TopicState.status == "Completed").scalar()
            if done < (c.topic_count or 0):
                chapters_due += 1
        if topics or chapters_due:
            out.append({"key": f"deadline-{today}", "title": "Deadlines",
                        "body": f"{len(topics)} topic and {chapters_due} chapter deadline(s) near"
                                + (f"; {overdue} topic(s) overdue." if overdue else ".")})
    return out


def claim(db: Session, items: list[dict], channel: str) -> list[dict]:
    fresh = []
    for it in items:
        if not db.get(m.Sent, (it["key"], channel)):
            db.add(m.Sent(key=it["key"], channel=channel))
            fresh.append(it)
    db.commit()
    return fresh


@router.get("/notifications/due")
def notifications_due(channel: str = "page", db: Session = Depends(get_db)):
    return claim(db, due_notifications(db, local_now()), channel)


# ---------- Web Push ----------
def _vapid(db: Session) -> dict:
    row = db.get(m.Setting, "vapid")
    if row:
        return json.loads(row.value)
    v = Vapid01()
    v.generate_keys()
    pem = v.private_pem().decode()
    raw = v.public_key.public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    keys = {"private": pem, "public": base64.urlsafe_b64encode(raw).rstrip(b"=").decode()}
    db.add(m.Setting(key="vapid", value=json.dumps(keys)))
    db.commit()
    return keys


@router.get("/push/key")
def push_key(db: Session = Depends(get_db)):
    if not PUSH_AVAILABLE:
        return {"available": False, "key": ""}
    return {"available": True, "key": _vapid(db)["public"]}


@router.post("/push/subscribe")
def push_subscribe(sub: dict, db: Session = Depends(get_db)):
    ep = sub.get("endpoint")
    if not ep:
        return {"ok": False}
    row = db.get(m.PushSub, ep) or m.PushSub(endpoint=ep, data="{}")
    row.data = json.dumps(sub)
    db.add(row); db.commit()
    return {"ok": True}


def _send_all(db: Session, items: list[dict]) -> int:
    if not PUSH_AVAILABLE or not items:
        return 0
    vapid = Vapid01.from_pem(_vapid(db)["private"].encode())
    claims = {"sub": os.getenv("VAPID_EMAIL", "mailto:gate-planner@example.com")}
    sent = 0
    for sub in db.query(m.PushSub).all():
        for it in items:
            try:
                webpush(subscription_info=json.loads(sub.data), data=json.dumps(it),
                        vapid_private_key=vapid, vapid_claims=dict(claims))
                sent += 1
            except WebPushException as e:
                code = getattr(e.response, "status_code", None)
                if code in (404, 410):           # subscription expired
                    db.delete(sub); db.commit()
                    break
                print("push failed:", e)
    return sent


@router.post("/push/test")
def push_test(db: Session = Depends(get_db)):
    n = _send_all(db, [{"title": "GATE Planner", "body": "Push notifications are working.", "key": "test"}])
    return {"available": PUSH_AVAILABLE, "sent": n}


def _tick():
    with SessionLocal() as db:
        if not PUSH_AVAILABLE or db.query(m.PushSub).count() == 0:
            return 0
        return _send_all(db, claim(db, due_notifications(db, local_now()), "push"))


@router.api_route("/push/tick", methods=["GET", "POST"])
def push_tick(key: str = ""):
    """Call this every minute from a free pinger (e.g. cron-job.org) so push reminders
    work on hosts that cannot run a background loop (Vercel). Needs CRON_SECRET."""
    if not CRON_SECRET or not secrets.compare_digest(key, CRON_SECRET):
        raise HTTPException(401, "Bad key")
    return {"sent": _tick()}


async def scheduler():
    """Background loop for hosts that stay running (your own PC, a VM). Not used on Vercel."""
    while True:
        try:
            await asyncio.to_thread(_tick)
        except Exception as e:      # never let the loop die
            print("scheduler error:", e)
        await asyncio.sleep(60)
