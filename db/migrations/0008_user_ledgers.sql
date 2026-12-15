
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
