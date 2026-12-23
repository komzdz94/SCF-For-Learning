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
        c.execute("BEGIN IMMEDIATE")
        if c.execute("PRAGMA user_version").fetchone()[0] < 1:
            seed(c)
            c.execute("PRAGMA user_version=1")
        # Update only the statement templates in existing local content databases.
        if c.execute("PRAGMA user_version").fetchone()[0] < 2:
            from .seed import DATA
            for kind, layout in json.loads(DATA.read_text("utf-8"))["statements"].items():
                c.execute("INSERT OR REPLACE INTO statement_layouts VALUES(?,?)",
                          (kind, json.dumps(layout, ensure_ascii=False)))
            c.execute("PRAGMA user_version=2")
    if os.getenv("DATABASE_URL"):
        with postgres() as pg:
            # An existing schema only needs a runtime role with DML privileges.
            # Even CREATE TABLE IF NOT EXISTS checks CREATE on the schema.
            if pg.execute("SELECT to_regclass('scf_quiz_attempts')").fetchone()[0] is not None:
                pg.execute("SELECT id, score, total FROM scf_quiz_attempts LIMIT 0")
                return
            pg.execute("""
                CREATE TABLE IF NOT EXISTS scf_quiz_attempts (
                    id BIGSERIAL PRIMARY KEY,
                    score INTEGER NOT NULL,
                    total INTEGER NOT NULL CHECK (total BETWEEN 1 AND 1000),
                    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    legacy_id BIGINT UNIQUE,
                    CHECK (score BETWEEN 0 AND total)
                )
            """)


def postgres():
    import psycopg
    return psycopg.connect(os.environ["DATABASE_URL"], connect_timeout=8)


def import_attempts():
    """One-time, repeatable import from the original SQLite database."""
    with conn() as local, postgres() as pg:
        rows = local.execute("SELECT id, score, total, created_at FROM quiz_attempts")
        with pg.cursor() as cursor:
            cursor.executemany("""
                INSERT INTO scf_quiz_attempts (legacy_id, score, total, created_at)
                VALUES (%s, %s, %s, %s) ON CONFLICT (legacy_id) DO NOTHING
            """, (tuple(row) for row in rows))
            return cursor.rowcount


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
    if os.getenv("DATABASE_URL"):
        with postgres() as pg:
            return pg.execute("INSERT INTO scf_quiz_attempts(score,total) VALUES(%s,%s) RETURNING id",
                              (score, total)).fetchone()[0]
    with conn() as c:
        return c.execute("INSERT INTO quiz_attempts(score,total) VALUES(?,?)", (score, total)).lastrowid


def stats():
    remote = bool(os.getenv("DATABASE_URL"))
    with postgres() if remote else conn() as c:
        table = "scf_quiz_attempts" if remote else "quiz_attempts"
        count, score, total = c.execute(
            f"SELECT COUNT(*), COALESCE(SUM(score),0), COALESCE(SUM(total),0) FROM {table}"
        ).fetchone()
    return {"attempts": count, "average_percent": round(100 * score / total, 1) if total else None}
