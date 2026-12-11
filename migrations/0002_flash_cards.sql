-- Phase 3: flash cards with FSRS (plan D11, D18). All rows belong to one user and go
-- when the account is deleted (ON DELETE CASCADE, plus explicit deletes in the API).

-- Per-user study settings.
CREATE TABLE user_settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  new_per_day INTEGER NOT NULL DEFAULT 20,
  time_zone TEXT NOT NULL DEFAULT 'Asia/Kuala_Lumpur',
  updated_at INTEGER NOT NULL
);

-- FSRS state per card the user has seen. `due` and `state` are columns for queries;
-- the full ts-fsrs card is kept as JSON so the scheduler can resume exactly.
CREATE TABLE card_states (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  card_id TEXT NOT NULL,
  due INTEGER NOT NULL,
  state INTEGER NOT NULL,
  stability REAL NOT NULL,
  reps INTEGER NOT NULL,
  lapses INTEGER NOT NULL,
  fsrs TEXT NOT NULL,
  suspended INTEGER NOT NULL DEFAULT 0,
  first_reviewed_at INTEGER,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, card_id)
);
CREATE INDEX card_states_due ON card_states(user_id, due);

-- Append-only review log (D18): never updated, used for stats and FSRS replays.
CREATE TABLE reviews (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  card_id TEXT NOT NULL,
  rating INTEGER NOT NULL,
  state_before INTEGER NOT NULL,
  reviewed_at INTEGER NOT NULL,
  elapsed_ms INTEGER
);
CREATE INDEX reviews_user_time ON reviews(user_id, reviewed_at);

-- The one active flash-card session per user (plan: owner requirement). The primary key
-- on user_id enforces "one per user"; starting a new session replaces the row.
CREATE TABLE card_sessions (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  deck TEXT NOT NULL,
  queue TEXT NOT NULL,
  total INTEGER NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
