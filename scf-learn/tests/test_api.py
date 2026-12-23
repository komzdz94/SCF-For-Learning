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
    monkeypatch.delenv("DATABASE_URL", raising=False)
    app.middleware_stack = None  # One fresh per-process rate limiter for each test.
    monkeypatch.setenv("SCF_DB", str(tmp_path / "t.db"))
    with TestClient(app) as c:
        yield c


def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_content_shapes(client):
    d = client.get("/api/content").json()
    assert len(d["C"]) == 7 and sum(len(k["a"]) for k in d["C"]) == N_ACCOUNTS
    assert len(d["OPS"]) == 8 and len(d["Q"]) >= 25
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
    assert r.status_code == 200 and "/static/app.js" in r.text
    assert "/api/content" in client.get("/static/app.js").text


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

def test_review_content(client):
    data = client.get("/api/content").json()
    accounts = {a[0]:a for k in data["C"] for a in k["a"]}
    for code, parent, balance in [("4456", "445", "مدين"), ("119", "11", "مدين"),
                                  ("120", "12", "دائن"), ("129", "12", "مدين")]:
        assert accounts[code][7] == parent and accounts[code][4] == balance
    assert data["OPS"][0][2] == [["411", "d", 100000], ["700", "c", 100000]]
    assert any(["4456", "d", 9500] in op[2] for op in data["OPS"])
    assert all(code in accounts for op in data["OPS"] for code, _, _ in op[2])


def test_upgrade_keeps_attempts(client):
    db.add_attempt(1, 2)
    with db.conn() as c:
        c.execute("PRAGMA user_version=0")
        c.execute("UPDATE accounts SET reviewed=1 WHERE code='411'")
        c.execute("DELETE FROM accounts WHERE code='119'")
    db.init()
    assert db.stats() == {"attempts": 1, "average_percent": 50}
    assert len(db.content()["OPS"]) == 8
    with db.conn() as c:
        assert c.execute("SELECT reviewed FROM accounts WHERE code='411'").fetchone()[0]
        assert c.execute("SELECT count(*) FROM accounts WHERE code='119'").fetchone()[0] == 1


def test_upgrade_statement_templates(client):
    db.add_attempt(1, 2)
    with db.conn() as c:
        c.execute("PRAGMA user_version=1")
        c.execute("UPDATE statement_layouts SET layout_json='{}' WHERE kind='bilan_actif'")
    db.init()
    assert db.stats() == {"attempts": 1, "average_percent": 50}
    assert any(row["id"] == "a_deferred_tax" for row in db.content()["ST"]["bilan_actif"]["lines"])


def test_documentation_and_security(client):
    from app.main import DEV
    for url in ("/docs", "/redoc", "/openapi.json"):
        assert client.get(url).status_code == (200 if DEV else 404)
    r = client.get("/")
    assert "script-src 'self';" in r.headers["content-security-policy"]
    assert "max-age=31536000" in r.headers["strict-transport-security"]
    assert "geolocation=()" in r.headers["permissions-policy"]
    assert "<script>" not in r.text
    assert all("aria-label=" in b.split(">")[0] for b in r.text.split("<nav ")[1].split("</nav>")[0].split("<button ")[1:])


def test_robots_and_about(client):
    from xml.etree.ElementTree import fromstring
    assert "/sitemap.xml" in client.get("/robots.txt").text
    assert len(fromstring(client.get("/sitemap.xml").text)) == 2
    assert "#/simulator" in client.get("/about").text
    assert 'property="og:description"' in client.get("/").text


def test_size_and_types(client):
    for body in (b"x"*1025, iter([b"x"*512, b"x"*513])):
        r=client.post("/api/attempts", content=body, headers={"Content-Type":"application/json"})
        assert r.status_code == 413
    for score in (True, "2", 1.5):
        assert client.post("/api/attempts",json={"score":score,"total":2}).status_code == 422
    assert db.stats()["attempts"] == 0


def test_attempt_limit_and_expiry(client, monkeypatch):
    time = [0]
    monkeypatch.setattr("app.limits.monotonic", lambda: time[0])
    def submit(i):
        return client.post("/api/attempts", json={"score":1,"total":2},
                           headers={"CF-Connecting-IP":f"192.0.2.{i}"})
    assert all(submit(i).status_code == 201 for i in range(10))
    r = submit(11)
    assert r.status_code == 429 and r.headers["retry-after"] == "60"
    time[0]=60
    assert submit(12).status_code == 201
    assert db.stats()["attempts"] == 11


def test_offline_is_current():
    from app.build_offline import build
    html = build()
    assert html == (db.ROOT / "scf-learn-offline.html").read_text("utf-8")
    assert "<script src=" not in html and "window.SCF_DATA=" in html


def test_postgres_routing_and_import(client, monkeypatch):
    """Verify routing and parameters without connecting to any external database."""
    from unittest.mock import MagicMock
    db.add_attempt(2, 5)
    pg = MagicMock()
    monkeypatch.setattr(db, "postgres", lambda: pg)
    monkeypatch.setenv("DATABASE_URL", "postgresql://example.invalid/scf")
    connection = pg.__enter__.return_value
    connection.execute.return_value.fetchone.return_value = (None,)
    db.init()
    assert "CREATE TABLE IF NOT EXISTS scf_quiz_attempts" in connection.execute.call_args.args[0]
    connection.execute.reset_mock()
    connection.execute.return_value.fetchone.return_value = ("scf_quiz_attempts",)
    db.init()
    assert all(call.args[0].startswith("SELECT") for call in connection.execute.call_args_list)
    cursor = connection.cursor.return_value.__enter__.return_value
    cursor.rowcount = 1
    source = []
    cursor.executemany.side_effect = lambda sql, rows: source.extend(rows)
    assert db.import_attempts() == 1
    sql = cursor.executemany.call_args.args[0]
    assert "ON CONFLICT (legacy_id) DO NOTHING" in sql
    assert [r[:3] for r in source] == [(1, 2, 5)]
    connection.execute.return_value.fetchone.return_value = (24,)
    assert db.add_attempt(3, 4) == 24
    assert connection.execute.call_args.args[1] == (3, 4)
    connection.execute.return_value.fetchone.return_value = (2, 5, 9)
    assert db.stats() == {"attempts": 2, "average_percent": 55.6}
    monkeypatch.delenv("DATABASE_URL")
    assert db.stats() == {"attempts": 1, "average_percent": 40.0}
