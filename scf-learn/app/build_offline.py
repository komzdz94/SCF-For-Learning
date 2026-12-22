"""Build the standalone HTML from the same content, styles and scripts as FastAPI."""
import base64
import json
import os
import re
import tempfile
from pathlib import Path
from unittest.mock import patch

from . import db


def build():
    static = db.ROOT / "static"
    with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, {"SCF_DB": str(Path(tmp) / "content.db"), "DATABASE_URL": ""}):
        db.init()
        data = json.dumps(db.content(), ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    html = (static / "index.html").read_text("utf-8")
    html = re.sub(r'<link [^>]*href="https://fonts[^>]*>', "", html)
    html = html.replace('<a href="/about">عن المنصة</a>', 'نسخة دون اتصال')
    html = html.replace('<link rel="stylesheet" href="/static/workspace.css">',
                        "<style>\n" + (static / "workspace.css").read_text("utf-8") + "</style>")
    logo = base64.b64encode((static / "scf-logo.png").read_bytes()).decode("ascii")
    html = html.replace('"/static/scf-logo.png"', '"data:image/png;base64,' + logo + '"')
    html = html.replace('<script src="/static/app.js">', '<script>window.SCF_DATA=' + data + ';</script>\n<script src="/static/app.js">')

    def inline(match):
        js = (static / match[1]).read_text("utf-8").replace("</script", "<\\/script")
        return "<script>\n" + js + "</script>"
    return re.sub(r'<script src="/static/([\w.-]+)"></script>', inline, html)


if __name__ == "__main__":
    (db.ROOT / "scf-learn-offline.html").write_text(build(), encoding="utf-8", newline="\n")
