import { after, type NextRequest } from "next/server";
import { changeEmail, changePassword, deleteAccount, findPasswordIdentity, registerAccount, signIn } from "@/lib/auth/accounts";
import { checkTurnstile, getTurnstileConfig, isLocalDevelopment } from "@/lib/auth/challenge";
import { getAuthSecret, hashPassword, hashToken, normalizeEmail, readPassword, verifyPassword } from "@/lib/auth/crypto";
import { authError, authResponse, readAuthBody } from "@/lib/auth/http";
import { issuePasswordReset, resetCooldownSeconds, resetPassword } from "@/lib/auth/password-reset";
import { getClientIp, hour, rateKey, takeRateLimit } from "@/lib/auth/rate-limit";
import { getResetMailer } from "@/lib/auth/reset-mail";
import {
  clearAccountCookie, getAccountSession, hasAccountCookie, maskAccount, readAccountToken, setAccountCookie,
} from "@/lib/auth/session";
import { d1Execute, isD1Configured } from "@/lib/db/d1-client";
import { clearGuestCookie, readGuestId } from "@/lib/db/user-session";
import { isSameOrigin } from "@/lib/http/same-origin";
import { clearStockBasicsSession, getStockBasicsSession } from "@/lib/stock-basics/access";

export const dynamic = "force-dynamic";

type Input = Record<string, unknown>;

function throttled(retryAfter: number) {
  return authError("rate_limited", "操作太频繁，请稍后重试。", 429, retryAfter);
}

function unavailable() {
  return authError("unavailable", "账号服务暂不可用，请稍后重试。", 503);
}

async function authenticate(action: "register" | "login", request: NextRequest, body: Input, ip: string) {
  const email = normalizeEmail(body.email);
  const password = readPassword(body.password, action === "register" ? 8 : 1);
  if (!email) return authError("invalid_email", "请输入有效的邮箱地址。");
  if (!password) return authError("invalid_password", "请输入密码。新密码长度须为 8 至 256 个字符。");

  const isRegistration = action === "register";
  const ipWait = await takeRateLimit(rateKey(`${action}-ip`, ip), isRegistration ? 10 : 50, hour);
  if (ipWait) return throttled(ipWait);
  if (await getAccountSession(request)) return authError("already_signed_in", "请先退出当前账号。", 409);

  const guestId = readGuestId(request);
  const courseToken = getStockBasicsSession(request);
  const loginKey = rateKey("login-email", email);
  if (isRegistration) {
    if (!getTurnstileConfig() && !isLocalDevelopment(request)) return unavailable();
    if (!await checkTurnstile(request, body.turnstileToken, ip)) {
      return authError("challenge_failed", "请完成人机验证后重试。", 403);
    }
  } else {
    const wait = await takeRateLimit(loginKey, 5, 15 * 60 * 1000, true);
    if (wait) return throttled(wait);
  }

  const identity = isRegistration ? undefined : await findPasswordIdentity(email);
  if (!isRegistration && (!await verifyPassword(password, identity?.password_hash) || !identity)) {
    return authError("invalid_credentials", "邮箱或密码有误。", 401);
  }

  const session = isRegistration
    ? await registerAccount(email, await hashPassword(password), guestId, courseToken)
    : await signIn(identity!, guestId, courseToken, loginKey);
  if (!session) {
    return isRegistration
      ? authError("email_unavailable", "该邮箱已注册，请登录或找回密码。", 409)
      : authError("invalid_credentials", "邮箱或密码有误，请重试。", 401);
  }

  const response = setAccountCookie(authResponse({ ok: true, account: maskAccount(email) }), session.token, session.expiresAt);
  clearGuestCookie(response);
  if (courseToken) clearStockBasicsSession(response);
  return response;
}

async function forgotPassword(request: NextRequest, body: Input, ip: string) {
  const mailer = getResetMailer(request);
  if (!mailer) return authError("reset_unavailable", "暂未开启自助找回密码。", 503);

  const email = normalizeEmail(body.email);
  if (!email) return authError("invalid_email", "请输入有效的邮箱地址。");

  const ipWait = await takeRateLimit(rateKey("forgot-ip", ip), 15, hour);
  if (ipWait) return throttled(ipWait);
  if (!await checkTurnstile(request, body.turnstileToken, ip)) {
    return authError("challenge_failed", "请完成人机验证后重试。", 403);
  }

  const { id, code, retryAfter } = await issuePasswordReset(email);
  if (retryAfter) return throttled(retryAfter);
  if (code) after(async () => {
    try {
      await mailer(id, email, code);
    } catch {
      console.error("[Auth] Failed to send password reset email");
    }
  });
  return authResponse({ ok: true, retryAfter: resetCooldownSeconds });
}

async function finishReset(request: NextRequest, body: Input, ip: string) {
  if (!getResetMailer(request)) return authError("reset_unavailable", "暂未开启自助找回密码。", 503);

  const email = normalizeEmail(body.email);
  const password = readPassword(body.newPassword, 8);
  if (!email) return authError("invalid_email", "请输入有效的邮箱地址。");
  if (!password) return authError("invalid_password", "新密码长度须为 8 至 256 个字符。");
  if (typeof body.code !== "string" || !/^\d{6}$/.test(body.code)) {
    return authError("invalid_code", "请输入 6 位数字重置码。");
  }
  const ipWait = await takeRateLimit(rateKey("reset-ip", ip), 50, hour);
  if (ipWait) return throttled(ipWait);
  const current = await getAccountSession(request);
  const userId = await resetPassword(email, body.code, password);
  if (!userId) return authError("invalid_code", "重置码无效或已过期，请重新获取。");

  const response = authResponse({ ok: true, account: current && current.userId !== userId ? maskAccount(current.email) : null });
  return !current || current.userId === userId ? clearAccountCookie(response) : response;
}

async function updateAccount(action: "change-password" | "change-email" | "logout-others" | "delete-account", request: NextRequest, body: Input) {
  const session = await getAccountSession(request);
  if (!session) return authError("unauthenticated", "请重新登录后继续。", 401);

  if (action === "logout-others") {
    await d1Execute(
      `DELETE FROM auth_sessions WHERE user_id = ? AND session_hash != ?
       AND EXISTS (SELECT 1 FROM auth_sessions WHERE session_hash = ? AND expires_at > ?)`,
      [session.userId, session.sessionHash, session.sessionHash, Date.now()],
    );
    return authResponse({ ok: true });
  }

  if (action === "delete-account") {
    if (body.confirm !== true) return authError("confirmation_required", "请确认后再注销账号。");
    if (body.expectedUserId !== session.userId) {
      return authError("conflict", "当前登录账号已变更，请刷新后重新确认。", 409);
    }
  }

  const password = readPassword(body.currentPassword);
  const email = action === "change-email" ? normalizeEmail(body.newEmail) : null;
  const newPassword = action === "change-password" ? readPassword(body.newPassword, 8) : null;
  if (!password) return authError("invalid_password", "请输入当前密码。");
  if (action === "change-email" && !email) return authError("invalid_email", "请输入有效的新邮箱地址。");
  if (action === "change-password" && !newPassword) return authError("invalid_password", "新密码长度须为 8 至 256 个字符。");

  const wait = await takeRateLimit(rateKey("account-update", session.userId), 10, 15 * 60 * 1000);
  if (wait) return throttled(wait);
  const identity = await findPasswordIdentity(session.email);
  if (!await verifyPassword(password, identity?.password_hash) || identity?.user_id !== session.userId) {
    return authError("invalid_credentials", "当前密码有误，请重试。", 401);
  }

  if (action === "delete-account" && await deleteAccount(session, identity.password_hash)) {
    return clearGuestCookie(clearAccountCookie(authResponse({ ok: true, account: null })));
  }
  if (email) {
    if (email !== session.email && !await changeEmail(session, identity.password_hash, email)) {
      return authError("email_unavailable", "该邮箱暂不可绑定，请核对后重试。", 409);
    }
    return authResponse({ ok: true, account: maskAccount(email) });
  }
  if (newPassword && await changePassword(session, identity.password_hash, await hashPassword(newPassword))) {
    return authResponse({ ok: true, account: maskAccount(session.email) });
  }
  return authError("conflict", "账号状态已更新，请重新登录后重试。", 409);
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (!isSameOrigin(request) || contentType !== "application/json") {
    return authError("invalid_origin", "请从本站提交账号操作。", 403);
  }
  const body = await readAuthBody(request);
  if (!body) return authError("invalid_request", "请求格式有误，请重试。");
  if (!isD1Configured()) return unavailable();

  try {
    if (action === "logout") {
      const token = readAccountToken(request);
      if (token) await d1Execute("DELETE FROM auth_sessions WHERE session_hash = ?", [hashToken(token)]);
      const response = clearAccountCookie(authResponse({ ok: true, account: null }));
      return hasAccountCookie(request) ? clearGuestCookie(response) : response;
    }
    if (!getAuthSecret()) return unavailable();
    const ip = getClientIp(request);
    switch (action) {
      case "register":
      case "login":
        return await authenticate(action, request, body, ip);
      case "forgot-password":
        return await forgotPassword(request, body, ip);
      case "reset-password":
        return await finishReset(request, body, ip);
      case "change-password":
      case "change-email":
      case "logout-others":
      case "delete-account":
        return await updateAccount(action, request, body);
      default:
        return authError("not_found", "该操作不存在。", 404);
    }
  } catch {
    console.error("[Auth] Account operation failed");
    return unavailable();
  }
}
