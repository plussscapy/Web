-- Cloudflare D1 (SQLite) Schema for 股市资讯 (ai-news)
-- Database: ai-news-db (30ba4c96-f84f-4e2b-90fa-bc6df33ef745)

CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  tier TEXT NOT NULL CHECK(tier IN ('primary', 'media')),
  market TEXT NOT NULL,
  ingest_type TEXT NOT NULL,
  homepage_url TEXT NOT NULL,
  description TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS articles (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT,
  channel TEXT NOT NULL,
  source_id TEXT NOT NULL REFERENCES sources(id),
  source_name TEXT NOT NULL,
  source_tier TEXT NOT NULL CHECK(source_tier IN ('primary', 'media')),
  sentiment TEXT CHECK(sentiment IN ('bullish', 'bearish')),
  filing_type TEXT,
  source_url TEXT NOT NULL,
  published_at TEXT NOT NULL,
  published_label TEXT NOT NULL,
  read_time TEXT NOT NULL,
  bookmark_count INTEGER NOT NULL DEFAULT 0,
  source_priority INTEGER NOT NULL DEFAULT 0,
  is_lead INTEGER NOT NULL DEFAULT 0,
  is_secondary_focus INTEGER NOT NULL DEFAULT 0,
  excerpt TEXT NOT NULL,
  key_points_json TEXT NOT NULL,
  paragraphs_json TEXT NOT NULL,
  cover_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_articles_published_at ON articles(published_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_channel_published ON articles(channel, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_source_id ON articles(source_id);

-- Match the crawler's two-day window including timestamps with offsets.
CREATE INDEX IF NOT EXISTS idx_articles_editorial_time
ON articles(julianday(published_at));

-- Only the current lead and secondary stories need to be reset each run.
CREATE INDEX IF NOT EXISTS idx_articles_active_focus
ON articles(id) WHERE is_lead <> 0 OR is_secondary_focus <> 0;

CREATE TABLE IF NOT EXISTS user_profiles (
  user_id TEXT PRIMARY KEY,
  user_name TEXT NOT NULL DEFAULT '读者',
  avatar_json TEXT NOT NULL DEFAULT '{"type":"preset","presetId":"cobalt"}',
  theme TEXT NOT NULL DEFAULT 'light',
  market_color TEXT NOT NULL DEFAULT 'cn',
  font_size TEXT NOT NULL DEFAULT 'normal',
  auto_summary INTEGER NOT NULL DEFAULT 1,
  market_board_ids_json TEXT NOT NULL DEFAULT '[]',
  market_watchlist_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_bookmarks (
  user_id TEXT NOT NULL,
  article_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, article_id)
);

CREATE INDEX IF NOT EXISTS idx_user_bookmarks_user_created ON user_bookmarks(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS user_reading_history (
  user_id TEXT NOT NULL,
  article_id TEXT NOT NULL,
  viewed_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, article_id)
);

CREATE INDEX IF NOT EXISTS idx_user_history_user_viewed ON user_reading_history(user_id, viewed_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_history_recent_articles ON user_reading_history(viewed_at DESC, article_id);

CREATE TABLE IF NOT EXISTS user_browser_pairing (
  code_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  claim_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_user_browser_pairing_expiry ON user_browser_pairing(expires_at);

CREATE TABLE IF NOT EXISTS stock_basics_activation_codes (
  code_hash TEXT PRIMARY KEY NOT NULL,
  issued_at TEXT NOT NULL DEFAULT (datetime('now')),
  session_hash TEXT,
  user_id TEXT,
  redeemed_at TEXT,
  revoked_at TEXT,
  CHECK ((session_hash IS NULL) = (redeemed_at IS NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_stock_basics_active_session
  ON stock_basics_activation_codes(session_hash)
  WHERE session_hash IS NOT NULL AND revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS market_snapshots (
  snapshot_key TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'cf-crawler',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ingest_runs (
  id TEXT PRIMARY KEY,
  job_type TEXT NOT NULL,
  source_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('ok', 'partial', 'error', 'skipped')),
  fetched_count INTEGER NOT NULL DEFAULT 0,
  written_count INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  started_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_ingest_runs_started ON ingest_runs(started_at DESC);
CREATE INDEX IF NOT EXISTS idx_ingest_runs_job_source ON ingest_runs(job_type, source_id, started_at DESC);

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

CREATE INDEX IF NOT EXISTS idx_stock_basics_active_user
  ON stock_basics_activation_codes(user_id)
  WHERE user_id IS NOT NULL AND revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_user_bookmarks_article ON user_bookmarks(article_id);

-- An in-flight request may have resolved the session before the account was deleted.
CREATE TRIGGER IF NOT EXISTS user_profiles_require_account
BEFORE INSERT ON user_profiles
WHEN NEW.user_id GLOB 'a_*'
 AND NOT EXISTS (SELECT 1 FROM user_identities WHERE user_id = NEW.user_id)
BEGIN
  SELECT RAISE(ABORT, 'Account is inactive');
END;

CREATE TRIGGER IF NOT EXISTS user_bookmarks_require_account
BEFORE INSERT ON user_bookmarks
WHEN NEW.user_id GLOB 'a_*'
 AND NOT EXISTS (SELECT 1 FROM user_identities WHERE user_id = NEW.user_id)
BEGIN
  SELECT RAISE(ABORT, 'Account is inactive');
END;

CREATE TRIGGER IF NOT EXISTS user_reading_history_require_account
BEFORE INSERT ON user_reading_history
WHEN NEW.user_id GLOB 'a_*'
 AND NOT EXISTS (SELECT 1 FROM user_identities WHERE user_id = NEW.user_id)
BEGIN
  SELECT RAISE(ABORT, 'Account is inactive');
END;

CREATE TABLE IF NOT EXISTS stock_basics_read_lessons (
  user_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  PRIMARY KEY (user_id, slug)
);

CREATE TRIGGER IF NOT EXISTS stock_basics_delete_read_lessons
AFTER DELETE ON user_identities
WHEN OLD.provider = 'email'
BEGIN
  DELETE FROM stock_basics_read_lessons WHERE user_id = OLD.user_id;
END;

-- Match the default feed ordering, including timestamps with timezone offsets.
CREATE INDEX IF NOT EXISTS idx_articles_feed_order
ON articles(is_lead DESC, is_secondary_focus DESC, julianday(published_at) DESC, id DESC);

-- Cover all write paths, including clear, restore, guest import and account deletion.
CREATE TRIGGER IF NOT EXISTS bookmark_count_insert AFTER INSERT ON user_bookmarks
BEGIN
  UPDATE articles SET bookmark_count = (SELECT COUNT(*) FROM user_bookmarks WHERE article_id = NEW.article_id)
  WHERE id = NEW.article_id;
END;

CREATE TRIGGER IF NOT EXISTS bookmark_count_delete AFTER DELETE ON user_bookmarks
BEGIN
  UPDATE articles SET bookmark_count = (SELECT COUNT(*) FROM user_bookmarks WHERE article_id = OLD.article_id)
  WHERE id = OLD.article_id;
END;

CREATE TABLE IF NOT EXISTS user_ledgers (
  user_id TEXT PRIMARY KEY NOT NULL,
  revision INTEGER NOT NULL,
  book TEXT NOT NULL
);

CREATE TRIGGER IF NOT EXISTS ledger_account_removed
AFTER DELETE ON user_identities
WHEN NOT EXISTS (SELECT 1 FROM user_identities WHERE user_id = OLD.user_id)
BEGIN
  DELETE FROM user_ledgers WHERE user_id = OLD.user_id;
END;

CREATE TABLE IF NOT EXISTS article_entities (
  article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL CHECK(entity_type IN ('symbol', 'theme', 'market')),
  entity_key TEXT NOT NULL,
  match_source TEXT NOT NULL DEFAULT 'rule',
  PRIMARY KEY (article_id, entity_type, entity_key)
);

CREATE INDEX IF NOT EXISTS idx_article_entities_key
  ON article_entities(entity_key, article_id);

CREATE TRIGGER IF NOT EXISTS article_entities_cleanup
AFTER DELETE ON articles
BEGIN
  DELETE FROM article_entities WHERE article_id = OLD.id;
END;

CREATE TABLE IF NOT EXISTS fund_disclosures (
  fund_code TEXT PRIMARY KEY NOT NULL,
  report_date TEXT NOT NULL,
  source TEXT NOT NULL,
  holdings_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
