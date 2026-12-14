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
