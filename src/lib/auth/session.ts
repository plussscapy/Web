import "server-only";
import { randomBytes } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import { d1Query } from "@/lib/db/d1-client";
import { hashToken } from "./crypto";

const production = process.env.NODE_ENV === "production";
const cookieName = production ? "__Host-ai_news_session" : "ai_news_session";
const day = 24 * 60 * 60 * 1000;
const sessionTtl = 90 * day;

const cookieOptions = { httpOnly: true, secure: production, sameSite: "lax", path: "/" } as const;

export interface AccountSession {
  sessionHash: string;
  userId: string;
  email: string;
  expiresAt: number;
}

export function hasAccountCookie(request: NextRequest) {
  return request.cookies.has(cookieName);
}

export function readAccountToken(request: NextRequest) {
  const token = request.cookies.get(cookieName)?.value;
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
}

export function createAccountSession() {
  const token = randomBytes(32).toString("hex");
  return { token, sessionHash: hashToken(token), expiresAt: Date.now() + sessionTtl };
}

export function setAccountCookie(response: NextResponse, token: string, expiresAt: number) {
  response.cookies.set(cookieName, token, {
    ...cookieOptions,
    maxAge: Math.max(0, Math.floor((expiresAt - Date.now()) / 1000)),
  });
  return response;
}

export function clearAccountCookie(response: NextResponse) {
  response.cookies.set(cookieName, "", { ...cookieOptions, maxAge: 0 });
  return response;
}

export async function getAccountSession(request: NextRequest): Promise<AccountSession | null> {
  const token = readAccountToken(request);
  if (!token) return null;
  const sessionHash = hashToken(token);
  const [row] = await d1Query<{ user_id: string; identifier: string; expires_at: number }>(
    `SELECT session.user_id, identity.identifier, session.expires_at
     FROM auth_sessions AS session
     JOIN user_identities AS identity ON identity.user_id = session.user_id AND identity.provider = 'email'
     WHERE session.session_hash = ? AND session.expires_at > ?`,
    [sessionHash, Date.now()],
  );
  return row ? { sessionHash, userId: row.user_id, email: row.identifier, expiresAt: row.expires_at } : null;
}

export async function renewAccountCookie(request: NextRequest, response: NextResponse, session: AccountSession) {
  const now = Date.now();
  if (session.expiresAt > now + sessionTtl - day) return response;
  const token = readAccountToken(request);
  if (!token) return response;
  const [row] = await d1Query<{ expires_at: number }>(
    `UPDATE auth_sessions SET expires_at = MAX(expires_at, ?)
     WHERE session_hash = ? AND expires_at > ? RETURNING expires_at`,
    [now + sessionTtl, session.sessionHash, now],
  );
  return row ? setAccountCookie(response, token, row.expires_at) : response;
}

export function maskAccount(email: string) {
  const [local, domain] = email.split("@");
  return { maskedEmail: `${local.slice(0, 2)}***@${domain}` };
}
