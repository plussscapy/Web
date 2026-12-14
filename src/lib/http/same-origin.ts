import type { NextRequest } from "next/server";

export function isSameOrigin(request: NextRequest) {
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin") return true;
  if (site === "same-site" || site === "cross-site") return false;

  const origin = request.headers.get("origin");
  if (!origin || origin === request.nextUrl.origin) return true;
  try {
    // A reverse proxy can rewrite Next's internal URL while preserving Host.
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}
