import pytest
from fastapi.testclient import TestClient

from app import db
from app.main import app
import json
from pathlib import Path

N_ACCOUNTS = sum(len(k["accounts"]) for k in json.loads(
    (Path(__file__).resolve().parent.parent / "data" / "scf_dz.json").read_text("utf-8"))["classes"])


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("SCF_DB", str(tmp_path / "t.db"))
    with TestClient(app) as c:
        yield c


def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_content_shapes(client):
    d = client.get("/api/content").json()
    assert len(d["C"]) == 7 and sum(len(k["a"]) for k in d["C"]) == N_ACCOUNTS
    assert len(d["OPS"]) == 3 and len(d["Q"]) >= 25
    assert all(len(a) == 8 for k in d["C"] for a in k["a"])


def test_seed_data_is_balanced(client):
    """ميزان المراجعة وكل تمرين يجب أن يتوازن بالسنتيم."""
    with db.conn() as c:
        for sql in ("SELECT side, SUM(amount_cents) s FROM trial_balance_lines GROUP BY side",
                    "SELECT exercise_id, side, SUM(amount_cents) s FROM exercise_lines GROUP BY exercise_id, side"):
            rows = c.execute(sql).fetchall()
            by = {}
            for r in rows:
                by.setdefault(r["exercise_id"] if "exercise_id" in r.keys() else 0, {})[r["side"]] = r["s"]
            assert all(v["d"] == v["c"] for v in by.values())


def test_init_is_idempotent(client):
    db.init()
    with db.conn() as c:
        assert c.execute("SELECT COUNT(*) FROM accounts").fetchone()[0] == N_ACCOUNTS


def test_attempts_and_stats(client):
    assert client.get("/api/stats").json() == {"attempts": 0, "average_percent": None}
    assert client.post("/api/attempts", json={"score": 4, "total": 5}).status_code == 201
    assert client.post("/api/attempts", json={"score": 5, "total": 5}).status_code == 201
    assert client.get("/api/stats").json() == {"attempts": 2, "average_percent": 90.0}


@pytest.mark.parametrize("body", [{"score": 6, "total": 5}, {"score": -1, "total": 5}, {"score": 0, "total": 0}])
def test_invalid_attempts_rejected(client, body):
    assert client.post("/api/attempts", json=body).status_code == 422


def test_index_served(client):
    r = client.get("/")
    assert r.status_code == 200 and "/api/content" in r.text


def test_statement_layouts_served(client):
    st = client.get("/api/content").json()["ST"]
    assert set(st) == {"bilan_actif", "bilan_passif", "tcr", "group_accounts", "source"}
    assert st["source"]["verified_against_official_text"] is False
    assert st["bilan_actif"]["lines"][-1]["id"] == "a_total"


def test_engine_module_served(client):
    r = client.get("/static/statements.js")
    assert r.status_code == 200 and "buildStatements" in r.text


def test_chart_hierarchy_and_fields(client):
    d = client.get("/api/content").json()
    codes = {a[0] for k in d["C"] for a in k["a"]}
    assert all(len(a) == 8 for k in d["C"] for a in k["a"])
    assert all(a[7] == "" or a[7] in codes for k in d["C"] for a in k["a"])
    assert all(a[0].startswith(str(k["n"])) for k in d["C"] for a in k["a"])
    assert {"2803", "419", "686", "786", "695"} <= codes


def test_logo_served(client):
    r = client.get("/static/scf-logo.png")
    assert r.status_code == 200 and r.headers["content-type"] == "image/png" and r.content[:4] == b"\x89PNG"


def test_security_and_cache_headers(client):
    r = client.get("/")
    assert r.headers["cache-control"] == "no-cache" and "frame-ancestors 'none'" in r.headers["content-security-policy"]
    assert r.headers["x-content-type-options"] == "nosniff"
    assert client.head("/").status_code == 200


def test_attempt_total_is_bounded(client):
    assert client.post("/api/attempts", json={"score": 1, "total": 5000}).status_code == 422


def test_every_account_has_explanation_and_balance(client):
    d = client.get("/api/content").json()
    rows = [a for k in d["C"] for a in k["a"]]
    assert all(a[3].strip() for a in rows), [a[0] for a in rows if not a[3].strip()]
    assert all(a[4] and a[4] != "غير محدد" for a in rows), [a[0] for a in rows if a[4] in ("", "غير محدد")]
    assert {"1061", "110", "4457", "530", "6811"} <= {a[0] for a in rows}


def test_amounts_in_exercise_text_use_two_decimals(client):
    import re
    prompts = " ".join(o[1] for o in client.get("/api/content").json()["OPS"])
    assert not re.search(r"\d,\d{3}(?!\.\d{2})", prompts)


def test_quiz_questions_are_well_formed(client):
    qs = client.get("/api/content").json()["Q"]
    for prompt, options, correct, hint, why in qs:
        assert 2 <= len(options) <= 4 and len(set(options)) == len(options) and 0 <= correct < len(options)
        assert prompt.strip() and hint.strip() and why.strip()


def test_subaccount_notes_removed(client):
    rows = {a[0]: a for k in client.get("/api/content").json()["C"] for a in k["a"]}
    assert all("ملحق الدليل" not in rows[c][3] for c in ("1061", "110", "4457", "530", "6811"))
