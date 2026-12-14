import "server-only";
import type { AccountSession } from "@/lib/auth/session";
import { d1Batch, d1Query } from "@/lib/db/d1-client";
import type { StockBasicsLesson } from "./catalog";

export async function getStockBasicsReadSlugs(userId: string): Promise<string[]> {
  try {
    const rows = await d1Query<{ slug: string }>(
      "SELECT slug FROM stock_basics_read_lessons WHERE user_id = ? ORDER BY slug",
      [userId],
    );
    return rows.map(({ slug }) => slug);
  } catch {
    console.error("[stock-basics] Failed to load reading progress");
    return [];
  }
}

export async function markStockBasicsLessonRead(
  account: AccountSession,
  slug: StockBasicsLesson["slug"],
): Promise<boolean> {
  try {
    // Recheck the session in the same transaction to handle logout or account deletion during a read.
    const [, saved] = await d1Batch<{ saved: number }>([
      {
        sql: `INSERT INTO stock_basics_read_lessons (user_id, slug)
              SELECT session.user_id, ? FROM auth_sessions AS session
              JOIN user_identities AS identity
                ON identity.user_id = session.user_id AND identity.provider = 'email'
              WHERE session.session_hash = ? AND session.user_id = ? AND session.expires_at > ?
              ON CONFLICT(user_id, slug) DO NOTHING`,
        params: [slug, account.sessionHash, account.userId, Date.now()],
      },
      {
        sql: "SELECT 1 AS saved FROM stock_basics_read_lessons WHERE user_id = ? AND slug = ?",
        params: [account.userId, slug],
      },
    ]);
    return saved.results.length > 0;
  } catch {
    console.error("[stock-basics] Failed to save reading progress");
    return false;
  }
}
