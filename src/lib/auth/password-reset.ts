import "server-only";
import { randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { d1Batch, d1Execute, d1Query } from "@/lib/db/d1-client";
import { authDigest, hashPassword } from "./crypto";
import { hour, rateKey } from "./rate-limit";

export const resetCooldownSeconds = 60;
const day = 24 * hour;
const resetTtl = 10 * 60 * 1000;
const maxAttempts = 5;

interface ResetRecord {
  id: string;
  user_id: string | null;
  code_hash: string | null;
  created_at: number;
}

export async function issuePasswordReset(email: string) {
  const now = Date.now();
  const emailKey = authDigest("reset-email", email);
  const id = randomUUID();
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  const cooldownStart = now - resetCooldownSeconds * 1000;
  const [issued] = await d1Batch<ResetRecord>([
    {
      sql: `WITH matching_account AS (
              SELECT user_id FROM user_identities WHERE provider = 'email' AND identifier = ?
            )
            INSERT INTO auth_password_resets (id, email_key, user_id, code_hash, created_at)
            SELECT ?, ?, matching_account.user_id,
              CASE WHEN matching_account.user_id IS NULL THEN NULL ELSE ? END, ?
            FROM (SELECT 1) LEFT JOIN matching_account ON TRUE
            WHERE NOT EXISTS (
              SELECT 1 FROM auth_password_resets
              WHERE (email_key = ? OR user_id = matching_account.user_id) AND created_at > ?
            )
            AND (
              SELECT COUNT(*) FROM auth_password_resets
              WHERE (email_key = ? OR user_id = matching_account.user_id) AND created_at > ?
            ) < 5
            RETURNING id, user_id`,
      params: [email, id, emailKey, authDigest("reset-code", `${id}:${code}`), now,
        emailKey, cooldownStart, emailKey, now - day],
    },
    {
      sql: `UPDATE auth_password_resets SET consumed_by = 'superseded'
            WHERE user_id = (SELECT user_id FROM auth_password_resets WHERE id = ?)
              AND id != ? AND consumed_by IS NULL`,
      params: [id, id],
    },
    { sql: "DELETE FROM auth_password_resets WHERE created_at <= ?", params: [now - day] },
    { sql: "DELETE FROM auth_rate_limits WHERE expires_at <= ?", params: [now] },
  ]);

  const record = issued.results[0];
  if (record) return { id, code: record.user_id ? code : null, retryAfter: 0 };

  const previous = await d1Query<{ created_at: number }>(
    `SELECT created_at FROM auth_password_resets
     WHERE (email_key = ? OR user_id = (
       SELECT user_id FROM user_identities WHERE provider = 'email' AND identifier = ?
     )) AND created_at > ? ORDER BY created_at DESC LIMIT 5`,
    [emailKey, email, now - day],
  );
  const next = Math.max(
    (previous[0]?.created_at ?? cooldownStart) + resetCooldownSeconds * 1000,
    previous.length === 5 ? previous[4].created_at + day : now,
  );
  return { id, code: null, retryAfter: Math.max(1, Math.ceil((next - now) / 1000)) };
}

export async function resetPassword(email: string, code: string, password: string) {
  const [pending] = await d1Query<ResetRecord>(
    `SELECT reset.id, reset.user_id, reset.code_hash, reset.created_at
     FROM auth_password_resets AS reset JOIN user_identities AS identity
       ON identity.user_id = reset.user_id AND identity.provider = 'email' AND identity.identifier = ?
     WHERE reset.email_key = ? AND reset.created_at > ? AND reset.consumed_by IS NULL AND reset.attempts < ?
     ORDER BY reset.created_at DESC LIMIT 1`,
    [email, authDigest("reset-email", email), Date.now() - resetTtl, maxAttempts],
  );
  if (!pending?.user_id || !pending.code_hash) return null;

  const digest = authDigest("reset-code", `${pending.id}:${code}`);
  if (!timingSafeEqual(Buffer.from(digest, "hex"), Buffer.from(pending.code_hash, "hex"))) {
    await d1Execute(
      `UPDATE auth_password_resets SET attempts = attempts + 1
       WHERE id = ? AND consumed_by IS NULL AND attempts < ? AND created_at > ?`,
      [pending.id, maxAttempts, Date.now() - resetTtl],
    );
    return null;
  }

  const newHash = await hashPassword(password);
  const claim = randomUUID();
  const [claimed] = await d1Batch([
    {
      sql: `UPDATE auth_password_resets SET consumed_by = ?
            WHERE id = ? AND code_hash = ? AND consumed_by IS NULL AND attempts < ? AND created_at > ?
              AND EXISTS (
                SELECT 1 FROM user_identities WHERE provider = 'email' AND identifier = ? AND user_id = ?
              )
            RETURNING user_id`,
      params: [claim, pending.id, digest, maxAttempts, Date.now() - resetTtl, email, pending.user_id],
    },
    {
      sql: `UPDATE user_identities SET password_hash = ?
            WHERE provider = 'email' AND user_id = (
              SELECT user_id FROM auth_password_resets WHERE id = ? AND consumed_by = ?
            )`,
      params: [newHash, pending.id, claim],
    },
    {
      sql: `DELETE FROM auth_sessions
            WHERE user_id = (SELECT user_id FROM auth_password_resets WHERE id = ? AND consumed_by = ?)`,
      params: [pending.id, claim],
    },
    {
      sql: `DELETE FROM auth_rate_limits WHERE key = ?
              AND EXISTS (SELECT 1 FROM auth_password_resets WHERE id = ? AND consumed_by = ?)`,
      params: [rateKey("login-email", email), pending.id, claim],
    },
  ]);
  return claimed.results.length ? pending.user_id : null;
}
