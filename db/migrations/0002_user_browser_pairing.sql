CREATE TABLE IF NOT EXISTS user_browser_pairing (
  code_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  claim_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_user_browser_pairing_expiry ON user_browser_pairing(expires_at);
