import os
from contextlib import asynccontextmanager
from pathlib import Path
from xml.sax.saxutils import escape

from fastapi import FastAPI
from fastapi.responses import FileResponse, PlainTextResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, model_validator

from . import db
from .limits import AttemptGuard

STATIC = Path(__file__).resolve().parent.parent / "static"


@asynccontextmanager
async def lifespan(_):
    db.init()
    yield


DEV = os.getenv("ENV", "production").lower() == "development"
SITE = os.getenv("SCF_SITE_URL", "https://scf-for-learning.onrender.com").rstrip("/")
app = FastAPI(title="SCF Learn", version="0.2.0", lifespan=lifespan,
              docs_url="/docs" if DEV else None, redoc_url="/redoc" if DEV else None,
              openapi_url="/openapi.json" if DEV else None)
app.add_middleware(AttemptGuard)


CSP = (
    "default-src 'self'; script-src 'self'; object-src 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
    "font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
)


@app.middleware("http")
async def security_headers(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    if not (DEV and request.url.path in {"/docs", "/docs/oauth2-redirect", "/redoc"}):
        response.headers["Content-Security-Policy"] = CSP
    response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=(), payment=()"
    if request.url.path == "/" or request.url.path.startswith("/static/") or request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-cache"  # يعيد المتصفح التحقق في كل مرة فلا يخلط ملفات قديمة بجديدة
    return response


class Attempt(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    score: int = Field(ge=0, le=1000)
    total: int = Field(gt=0, le=1000)

    @model_validator(mode="after")
    def check_score(self):
        if self.score > self.total:
            raise ValueError("score must not exceed total")
        return self


@app.get("/robots.txt", include_in_schema=False)
def robots():
    return PlainTextResponse(f"User-agent: *\nAllow: /\nSitemap: {SITE}/sitemap.xml\n")


@app.get("/sitemap.xml", include_in_schema=False)
def sitemap():
    links = "".join(f"<url><loc>{escape(SITE + path)}</loc></url>" for path in ("/", "/about"))
    return Response(f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{links}</urlset>',
                    media_type="application/xml")


@app.get("/about", include_in_schema=False)
def about():
    return FileResponse(STATIC / "about.html")


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/content")
def content():
    return db.content()


@app.post("/api/attempts", status_code=201)
def add_attempt(a: Attempt):
    return {"id": db.add_attempt(a.score, a.total)}


@app.get("/api/stats")
def stats():
    return db.stats()


app.mount("/static", StaticFiles(directory=STATIC), name="static")


@app.api_route("/", methods=["GET", "HEAD"], include_in_schema=False)
def index():
    html = (STATIC / "index.html").read_text("utf-8")
    return Response(html.replace("https://scf-for-learning.onrender.com/static/scf-logo.png",
                                 escape(SITE, {'"': '&quot;'}) + "/static/scf-logo.png"),
                    media_type="text/html")
