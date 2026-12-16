-- Phase 2: Article entity inverted index & fund/ETF disclosure cache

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
