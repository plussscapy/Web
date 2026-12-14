import "server-only";
import type { NextRequest } from "next/server";
import { getTurnstileConfig, isLocalDevelopment } from "./challenge";
import { getAuthSecret } from "./crypto";

export function getResetMailer(request: NextRequest) {
  if (!getAuthSecret()) return null;
  if (isLocalDevelopment(request) && process.env.AUTH_DEV_LOG_RESET === "1") {
    return async (_id: string, _email: string, code: string) => {
      console.info(`[local password reset] 重置码 ${code}，10 分钟内有效。`);
    };
  }

  const apiKey = process.env.MAIL_API_KEY?.trim();
  const from = process.env.MAIL_FROM?.trim();
  if (process.env.MAIL_PROVIDER?.trim() !== "resend" || !apiKey || !from || !getTurnstileConfig()) return null;

  return async (id: string, email: string, code: string) => {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `password-reset/${id}`,
      },
      body: JSON.stringify({
        from, to: [email], subject: "见势 TRENDLENS 密码重置码",
        text: `你的见势 TRENDLENS 密码重置码是 ${code}，10 分钟内有效。如果你没有申请重置密码，可以忽略这封邮件。`,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`Reset mail provider returned HTTP ${response.status}`);
  };
}
