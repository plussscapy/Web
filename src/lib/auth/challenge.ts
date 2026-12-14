import "server-only";
import type { NextRequest } from "next/server";

export function getTurnstileConfig() {
  const siteKey = process.env.TURNSTILE_SITE_KEY?.trim();
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  return siteKey && secret ? { siteKey, secret } : null;
}

export function isLocalDevelopment(request: NextRequest) {
  return process.env.NODE_ENV === "development" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(request.nextUrl.hostname);
}

export async function checkTurnstile(request: NextRequest, token: unknown, clientIp: string) {
  const configuration = getTurnstileConfig();
  if (!configuration) {
    if (isLocalDevelopment(request) && !process.env.TURNSTILE_SITE_KEY && !process.env.TURNSTILE_SECRET_KEY) {
      return true;
    }
    return false;
  }
  if (typeof token !== "string" || token.length === 0 || token.length > 2048) return false;

  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      secret: configuration.secret,
      response: token,
      ...(clientIp !== "unavailable" && { remoteip: clientIp }),
    }),
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) return false;
  const result = await response.json() as { success?: boolean; hostname?: string };
  return result.success === true &&
    (result.hostname === request.nextUrl.hostname || isLocalDevelopment(request));
}
