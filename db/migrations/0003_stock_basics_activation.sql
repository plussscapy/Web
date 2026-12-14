CREATE TABLE IF NOT EXISTS stock_basics_activation_codes (
  code_hash TEXT PRIMARY KEY NOT NULL,
  issued_at TEXT NOT NULL DEFAULT (datetime('now')),
  session_hash TEXT,
  redeemed_at TEXT,
  revoked_at TEXT,
  CHECK ((session_hash IS NULL) = (redeemed_at IS NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_stock_basics_active_session
  ON stock_basics_activation_codes(session_hash)
  WHERE session_hash IS NOT NULL AND revoked_at IS NULL;
