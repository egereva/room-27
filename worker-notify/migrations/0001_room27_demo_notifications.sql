CREATE TABLE IF NOT EXISTS room27_demo_notifications (
  playthrough_id TEXT NOT NULL PRIMARY KEY,
  confirmed_at INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('sending', 'sent', 'rejected', 'uncertain')),
  finished_at INTEGER,
  telegram_message_id INTEGER,
  telegram_error_code INTEGER
);

CREATE TABLE IF NOT EXISTS room27_demo_rate_limit (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  minute INTEGER NOT NULL,
  requests INTEGER NOT NULL CHECK (requests > 0)
);
