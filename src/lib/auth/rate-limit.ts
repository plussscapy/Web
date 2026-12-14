import "server-only";
import { isIP } from "node:net";
import type { NextRequest } from "next/server";
import { d1Query } from "@/lib/db/d1-client";
import { authDigest } from "./crypto";

export const hour = 60 * 60 * 1000;

export function getClientIp(request: NextRequest) {
  // Cloudflare sets this at the edge. Other deployments must supply it from a trusted proxy.
  const ip = request.headers.get("cf-connecting-ip")?.trim();
  return ip && isIP(ip) ? ip : "unavailable";
}

export function rateKey(scope: string, value: string) {
  return `${scope}:${authDigest("rate-limit", value)}`;
}

export async function takeRateLimit(key: string, limit: number, windowMs: number, sliding = false) {
  const now = Date.now();
  const [allowed] = await d1Query(
    `INSERT INTO auth_rate_limits (key, hits, expires_at) VALUES (?, 1, ?)
     ON CONFLICT(key) DO UPDATE SET
       hits = CASE WHEN expires_at <= ? THEN 1 ELSE hits + 1 END,
       expires_at = CASE WHEN expires_at <= ? OR ? THEN excluded.expires_at ELSE expires_at END
     WHERE expires_at <= ? OR hits < ?
     RETURNING hits`,
    [key, now + windowMs, now, now, sliding, now, limit],
  );
  if (allowed) return 0;
  const [blocked] = await d1Query<{ expires_at: number }>(
    "SELECT expires_at FROM auth_rate_limits WHERE key = ?", [key],
  );
  return Math.max(1, Math.ceil(((blocked?.expires_at ?? now) - now) / 1000));
}
