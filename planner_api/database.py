"""Database setup. SQLite locally; on Vercel set DATABASE_URL to a Neon Postgres URL.
Models use only portable types, so the same code runs on both."""
import os
import re
from pathlib import Path
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import sessionmaker, declarative_base
from sqlalchemy.pool import NullPool

BASE_DIR = Path(__file__).resolve().parents[1]
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR / 'gate.db'}")
# Neon/Vercel strings may start with postgres://, postgresql:// or postgresql+psycopg://.
# We installed psycopg2, so force that driver in every case.
DATABASE_URL = re.sub(r"^postgres(ql)?(\+\w+)?://", "postgresql+psycopg2://", DATABASE_URL.strip().strip("'\""))

kwargs = {"pool_pre_ping": True}
if DATABASE_URL.startswith("sqlite"):
    kwargs = {"connect_args": {"check_same_thread": False}}
elif os.getenv("VERCEL"):
    kwargs = {"poolclass": NullPool}            # serverless: don't keep connections open

engine = create_engine(DATABASE_URL, **kwargs)
SessionLocal = sessionmaker(bind=engine, autoflush=False)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """Create tables, and add columns introduced after your database was first created."""
    from . import models  # noqa: F401
    Base.metadata.create_all(engine)
    cols = {c["name"] for c in inspect(engine).get_columns("topic_state")}
    if "last_revised" not in cols:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE topic_state ADD COLUMN last_revised DATE"))
