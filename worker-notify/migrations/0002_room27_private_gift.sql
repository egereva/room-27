CREATE TABLE IF NOT EXISTS room27_gift_invites (
  id TEXT NOT NULL PRIMARY KEY,
  token_sha256 TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER
);

CREATE TABLE IF NOT EXISTS room27_gift_sessions (
  token_sha256 TEXT NOT NULL PRIMARY KEY,
  invite_id TEXT NOT NULL REFERENCES room27_gift_invites(id),
  invite_sha256 TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS room27_gift_sessions_by_invite
ON room27_gift_sessions (invite_id, expires_at);

CREATE TABLE IF NOT EXISTS room27_gift_rate_limit (
  invite_id TEXT NOT NULL REFERENCES room27_gift_invites(id),
  action TEXT NOT NULL,
  minute INTEGER NOT NULL,
  requests INTEGER NOT NULL CHECK (requests > 0),
  PRIMARY KEY (invite_id, action)
);

CREATE TABLE IF NOT EXISTS room27_gift_issues (
  playthrough_id TEXT NOT NULL PRIMARY KEY,
  invite_id TEXT NOT NULL REFERENCES room27_gift_invites(id),
  issue_key TEXT NOT NULL,
  issued_at INTEGER NOT NULL,
  confirmed_at INTEGER,
  status TEXT CHECK (status IN ('sending', 'sent', 'rejected', 'uncertain')),
  finished_at INTEGER,
  telegram_message_id INTEGER,
  telegram_error_code INTEGER,
  UNIQUE (invite_id, issue_key)
);
