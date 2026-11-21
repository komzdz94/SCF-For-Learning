import json
import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path

from .seed import seed

ROOT = Path(__file__).resolve().parent.parent


def db_path():
    return os.environ.get("SCF_DB", str(ROOT / "data" / "scf.db"))


@contextmanager
def conn():
    c = sqlite3.connect(db_path())
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA foreign_keys=ON")
    try:
        yield c
        c.commit()
    finally:
        c.close()


def init():
    Path(db_path()).parent.mkdir(parents=True, exist_ok=True)
    with conn() as c:
        c.executescript((ROOT / "app" / "schema.sql").read_text("utf-8"))
        if c.execute("SELECT COUNT(*) FROM accounts").fetchone()[0] == 0:
            seed(c)


def money(cents):
    """سنتيم -> دينار (عدد صحيح إن لم يكن هناك كسر)."""
    return cents // 100 if cents % 100 == 0 else cents / 100


def lines(rows):
    return [[r["account_code"], r["side"], money(r["amount_cents"])] for r in rows]


def content():
    """نفس أشكال المصفوفات التي تتوقعها الواجهة: C وOPS وTB وQ."""
    with conn() as c:
        C = [{"n": k["id"], "ar": k["name_ar"], "fr": k["name_fr"], "c": k["color"],
              "a": [[a["code"], a["name_ar"], a["name_fr"], a["description_ar"], a["normal_balance_ar"],
                     a["statement_flag"] or "", a["statement_note_ar"], a["parent_code"] or ""]
                    for a in c.execute("SELECT * FROM accounts WHERE class_id=? ORDER BY position", (k["id"],))]}
             for k in c.execute("SELECT * FROM account_classes ORDER BY id").fetchall()]
        OPS = [[e["title_ar"], e["prompt_ar"],
                lines(c.execute("SELECT * FROM exercise_lines WHERE exercise_id=? ORDER BY position", (e["id"],)))]
               for e in c.execute("SELECT * FROM exercises ORDER BY id").fetchall()]
        TB = lines(c.execute("SELECT * FROM trial_balance_lines ORDER BY position"))
        Q = [[q["prompt_ar"], json.loads(q["options_json"]), q["correct_index"], q["hint_ar"], q["explanation_ar"]]
             for q in c.execute("SELECT * FROM quiz_questions ORDER BY id")]
        ST = {r["kind"]: json.loads(r["layout_json"]) for r in c.execute("SELECT * FROM statement_layouts")}
    return {"C": C, "OPS": OPS, "TB": TB, "Q": Q, "ST": ST}


def add_attempt(score, total):
    with conn() as c:
        return c.execute("INSERT INTO quiz_attempts(score,total) VALUES(?,?)", (score, total)).lastrowid


def stats():
    with conn() as c:
        r = c.execute("SELECT COUNT(*) n, COALESCE(SUM(score),0) s, COALESCE(SUM(total),0) t FROM quiz_attempts").fetchone()
    return {"attempts": r["n"], "average_percent": round(100 * r["s"] / r["t"], 1) if r["t"] else None}
