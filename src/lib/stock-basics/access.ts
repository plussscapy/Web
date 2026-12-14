import "server-only";
import { randomBytes } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import { hashToken } from "@/lib/auth/crypto";
import type { AccountSession } from "@/lib/auth/session";
import { d1Batch, d1Query } from "@/lib/db/d1-client";

const isProduction = process.env.NODE_ENV === "production";
const cookieName = isProduction ? "__Host-stock_basics" : "stock_basics";
const tokenPattern = /^[a-f0-9]{64}$/;
const cookieOptions = { httpOnly: true, secure: isProduction, sameSite: "lax", path: "/" } as const;

export function getStockBasicsSession(request: NextRequest) {
  const token = request.cookies.get(cookieName)?.value;
  return token && tokenPattern.test(token) ? token : null;
}

export function clearStockBasicsSession(response: NextResponse) {
  response.cookies.set(cookieName, "", { ...cookieOptions, maxAge: 0 });
  return response;
}

export function normalizeActivationCode(input: unknown) {
  if (typeof input !== "string" || input.length > 100) return null;
  const code = input.replace(/[-\s]/g, "").toLowerCase();
  return /^[a-f0-9]{32}$/.test(code) ? code : null;
}

export async function getStockBasicsAccess(userId: string) {
  const [row] = await d1Query<{ reference: string }>(
    `SELECT upper(substr(code_hash, 1, 16)) AS reference
     FROM stock_basics_activation_codes
     WHERE user_id = ? AND revoked_at IS NULL
     ORDER BY redeemed_at, code_hash LIMIT 1`,
    [userId],
  );
  return row ?? null;
}

export async function redeemStockBasicsCode(
  account: AccountSession,
  code: string,
): Promise<"active" | "locked" | "login_required"> {
  // A redeemed row still needs an internal reference for the original schema constraint.
  const redemptionReference = randomBytes(32).toString("hex");
  const now = Date.now();
  const [, status] = await d1Batch<{ access: "active" | "locked" }>([
    {
      sql: `UPDATE stock_basics_activation_codes
            SET session_hash = ?, redeemed_at = datetime('now'), user_id = ?
            WHERE code_hash = ? AND session_hash IS NULL AND revoked_at IS NULL
              AND EXISTS (
                SELECT 1 FROM auth_sessions WHERE session_hash = ? AND user_id = ? AND expires_at > ?
              )
              AND NOT EXISTS (
                SELECT 1 FROM stock_basics_activation_codes WHERE user_id = ? AND revoked_at IS NULL
              )`,
      params: [redemptionReference, account.userId, hashToken(code), account.sessionHash, account.userId, now, account.userId],
    },
    // Report the resulting entitlement, including retries and sessions revoked during submission.
    {
      sql: `SELECT CASE WHEN EXISTS (
              SELECT 1 FROM stock_basics_activation_codes WHERE user_id = auth_sessions.user_id AND revoked_at IS NULL
            ) THEN 'active' ELSE 'locked' END AS access
            FROM auth_sessions WHERE session_hash = ? AND user_id = ? AND expires_at > ?`,
      params: [account.sessionHash, account.userId, now],
    },
  ]);
  return status.results[0]?.access ?? "login_required";
}
