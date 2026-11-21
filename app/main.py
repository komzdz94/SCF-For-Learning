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


class Attempt(BaseModel):
    score: int = Field(ge=0)
    total: int = Field(gt=0)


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


@app.get("/", include_in_schema=False)
def index():
    return FileResponse(STATIC / "index.html")
