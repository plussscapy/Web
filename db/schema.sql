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

CREATE TABLE IF NOT EXISTS user_profiles (
  user_id TEXT PRIMARY KEY,
  user_name TEXT NOT NULL DEFAULT '读者',
  avatar_json TEXT NOT NULL DEFAULT '{"type":"preset","presetId":"cobalt"}',
  theme TEXT NOT NULL DEFAULT 'light',
  market_color TEXT NOT NULL DEFAULT 'cn',
  font_size TEXT NOT NULL DEFAULT 'normal',
  auto_summary INTEGER NOT NULL DEFAULT 1,
  disabled_sources_json TEXT NOT NULL DEFAULT '[]',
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
