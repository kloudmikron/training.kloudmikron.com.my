-- Exam simulator (plan D5, D17, decision 0014). Rows belong to one user and go when the
-- account is deleted (ON DELETE CASCADE, plus explicit deletes in the API).

-- One row per attempt. `ends_at` is the server-held deadline (null for an untimed drill).
-- question_ids and option_orders are JSON, fixed when the attempt starts.
-- status: active | submitted | abandoned. Results are stored at submit so later content
-- changes never change a past score.
CREATE TABLE exam_attempts (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  exam TEXT NOT NULL,
  mode TEXT NOT NULL,
  domain TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  question_ids TEXT NOT NULL,
  option_orders TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  ends_at INTEGER,
  submitted_at INTEGER,
  auto_submitted INTEGER NOT NULL DEFAULT 0,
  correct INTEGER,
  total INTEGER NOT NULL,
  scaled INTEGER,
  results TEXT,
  PRIMARY KEY (user_id, id)
);
-- D17: one unfinished attempt per exam and mode per user.
CREATE UNIQUE INDEX exam_attempts_one_active ON exam_attempts(user_id, exam, mode) WHERE status = 'active';
CREATE INDEX exam_attempts_due ON exam_attempts(status, ends_at);
CREATE INDEX exam_attempts_user_time ON exam_attempts(user_id, started_at);

-- Autosaved answers. `selected` is a JSON array of option ids; time_ms adds up time on the question.
CREATE TABLE exam_answers (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attempt_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  selected TEXT NOT NULL DEFAULT '[]',
  flagged INTEGER NOT NULL DEFAULT 0,
  time_ms INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, attempt_id, question_id)
);
