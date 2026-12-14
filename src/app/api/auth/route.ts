import type { NextRequest } from "next/server";
import { getTurnstileConfig } from "@/lib/auth/challenge";
import { getAuthSecret } from "@/lib/auth/crypto";
import { authError, authResponse } from "@/lib/auth/http";
import { getResetMailer } from "@/lib/auth/reset-mail";
import { getAccountSession, maskAccount, renewAccountCookie } from "@/lib/auth/session";
import { isD1Configured } from "@/lib/db/d1-client";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const configured = isD1Configured();
    const session = configured ? await getAccountSession(request) : null;
    const response = authResponse({
      account: session ? maskAccount(session.email) : null,
      turnstileSiteKey: getTurnstileConfig()?.siteKey ?? null,
      passwordResetAvailable: configured && Boolean(getResetMailer(request)),
      accountAvailable: configured && Boolean(getAuthSecret()),
    });
    return session ? await renewAccountCookie(request, response, session) : response;
  } catch {
    return authError("unavailable", "账号服务暂不可用，请稍后重试。", 503);
  }
}
