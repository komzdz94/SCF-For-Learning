-- مخطط SCF التعليمي. المبالغ أعداد صحيحة بالسنتيم (amount_cents) لتفادي أخطاء الفاصلة العائمة.
CREATE TABLE IF NOT EXISTS account_classes(
  id INTEGER PRIMARY KEY,
  name_ar TEXT NOT NULL, name_fr TEXT NOT NULL, color TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS accounts(
  code TEXT PRIMARY KEY,
  class_id INTEGER NOT NULL REFERENCES account_classes(id),
  parent_code TEXT REFERENCES accounts(code),
  name_ar TEXT NOT NULL, name_fr TEXT NOT NULL,
  description_ar TEXT NOT NULL DEFAULT '',
  normal_balance_ar TEXT NOT NULL DEFAULT 'غير محدد',
  statement_flag TEXT CHECK(statement_flag IS NULL OR statement_flag IN ('a','p','r','pr','ap')),
  statement_note_ar TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL,
  reviewed INTEGER NOT NULL DEFAULT 0 CHECK(reviewed IN (0,1)));
CREATE INDEX IF NOT EXISTS idx_accounts_class ON accounts(class_id, position);
CREATE TABLE IF NOT EXISTS exercises(
  id INTEGER PRIMARY KEY, title_ar TEXT NOT NULL, prompt_ar TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS exercise_lines(
  exercise_id INTEGER NOT NULL REFERENCES exercises(id),
  position INTEGER NOT NULL,
  account_code TEXT NOT NULL REFERENCES accounts(code),
  side TEXT NOT NULL CHECK(side IN ('d','c')),
  amount_cents INTEGER NOT NULL CHECK(amount_cents >= 0),
  PRIMARY KEY(exercise_id, position));
CREATE TABLE IF NOT EXISTS trial_balance_lines(
  position INTEGER PRIMARY KEY,
  account_code TEXT NOT NULL REFERENCES accounts(code),
  side TEXT NOT NULL CHECK(side IN ('d','c')),
  amount_cents INTEGER NOT NULL CHECK(amount_cents >= 0));
CREATE TABLE IF NOT EXISTS quiz_questions(
  id INTEGER PRIMARY KEY,
  prompt_ar TEXT NOT NULL, options_json TEXT NOT NULL,
  correct_index INTEGER NOT NULL, hint_ar TEXT NOT NULL, explanation_ar TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS quiz_attempts(
  id INTEGER PRIMARY KEY,
  score INTEGER NOT NULL CHECK(score >= 0),
  total INTEGER NOT NULL CHECK(total > 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  CHECK(score <= total));
CREATE TABLE IF NOT EXISTS statement_layouts(
  kind TEXT PRIMARY KEY CHECK(kind IN ('bilan_actif','bilan_passif','tcr','group_accounts','source')),
  layout_json TEXT NOT NULL);
