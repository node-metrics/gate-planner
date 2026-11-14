"""Tables. Syllabus itself lives in the frontend (syllabus.js); the database stores
only YOUR data, keyed by topic/chapter/subject ids like 's1-c2-t3'."""
from sqlalchemy import Column, String, Integer, Date, DateTime, Text, Boolean, Float
from .database import Base


class TopicState(Base):
    __tablename__ = "topic_state"
    topic_id = Column(String(20), primary_key=True)
    status = Column(String(20), default="Not Started", nullable=False)
    planned_date = Column(Date)
    deadline = Column(Date)
    completed_date = Column(Date)
    last_revised = Column(Date)
    notes = Column(Text, default="", nullable=False)
    weak = Column(Boolean, default=False, nullable=False)


class ChapterState(Base):
    __tablename__ = "chapter_state"
    chapter_id = Column(String(20), primary_key=True)
    deadline = Column(Date)
    topic_count = Column(Integer, default=0)  # lets the server know when a chapter is unfinished


class Activity(Base):
    __tablename__ = "activity"
    id = Column(Integer, primary_key=True)
    ts = Column(DateTime, nullable=False)
    text = Column(String(300), nullable=False)


class Test(Base):          # scheduled tests (reminders only; no questions here)
    __tablename__ = "tests"
    id = Column(Integer, primary_key=True)
    name = Column(String(120), nullable=False)
    kind = Column(String(30), default="Chapter test")
    subject_id = Column(String(10))
    chapter_id = Column(String(20))
    scheduled_at = Column(DateTime, nullable=False)
    status = Column(String(20), default="scheduled")   # scheduled | completed | missed | rescheduled


class TestLog(Base):       # tests taken elsewhere, logged by hand
    __tablename__ = "test_log"
    id = Column(Integer, primary_key=True)
    name = Column(String(120), nullable=False)
    subject_id = Column(String(10))
    chapter_id = Column(String(20))
    test_date = Column(Date, nullable=False)
    score = Column(Float)
    accuracy = Column(Float)
    weak_topics = Column(Text, default="")
    observations = Column(Text, default="")


class Setting(Base):
    __tablename__ = "settings"
    key = Column(String(40), primary_key=True)
    value = Column(Text, nullable=False)       # JSON text


class Sent(Base):          # which notifications were already delivered, per channel
    __tablename__ = "sent_notifications"
    key = Column(String(120), primary_key=True)
    channel = Column(String(10), primary_key=True)


class PushSub(Base):
    __tablename__ = "push_subscriptions"
    endpoint = Column(Text, primary_key=True)
    data = Column(Text, nullable=False)        # full subscription JSON
