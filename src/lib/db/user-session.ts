import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { clearAccountCookie, getAccountSession, hasAccountCookie, renewAccountCookie } from "@/lib/auth/session";
import { isSameOrigin } from "@/lib/http/same-origin";
import { isD1Configured } from "./d1-client";

const guestCookie = "ai_news_uid";
const guestIdPattern = /^(?!a_)[a-zA-Z0-9_-]{12,64}$/;
const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
} as const;

export function readGuestId(request: NextRequest) {
  const existing = request.cookies.get(guestCookie)?.value?.trim();
  return existing && guestIdPattern.test(existing) ? existing : null;
}

export function clearGuestCookie(response: NextResponse) {
  response.cookies.set(guestCookie, "", { ...cookieOptions, maxAge: 0 });
  return response;
}

export async function resolveUserSession(request: NextRequest) {
  const account = isD1Configured() ? await getAccountSession(request) : null;
  if (account) return { userId: account.userId, isNew: false, expired: false, account };

  const expired = hasAccountCookie(request);
  const existing = expired ? null : readGuestId(request);
  return {
    userId: existing ?? `u_${randomUUID().replace(/-/g, "")}`,
    isNew: !existing,
    expired,
    account,
  };
}

type UserSession = Awaited<ReturnType<typeof resolveUserSession>>;

export async function userStateResponse(request: NextRequest, response: NextResponse, session: UserSession) {
  if (session.account) return renewAccountCookie(request, response, session.account);
  if (session.expired) clearAccountCookie(response);
  if (session.isNew) {
    response.cookies.set(guestCookie, session.userId, {
      ...cookieOptions,
      maxAge: 365 * 24 * 60 * 60,
    });
  }
  return response;
}

export function validateUserWrite(request: NextRequest, session: UserSession) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  const type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (request.method !== "DELETE" && type !== "application/json") {
    return NextResponse.json({ error: "Expected a JSON body" }, { status: 415 });
  }
  const expectedId = request.headers.get("x-expected-user-id");
  if (session.expired || (expectedId && expectedId !== session.userId)) {
    return NextResponse.json({ error: "User session changed" }, { status: 409 });
  }
  return null;
}
