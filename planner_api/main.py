"""Local:   uvicorn planner_api.main:app --reload     (serves the API and the website in public/)
Vercel:  api/index.py imports `app` from here; Vercel serves public/ itself."""
import asyncio
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from . import auth, notify, routes
from .database import init_db

IS_VERCEL = bool(os.getenv("VERCEL"))
PUBLIC = Path(__file__).resolve().parents[1] / "public"

try:
    init_db()
except Exception as e:           # don't crash the whole app if the database is briefly unreachable
    print("init_db failed:", e)


@asynccontextmanager
async def lifespan(app: FastAPI):
    task = None if IS_VERCEL else asyncio.create_task(notify.scheduler())
    yield
    if task:
        task.cancel()


app = FastAPI(title="GATE 2027 Planner", lifespan=lifespan)
app.middleware("http")(auth.auth_middleware)
app.include_router(auth.router)
app.include_router(routes.router)
app.include_router(notify.router)
if not IS_VERCEL:
    app.mount("/", StaticFiles(directory=PUBLIC, html=True), name="frontend")
