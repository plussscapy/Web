import "server-only";
import { randomUUID } from "node:crypto";
import { createAccountSession, type AccountSession } from "./session";
import { authDigest, hashToken } from "./crypto";
import { rateKey } from "./rate-limit";
import { d1Batch, d1Query, type D1Statement } from "@/lib/db/d1-client";
import { MAX_HISTORY_ITEMS } from "@/lib/reading-history";

export interface PasswordIdentity {
  user_id: string;
  identifier: string;
  password_hash: string;
}

export async function findPasswordIdentity(email: string) {
  const [identity] = await d1Query<PasswordIdentity>(
    "SELECT user_id, identifier, password_hash FROM user_identities WHERE provider = 'email' AND identifier = ?",
    [email],
  );
  return identity;
}

function startSession(userId: string, email: string, passwordHash: string, session: ReturnType<typeof createAccountSession>): D1Statement {
  return {
    sql: `INSERT INTO auth_sessions (session_hash, user_id, expires_at)
          SELECT ?, user_id, ? FROM user_identities
          WHERE provider = 'email' AND user_id = ? AND identifier = ? AND password_hash = ?
          RETURNING user_id`,
    params: [session.sessionHash, session.expiresAt, userId, email, passwordHash],
  };
}

function importGuest(sessionHash: string, guestId: string | null, courseToken: string | null): D1Statement[] {
  const statements: D1Statement[] = [];
  if (guestId) {
    statements.push(
      {
        sql: `INSERT OR IGNORE INTO user_bookmarks (user_id, article_id, created_at)
              SELECT session.user_id, bookmark.article_id, bookmark.created_at
              FROM auth_sessions AS session
              JOIN user_bookmarks AS bookmark ON bookmark.user_id = ?
              WHERE session.session_hash = ?`,
        params: [guestId, sessionHash],
      },
      {
        sql: `INSERT INTO user_reading_history (user_id, article_id, viewed_at)
              SELECT session.user_id, history.article_id, history.viewed_at
              FROM auth_sessions AS session
              JOIN user_reading_history AS history ON history.user_id = ?
              WHERE session.session_hash = ?
              ON CONFLICT(user_id, article_id)
              DO UPDATE SET viewed_at = MAX(user_reading_history.viewed_at, excluded.viewed_at)`,
        params: [guestId, sessionHash],
      },
      {
        sql: `DELETE FROM user_reading_history
              WHERE user_id = (SELECT user_id FROM auth_sessions WHERE session_hash = ?)
                AND article_id NOT IN (
                  SELECT history.article_id FROM user_reading_history AS history
                  JOIN auth_sessions AS session ON session.user_id = history.user_id
                  WHERE session.session_hash = ?
                  ORDER BY history.viewed_at DESC, history.rowid DESC LIMIT ?
                )`,
        params: [sessionHash, sessionHash, MAX_HISTORY_ITEMS],
      },
    );
  }

  if (courseToken) {
    statements.push({
      sql: `UPDATE stock_basics_activation_codes
            SET user_id = (SELECT user_id FROM auth_sessions WHERE session_hash = ?)
            WHERE session_hash = ? AND user_id IS NULL AND revoked_at IS NULL
              AND EXISTS (SELECT 1 FROM auth_sessions WHERE session_hash = ?)`,
      params: [sessionHash, hashToken(courseToken), sessionHash],
    });
  }

  return statements;
}

export async function registerAccount(email: string, passwordHash: string, guestId: string | null, courseToken: string | null) {
  // Account IDs are in a separate namespace from legacy browser cookies.
  const userId = `a_${randomUUID().replace(/-/g, "")}`;
  const session = createAccountSession();
  const [, created] = await d1Batch([
    {
      sql: `INSERT OR IGNORE INTO user_identities (user_id, provider, identifier, password_hash)
            VALUES (?, 'email', ?, ?)`,
      params: [userId, email, passwordHash],
    },
    startSession(userId, email, passwordHash, session),
    {
      sql: `INSERT INTO user_profiles (
                user_id, user_name, avatar_json, theme, market_color, font_size, auto_summary,
                market_board_ids_json, market_watchlist_json, created_at, updated_at
              )
              SELECT session.user_id, guest.user_name, guest.avatar_json, guest.theme, guest.market_color,
                guest.font_size, guest.auto_summary, guest.market_board_ids_json, guest.market_watchlist_json,
                guest.created_at, guest.updated_at
              FROM auth_sessions AS session JOIN user_profiles AS guest ON guest.user_id = ?
              WHERE session.session_hash = ?`,
      params: [guestId, session.sessionHash],
    },
    {
      sql: `INSERT OR IGNORE INTO user_profiles (user_id)
            SELECT user_id FROM auth_sessions WHERE session_hash = ?`,
      params: [session.sessionHash],
    },
    ...importGuest(session.sessionHash, guestId, courseToken),
  ]);
  return created.results.length ? session : null;
}

export async function signIn(identity: PasswordIdentity, guestId: string | null, courseToken: string | null, loginKey: string) {
  const session = createAccountSession();
  const [created] = await d1Batch([
    startSession(identity.user_id, identity.identifier, identity.password_hash, session),
    ...importGuest(session.sessionHash, guestId, courseToken),
    {
      sql: `DELETE FROM auth_rate_limits WHERE key = ?
            AND EXISTS (SELECT 1 FROM auth_sessions WHERE session_hash = ?)`,
      params: [loginKey, session.sessionHash],
    },
    { sql: "DELETE FROM auth_sessions WHERE expires_at <= ?", params: [Date.now()] },
    { sql: "DELETE FROM auth_rate_limits WHERE expires_at <= ?", params: [Date.now()] },
  ]);
  return created.results.length ? session : null;
}

export async function changeEmail(session: AccountSession, currentHash: string, newEmail: string) {
  const now = Date.now();
  const [updated] = await d1Batch([
    {
      sql: `UPDATE OR IGNORE user_identities SET identifier = ?
            WHERE provider = 'email' AND user_id = ? AND password_hash = ? AND identifier = ?
              AND EXISTS (SELECT 1 FROM auth_sessions WHERE session_hash = ? AND expires_at > ?)
            RETURNING user_id`,
      params: [newEmail, session.userId, currentHash, session.email, session.sessionHash, now],
    },
    {
      sql: `UPDATE auth_password_resets SET consumed_by = 'invalidated'
            WHERE user_id = ? AND consumed_by IS NULL AND changes() > 0`,
      params: [session.userId],
    },
  ]);
  return updated.results.length > 0;
}

export async function changePassword(session: AccountSession, currentHash: string, newHash: string) {
  const [updated] = await d1Batch([
    {
      sql: `UPDATE user_identities SET password_hash = ?
            WHERE provider = 'email' AND user_id = ? AND password_hash = ? AND identifier = ?
              AND EXISTS (SELECT 1 FROM auth_sessions WHERE session_hash = ? AND expires_at > ?)
            RETURNING user_id`,
      params: [newHash, session.userId, currentHash, session.email, session.sessionHash, Date.now()],
    },
    {
      sql: `DELETE FROM auth_sessions WHERE user_id = ? AND session_hash != ? AND changes() > 0`,
      params: [session.userId, session.sessionHash],
    },
    {
      sql: `UPDATE auth_password_resets SET consumed_by = 'invalidated' WHERE user_id = ? AND consumed_by IS NULL
              AND EXISTS (SELECT 1 FROM user_identities WHERE user_id = ? AND provider = 'email' AND password_hash = ?)`,
      params: [session.userId, session.userId, newHash],
    },
  ]);
  return updated.results.length > 0;
}

export async function deleteAccount(session: AccountSession, currentHash: string) {
  // The account ID is never reused. Every cleanup statement is guarded by its absence
  // after the credential and active session are checked inside this transaction.
  const deletedAccount = `user_id = ? AND NOT EXISTS (
    SELECT 1 FROM user_identities WHERE user_id = ?
  )`;
  const accountParams = [session.userId, session.userId];
  const [deleted] = await d1Batch([
    {
      sql: `DELETE FROM user_identities
            WHERE user_id = (
              SELECT identity.user_id FROM user_identities AS identity
              JOIN auth_sessions AS session ON session.user_id = identity.user_id
              WHERE identity.provider = 'email' AND identity.user_id = ?
                AND identity.identifier = ? AND identity.password_hash = ?
                AND session.session_hash = ? AND session.expires_at > ?
            )
            RETURNING user_id`,
      params: [session.userId, session.email, currentHash, session.sessionHash, Date.now()],
    },
    {
      sql: `UPDATE articles SET bookmark_count = (
              SELECT COUNT(*) FROM user_bookmarks
              WHERE article_id = articles.id AND user_id != ?
            )
            WHERE id IN (SELECT article_id FROM user_bookmarks WHERE ${deletedAccount})`,
      params: [session.userId, ...accountParams],
    },
    {
      sql: `UPDATE stock_basics_activation_codes
            SET user_id = NULL, session_hash = code_hash, revoked_at = COALESCE(revoked_at, datetime('now'))
            WHERE ${deletedAccount}`,
      params: accountParams,
    },
    {
      sql: `DELETE FROM auth_password_resets
            WHERE user_id IS NULL AND email_key = ?
              AND NOT EXISTS (SELECT 1 FROM user_identities WHERE user_id = ?)`,
      params: [authDigest("reset-email", session.email), session.userId],
    },
    {
      sql: `DELETE FROM auth_rate_limits WHERE key IN (?, ?)
              AND NOT EXISTS (SELECT 1 FROM user_identities WHERE user_id = ?)`,
      params: [rateKey("login-email", session.email), rateKey("account-update", session.userId), session.userId],
    },
    ...["user_bookmarks", "user_reading_history", "user_profiles", "auth_password_resets", "auth_sessions"].map((table) => ({
      sql: `DELETE FROM ${table} WHERE ${deletedAccount}`,
      params: accountParams,
    })),
  ]);
  return deleted.results.length > 0;
}
