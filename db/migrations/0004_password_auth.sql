CREATE TABLE IF NOT EXISTS user_identities (
  user_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  identifier TEXT NOT NULL,
  password_hash TEXT,
  PRIMARY KEY (provider, identifier),
  UNIQUE (user_id, provider)
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  session_hash TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expiry ON auth_sessions(expires_at);

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  key TEXT PRIMARY KEY NOT NULL,
  hits INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_auth_rate_limits_expiry ON auth_rate_limits(expires_at);

CREATE TABLE IF NOT EXISTS auth_password_resets (
  id TEXT PRIMARY KEY NOT NULL,
  email_key TEXT NOT NULL,
  user_id TEXT,
  code_hash TEXT,
  created_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  consumed_by TEXT
);

CREATE INDEX IF NOT EXISTS idx_auth_resets_email ON auth_password_resets(email_key, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_auth_resets_user ON auth_password_resets(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_auth_resets_created ON auth_password_resets(created_at);

ALTER TABLE stock_basics_activation_codes ADD COLUMN user_id TEXT;

CREATE INDEX IF NOT EXISTS idx_stock_basics_active_user
  ON stock_basics_activation_codes(user_id)
  WHERE user_id IS NOT NULL AND revoked_at IS NULL;
