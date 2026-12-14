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
