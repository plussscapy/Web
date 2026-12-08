import crypto from "crypto";
import type { NextRequest, NextResponse } from "next/server";

export const USER_COOKIE_NAME = "ai_news_uid";
const USER_ID_PATTERN = /^[a-zA-Z0-9_-]{12,64}$/;
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

/**
 * 从请求 Cookie 中解析当前访客 ID；若不存在或格式不合法则生成新的匿名 ID。
 * 后续若接入账号登录，可将认证后的 userId 与此无缝衔接。
 */
export function resolveUserSession(request: NextRequest): {
  userId: string;
  isNew: boolean;
} {
  const existing = request.cookies.get(USER_COOKIE_NAME)?.value?.trim();
  if (existing && USER_ID_PATTERN.test(existing)) {
    return { userId: existing, isNew: false };
  }
  return { userId: `u_${crypto.randomUUID().replace(/-/g, "")}`, isNew: true };
}

export function attachUserCookie(response: NextResponse, userId: string): NextResponse {
  response.cookies.set(USER_COOKIE_NAME, userId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ONE_YEAR_SECONDS,
  });
  return response;
}
