import logging
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import text

from . import worker
from .config import get_settings
from .db import engine
from .routers import admin, auth, me, public, requests

logging.basicConfig(level=logging.INFO)
logging.getLogger("httpx").setLevel(logging.WARNING)
settings = get_settings()
settings.check()


@asynccontextmanager
async def lifespan(app: FastAPI):
    stop = threading.Event()
    if settings.run_worker_in_web:
        threading.Thread(target=worker.run, args=(stop,), daemon=True, name="worker").start()
    yield
    stop.set()


docs = {} if not settings.is_production else {"docs_url": None, "redoc_url": None, "openapi_url": None}
app = FastAPI(title="Rokto CTG API", lifespan=lifespan, **docs)


@app.middleware("http")
async def safety(request: Request, call_next):
    # Browsers can't send this header from another site, so it blocks cross-site form attacks.
    if request.method not in ("GET", "HEAD", "OPTIONS") and request.headers.get("x-rokto") != "1":
        return JSONResponse({"detail": {"en": "Request blocked.", "bn": "অনুরোধটি আটকানো হয়েছে।"}}, 403)
    response = await call_next(request)
    response.headers.setdefault("Cache-Control", "no-store")
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.exception_handler(RequestValidationError)
async def invalid(request: Request, exc: RequestValidationError):
    fields = {str(e["loc"][-1]): e["msg"].removeprefix("Value error, ") for e in exc.errors()}
    return JSONResponse({"detail": {"en": "Please check the highlighted fields.", "bn": "চিহ্নিত ঘরগুলো ঠিক করুন।"},
                         "fields": fields}, 422)


for router in (auth.router, me.router, requests.router, public.router, admin.router):
    app.include_router(router, prefix="/api")


@app.get("/api/health")
def health():
    """Checked every few seconds by the host, so it must not wake the database."""
    return {"ok": True}


@app.get("/api/ready")
def ready():
    with engine.connect() as c:
        c.execute(text("select 1"))
    return {"ok": True}
