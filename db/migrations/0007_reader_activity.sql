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

UPDATE articles SET bookmark_count = (SELECT COUNT(*) FROM user_bookmarks WHERE article_id = articles.id)
WHERE bookmark_count <> (SELECT COUNT(*) FROM user_bookmarks WHERE article_id = articles.id);
