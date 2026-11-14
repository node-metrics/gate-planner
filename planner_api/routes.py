"""REST API for progress, tests, revisions and settings. JSON uses camelCase to match the frontend."""
import json
from datetime import date, datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from . import models as m
from .database import get_db

router = APIRouter(prefix="/api")

STATUSES = {"Not Started", "In Progress", "Completed", "Needs Revision"}
TEST_STATUSES = {"scheduled", "completed", "missed", "rescheduled"}
DEFAULT_SETTINGS = {
    "dailyEnabled": True, "dailyTime": "07:00",
    "testLeadMinutes": 60, "deadlineLeadDays": 2,
}


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def iso(d):
    return d.isoformat() if d else None


# ---------- settings helpers (also used by notify.py) ----------
def get_settings(db: Session) -> dict:
    out = dict(DEFAULT_SETTINGS)
    for row in db.query(m.Setting):
        if row.key in DEFAULT_SETTINGS:
            out[row.key] = json.loads(row.value)
    return out


@router.put("/settings")
def put_settings(body: dict, db: Session = Depends(get_db)):
    for k, v in body.items():
        if k not in DEFAULT_SETTINGS:
            continue
        if not isinstance(v, type(DEFAULT_SETTINGS[k])):
            raise HTTPException(422, f"Bad value for {k}")
        row = db.get(m.Setting, k) or m.Setting(key=k, value="null")
        row.value = json.dumps(v)
        db.add(row)
    db.commit()
    return get_settings(db)


# ---------- serializers ----------
def topic_out(t):
    return {"status": t.status, "plannedDate": iso(t.planned_date), "deadline": iso(t.deadline),
            "completedDate": iso(t.completed_date), "lastRevised": iso(t.last_revised), "notes": t.notes or "", "weak": bool(t.weak)}


def test_out(t):
    return {"id": t.id, "name": t.name, "kind": t.kind, "subjectId": t.subject_id, "chapterId": t.chapter_id,
            "scheduledAt": t.scheduled_at.strftime("%Y-%m-%dT%H:%M"), "status": t.status}


def log_out(t):
    return {"id": t.id, "name": t.name, "subjectId": t.subject_id, "chapterId": t.chapter_id,
            "testDate": iso(t.test_date), "score": t.score, "accuracy": t.accuracy,
            "weakTopics": t.weak_topics or "", "observations": t.observations or ""}


# ---------- full state (loaded once when the page opens) ----------
@router.get("/state")
def state(db: Session = Depends(get_db)):
    return {
        "topics": {t.topic_id: topic_out(t) for t in db.query(m.TopicState)},
        "chapters": {c.chapter_id: {"deadline": iso(c.deadline)} for c in db.query(m.ChapterState)},
        "activity": [{"ts": a.ts.isoformat() + "Z", "text": a.text}
                     for a in db.query(m.Activity).order_by(m.Activity.id.desc()).limit(50)],
        "tests": [test_out(t) for t in db.query(m.Test).order_by(m.Test.scheduled_at)],
        "testlog": [log_out(t) for t in db.query(m.TestLog).order_by(m.TestLog.test_date.desc(), m.TestLog.id.desc())],
        "settings": get_settings(db),
    }


# ---------- topics ----------
class TopicPatch(BaseModel):
    status: Optional[str] = None
    plannedDate: Optional[date] = None
    deadline: Optional[date] = None
    completedDate: Optional[date] = None
    lastRevised: Optional[date] = None
    notes: Optional[str] = None
    weak: Optional[bool] = None
    log: Optional[str] = None


FIELD = {"plannedDate": "planned_date", "completedDate": "completed_date", "lastRevised": "last_revised"}


def apply_topic(db, topic_id, patch: TopicPatch):
    data = patch.model_dump(exclude_unset=True)
    log = data.pop("log", None)
    if data.get("status") is not None and data["status"] not in STATUSES:
        raise HTTPException(422, "Unknown status")
    t = db.get(m.TopicState, topic_id)
    if not t:
        t = m.TopicState(topic_id=topic_id, status="Not Started", notes="", weak=False)
        db.add(t)
    for k, v in data.items():
        if k in ("status", "notes", "weak") and v is None:
            continue
        setattr(t, FIELD.get(k, k), v)
    if log:
        db.add(m.Activity(ts=utcnow(), text=log[:300]))
    return t


@router.put("/topics/{topic_id}")
def put_topic(topic_id: str, patch: TopicPatch, db: Session = Depends(get_db)):
    t = apply_topic(db, topic_id, patch)
    db.commit()
    return topic_out(t)


class BulkItem(BaseModel):
    id: str
    patch: TopicPatch


class Bulk(BaseModel):
    items: list[BulkItem]
    log: Optional[str] = None


@router.post("/topics/bulk")
def bulk_topics(body: Bulk, db: Session = Depends(get_db)):
    for it in body.items:
        apply_topic(db, it.id, it.patch)
    if body.log:
        db.add(m.Activity(ts=utcnow(), text=body.log[:300]))
    db.commit()
    return {"updated": len(body.items)}


# ---------- chapters ----------
class ChapterPatch(BaseModel):
    deadline: Optional[date] = None
    topicCount: int = 0
    log: Optional[str] = None


@router.put("/chapters/{chapter_id}")
def put_chapter(chapter_id: str, body: ChapterPatch, db: Session = Depends(get_db)):
    c = db.get(m.ChapterState, chapter_id) or m.ChapterState(chapter_id=chapter_id)
    c.deadline = body.deadline
    c.topic_count = body.topicCount
    db.add(c)
    if body.log:
        db.add(m.Activity(ts=utcnow(), text=body.log[:300]))
    db.commit()
    return {"deadline": iso(c.deadline)}


# ---------- scheduled tests ----------
class TestIn(BaseModel):
    name: str
    kind: str = "Chapter test"
    subjectId: Optional[str] = None
    chapterId: Optional[str] = None
    scheduledAt: datetime


class TestPatch(BaseModel):
    name: Optional[str] = None
    scheduledAt: Optional[datetime] = None
    status: Optional[str] = None


@router.post("/tests")
def add_test(b: TestIn, db: Session = Depends(get_db)):
    t = m.Test(name=b.name.strip(), kind=b.kind, subject_id=b.subjectId, chapter_id=b.chapterId,
               scheduled_at=b.scheduledAt, status="scheduled")
    db.add(t); db.commit(); db.refresh(t)
    return test_out(t)


@router.put("/tests/{test_id}")
def put_test(test_id: int, b: TestPatch, db: Session = Depends(get_db)):
    t = db.get(m.Test, test_id)
    if not t:
        raise HTTPException(404, "Test not found")
    if b.status is not None:
        if b.status not in TEST_STATUSES:
            raise HTTPException(422, "Unknown status")
        t.status = b.status
    if b.name:
        t.name = b.name
    if b.scheduledAt:
        t.scheduled_at = b.scheduledAt
    db.commit()
    return test_out(t)


@router.delete("/tests/{test_id}")
def del_test(test_id: int, db: Session = Depends(get_db)):
    t = db.get(m.Test, test_id)
    if t:
        db.delete(t); db.commit()
    return {"ok": True}


# ---------- external test log ----------
class LogIn(BaseModel):
    name: str
    subjectId: Optional[str] = None
    chapterId: Optional[str] = None
    testDate: date
    score: Optional[float] = None
    accuracy: Optional[float] = None
    weakTopics: str = ""
    observations: str = ""


@router.post("/testlog")
def add_log(b: LogIn, db: Session = Depends(get_db)):
    t = m.TestLog(name=b.name.strip(), subject_id=b.subjectId, chapter_id=b.chapterId, test_date=b.testDate,
                  score=b.score, accuracy=b.accuracy, weak_topics=b.weakTopics, observations=b.observations)
    db.add(t); db.commit(); db.refresh(t)
    return log_out(t)


@router.delete("/testlog/{log_id}")
def del_log(log_id: int, db: Session = Depends(get_db)):
    t = db.get(m.TestLog, log_id)
    if t:
        db.delete(t); db.commit()
    return {"ok": True}
