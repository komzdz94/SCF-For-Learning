"""تعبئة القاعدة من data/scf_dz.json. البيانات ملف مستقل عن الكود ليسهل إضافة مدونات أخرى لاحقاً."""
import json
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data" / "scf_dz.json"


def cents(v):
    return round(float(v) * 100)


def seed(c):
    d = json.loads(DATA.read_text("utf-8"))
    for k in d["classes"]:
        c.execute("INSERT INTO account_classes VALUES(?,?,?,?) ON CONFLICT(id) DO NOTHING",
                  (k["id"], k["name_ar"], k["name_fr"], k["color"]))
        for i, a in enumerate(k["accounts"]):
            c.execute("INSERT INTO accounts(code,class_id,parent_code,name_ar,name_fr,description_ar,"
                      "normal_balance_ar,statement_flag,statement_note_ar,position) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET position=excluded.position",
                      (a["code"], k["id"], a.get("parent") or None, a["name_ar"], a["name_fr"],
                       a.get("description_ar", ""), a.get("normal_balance_ar", "غير محدد"),
                       a.get("statement_flag"), a.get("statement_note_ar", ""), i))
    for e in d["exercises"]:
        old = c.execute("SELECT id FROM exercises WHERE title_ar=?", (e["title_ar"],)).fetchone()
        if old:
            eid = old[0]
            c.execute("UPDATE exercises SET prompt_ar=? WHERE id=?", (e["prompt_ar"], eid))
            c.execute("DELETE FROM exercise_lines WHERE exercise_id=?", (eid,))
        else:
            eid = c.execute("INSERT INTO exercises(title_ar,prompt_ar) VALUES(?,?)",
                            (e["title_ar"], e["prompt_ar"])).lastrowid
        for i, l in enumerate(e["lines"]):
            c.execute("INSERT INTO exercise_lines VALUES(?,?,?,?,?)",
                      (eid, i, l["account"], l["side"], cents(l["amount"])))
    for i, l in enumerate(d["trial_balance"]):
        c.execute("INSERT INTO trial_balance_lines VALUES(?,?,?,?) ON CONFLICT(position) DO NOTHING",
                  (i, l["account"], l["side"], cents(l["amount"])))
    for q in d["quiz"]:
        values = (json.dumps(q["options"], ensure_ascii=False), q["correct_index"],
                  q["hint_ar"], q["explanation_ar"], q["prompt_ar"])
        updated = c.execute("UPDATE quiz_questions SET options_json=?,correct_index=?,hint_ar=?,"
                            "explanation_ar=? WHERE prompt_ar=?", values)
        if not updated.rowcount:
            c.execute("INSERT INTO quiz_questions(options_json,correct_index,hint_ar,explanation_ar,prompt_ar) "
                      "VALUES(?,?,?,?,?)", values)
    for kind, layout in d["statements"].items():
        c.execute("INSERT OR REPLACE INTO statement_layouts VALUES(?,?)", (kind, json.dumps(layout, ensure_ascii=False)))
