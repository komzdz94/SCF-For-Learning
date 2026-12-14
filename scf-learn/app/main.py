from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import db

STATIC = Path(__file__).resolve().parent.parent / "static"


@asynccontextmanager
async def lifespan(_):
    db.init()
    yield


app = FastAPI(title="SCF Learn", version="0.1.0", lifespan=lifespan)


CSP = (
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
    "font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
)


@app.middleware("http")
async def security_headers(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Content-Security-Policy"] = CSP
    if request.url.path == "/" or request.url.path.startswith("/static/") or request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-cache"  # يعيد المتصفح التحقق في كل مرة فلا يخلط ملفات قديمة بجديدة
    return response


class Attempt(BaseModel):
    score: int = Field(ge=0)
    total: int = Field(gt=0, le=1000)


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/content")
def content():
    return db.content()


@app.post("/api/attempts", status_code=201)
def add_attempt(a: Attempt):
    if a.score > a.total:
        raise HTTPException(422, "score must not exceed total")
    return {"id": db.add_attempt(a.score, a.total)}


@app.get("/api/stats")
def stats():
    return db.stats()


app.mount("/static", StaticFiles(directory=STATIC), name="static")


@app.api_route("/", methods=["GET", "HEAD"], include_in_schema=False)
def index():
    return FileResponse(STATIC / "index.html")
