-- Match the crawler's two-day window including timestamps with offsets.
CREATE INDEX IF NOT EXISTS idx_articles_editorial_time
ON articles(julianday(published_at));

-- Only the current lead and secondary stories need to be reset each run.
CREATE INDEX IF NOT EXISTS idx_articles_active_focus
ON articles(id) WHERE is_lead <> 0 OR is_secondary_focus <> 0;
