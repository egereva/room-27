ALTER TABLE room27_gift_invites ADD COLUMN issue_policy TEXT NOT NULL DEFAULT 'per-playthrough'
  CHECK (issue_policy IN ('per-playthrough', 'once'));
