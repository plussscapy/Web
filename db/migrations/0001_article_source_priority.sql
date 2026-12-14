ALTER TABLE articles ADD COLUMN source_priority INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_user_history_recent_articles
  ON user_reading_history(viewed_at DESC, article_id);
