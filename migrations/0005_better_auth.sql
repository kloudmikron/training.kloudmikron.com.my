-- Better Auth (decision 0027, supersedes 0007). Additive only: nothing is dropped or rewritten,
-- so reverting the code keeps working against the old sessions / login_codes / rate_limits tables.
-- Better Auth is mapped onto the existing users table, so user ids and all foreign keys stay.
-- Its date fields are ISO text, so they get their own columns; created_at / last_seen_at stay integer ms.
ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN image TEXT;
ALTER TABLE users ADD COLUMN ba_created_at TEXT;
ALTER TABLE users ADD COLUMN updated_at TEXT;
UPDATE users SET
  ba_created_at = strftime('%Y-%m-%dT%H:%M:%fZ', created_at / 1000.0, 'unixepoch'),
  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', last_seen_at / 1000.0, 'unixepoch');

-- Sessions: token holds only a SHA-256 of the cookie token (wrapper in src/worker/better-auth.ts).
-- ip_address and user_agent are always NULL (privacy rule 5).
CREATE TABLE ba_session (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX ba_session_user ON ba_session(user_id);

-- Required by Better Auth's schema; email-code sign-in stores no passwords or provider tokens here.
CREATE TABLE ba_account (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  access_token TEXT,
  refresh_token TEXT,
  id_token TEXT,
  access_token_expires_at TEXT,
  refresh_token_expires_at TEXT,
  scope TEXT,
  password TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX ba_account_user ON ba_account(user_id);

-- Sign-in codes: value holds an HMAC of the code plus the try count, never the code.
CREATE TABLE ba_verification (
  id TEXT PRIMARY KEY,
  identifier TEXT NOT NULL,
  value TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX ba_verification_identifier ON ba_verification(identifier);
