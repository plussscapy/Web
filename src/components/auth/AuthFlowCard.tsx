"use client";

import React, { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useAppState } from "@/components/AppProviders";
import { EmailAutocompleteInput } from "./EmailAutocompleteInput";
import { PasswordInput } from "./PasswordInput";
import { TurnstileWidget } from "./TurnstileWidget";
import { MIN_PASSWORD_LENGTH, type AuthMode } from "./types";

interface AuthFlowCardProps {
  initialMode?: AuthMode;
  onAuthenticated: (action: "login" | "register") => void;
}

function isValidEmailFormat(email: string): boolean {
  const trimmed = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="inline-block w-4 h-4 rounded-full border-2 border-current border-t-transparent anim-spin"
    />
  );
}

export function AuthFlowCard({ initialMode = "login", onAuthenticated }: AuthFlowCardProps) {
  const {
    authStatus,
    accountAvailable,
    turnstileSiteKey,
    passwordResetAvailable,
    resolvedTheme,
    login,
    register,
    forgotPassword,
    resetPassword,
  } = useAppState();

  const [mode, setMode] = useState<AuthMode>(initialMode);

  // Shared email draft so switching between Login / Register / Forgot feels effortless
  const [email, setEmail] = useState("");

  // Login state
  const [loginPassword, setLoginPassword] = useState("");

  // Register state
  const [registerPassword, setRegisterPassword] = useState("");
  const [registerConfirm, setRegisterConfirm] = useState("");
  const [registerTurnstileToken, setRegisterTurnstileToken] = useState<string | null>(null);
  const [registerTurnstileResetKey, setRegisterTurnstileResetKey] = useState(0);

  // Forgot & Reset password state (2-step in the same view)
  const [forgotStep, setForgotStep] = useState<"request" | "verify" | "done">("request");
  const [forgotSubmittedEmail, setForgotSubmittedEmail] = useState("");
  const [forgotTurnstileToken, setForgotTurnstileToken] = useState<string | null>(null);
  const [forgotTurnstileResetKey, setForgotTurnstileResetKey] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendChallengeOpen, setResendChallengeOpen] = useState(false);
  const [resetCode, setResetCode] = useState("");
  const [resetNewPassword, setResetNewPassword] = useState("");
  const [resetConfirmPassword, setResetConfirmPassword] = useState("");

  const [pending, setPending] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMessage(null);
    setErrorCode(null);
    setInfoMessage(null);
    if (nextMode === "register") {
      setRegisterTurnstileToken(null);
      setRegisterTurnstileResetKey((k) => k + 1);
    } else if (nextMode === "forgot") {
      setForgotStep("request");
      setForgotTurnstileToken(null);
      setForgotTurnstileResetKey((k) => k + 1);
      setResendChallengeOpen(false);
      setResetCode("");
      setResetNewPassword("");
      setResetConfirmPassword("");
    }
  };

  if (authStatus !== "loading" && !accountAvailable) {
    return (
      <section
        aria-label="账号服务状态"
        className="anim-rise rounded-[16px] border p-6 text-center space-y-4"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          boxShadow: "var(--shadow-card)",
        }}
      >
        <div
          className="w-12 h-12 mx-auto rounded-full grid place-items-center"
          style={{ backgroundColor: "var(--subtle)", color: "var(--muted)" }}
          aria-hidden="true"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
            <path d="m2 2 20 20" />
          </svg>
        </div>
        <div className="space-y-1.5">
          <h2 className="m-0 text-[17px] font-bold" style={{ color: "var(--text)" }}>
            账号服务暂未启用
          </h2>
          <p className="m-0 text-[13.5px] leading-[21px]" style={{ color: "var(--muted)" }}>
            当前环境未启用云端账号同步，你可以继续以访客模式免费阅读与收藏，所有数据都会保存在本机。
          </p>
        </div>
        <Link
          href="/me"
          className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-full text-[14px] font-semibold transition-transform active:scale-95"
          style={{
            backgroundColor: "var(--chip-active-bg)",
            color: "var(--chip-active-fg)",
          }}
        >
          返回我的
        </Link>
      </section>
    );
  }

  const handleLoginSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    setErrorMessage(null);
    setErrorCode(null);
    setInfoMessage(null);

    const trimmedEmail = email.trim();
    if (!isValidEmailFormat(trimmedEmail)) {
      setErrorMessage("请输入有效的邮箱地址。");
      return;
    }
    if (!loginPassword) {
      setErrorMessage("请输入登录密码。");
      return;
    }

    setPending(true);
    try {
      const result = await login({ email: trimmedEmail, password: loginPassword });
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }
      onAuthenticated("login");
    } finally {
      setPending(false);
    }
  };

  const handleRegisterSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    setErrorMessage(null);
    setErrorCode(null);
    setInfoMessage(null);

    const trimmedEmail = email.trim();
    if (!isValidEmailFormat(trimmedEmail)) {
      setErrorMessage("请输入有效的邮箱地址。");
      return;
    }
    if (registerPassword.length < MIN_PASSWORD_LENGTH) {
      setErrorMessage(`密码长度至少需要 ${MIN_PASSWORD_LENGTH} 位。`);
      return;
    }
    if (registerPassword !== registerConfirm) {
      setErrorMessage("两次输入的密码不一致，请重新核对。");
      return;
    }
    if (turnstileSiteKey && !registerTurnstileToken) {
      setErrorMessage("请先完成下方人机验证。");
      return;
    }

    setPending(true);
    try {
      const result = await register({
        email: trimmedEmail,
        password: registerPassword,
        turnstileToken: registerTurnstileToken ?? undefined,
      });
      if (!result.ok) {
        setErrorMessage(result.error);
        setErrorCode(result.code);
        if (turnstileSiteKey) {
          setRegisterTurnstileToken(null);
          setRegisterTurnstileResetKey((k) => k + 1);
        }
        return;
      }
      onAuthenticated("register");
    } finally {
      setPending(false);
    }
  };

  const handleForgotRequest = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    setErrorMessage(null);
    setErrorCode(null);
    setInfoMessage(null);

    const trimmedEmail = email.trim();
    if (!isValidEmailFormat(trimmedEmail)) {
      setErrorMessage("请输入有效的邮箱地址。");
      return;
    }
    if (turnstileSiteKey && !forgotTurnstileToken) {
      setErrorMessage("请先完成下方人机验证。");
      return;
    }

    setPending(true);
    try {
      const result = await forgotPassword({
        email: trimmedEmail,
        turnstileToken: forgotTurnstileToken ?? undefined,
      });
      if (!result.ok) {
        setErrorMessage(result.error);
        if (result.retryAfter && result.retryAfter > 0) {
          setResendCooldown(Math.ceil(result.retryAfter));
        }
        if (turnstileSiteKey) {
          setForgotTurnstileToken(null);
          setForgotTurnstileResetKey((k) => k + 1);
        }
        return;
      }

      setForgotSubmittedEmail(trimmedEmail);
      setResendCooldown(Math.max(1, Math.ceil(result.retryAfter ?? 60)));
      setForgotTurnstileToken(null);
      setResendChallengeOpen(false);
      setForgotStep("verify");
    } finally {
      setPending(false);
    }
  };

  const handleForgotResend = async () => {
    if (resending || resendCooldown > 0) return;
    setErrorMessage(null);
    setInfoMessage(null);

    if (turnstileSiteKey && !forgotTurnstileToken) {
      setResendChallengeOpen(true);
      setForgotTurnstileResetKey((k) => k + 1);
      return;
    }

    setResending(true);
    try {
      const result = await forgotPassword({
        email: forgotSubmittedEmail,
        turnstileToken: forgotTurnstileToken ?? undefined,
      });
      if (!result.ok) {
        setErrorMessage(result.error);
        if (result.retryAfter && result.retryAfter > 0) {
          setResendCooldown(Math.ceil(result.retryAfter));
        }
        if (turnstileSiteKey) {
          setForgotTurnstileToken(null);
          setForgotTurnstileResetKey((k) => k + 1);
        }
        return;
      }

      setResendCooldown(Math.max(1, Math.ceil(result.retryAfter ?? 60)));
      setForgotTurnstileToken(null);
      setResendChallengeOpen(false);
      setInfoMessage("如果该邮箱已注册，新的 6 位验证码已发送，请注意查收邮件。");
    } finally {
      setResending(false);
    }
  };

  const handleResetPasswordSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    setErrorMessage(null);
    setErrorCode(null);
    setInfoMessage(null);

    const cleanCode = resetCode.replace(/\s+/g, "").trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMessage("请输入邮件中的 6 位数字验证码。");
      return;
    }
    if (resetNewPassword.length < MIN_PASSWORD_LENGTH) {
      setErrorMessage(`新密码长度至少需要 ${MIN_PASSWORD_LENGTH} 位。`);
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setErrorMessage("两次输入的新密码不一致，请重新核对。");
      return;
    }

    setPending(true);
    try {
      const result = await resetPassword({
        email: forgotSubmittedEmail,
        code: cleanCode,
        newPassword: resetNewPassword,
      });
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }
      setForgotStep("done");
      setResetCode("");
      setResetNewPassword("");
      setResetConfirmPassword("");
      setLoginPassword("");
    } finally {
      setPending(false);
    }
  };

  const authTabIndex = mode === "register" ? 1 : 0;

  return (
    <section
      aria-label={mode === "forgot" ? "重置密码" : mode === "register" ? "注册账号" : "登录账号"}
      className="anim-rise rounded-[16px] border p-5 sm:p-6"
      style={{
        backgroundColor: "var(--surface)",
        borderColor: "var(--border)",
        boxShadow: "var(--shadow-card)",
      }}
    >
      {/* Login / Register Sliding Mode Switcher */}
      {mode !== "forgot" && (
        <div
          role="tablist"
          aria-label="选择登录或注册"
          className="relative grid grid-cols-2 h-10 p-[3px] rounded-full mb-5"
          style={{ backgroundColor: "var(--subtle)" }}
        >
          <div
            aria-hidden="true"
            className="absolute top-[3px] left-[3px] bottom-[3px] rounded-full pointer-events-none shadow-sm"
            style={{
              width: "calc((100% - 6px) / 2)",
              backgroundColor: "var(--surface)",
              transform: `translate3d(${authTabIndex * 100}%, 0, 0)`,
              transition: "transform 420ms var(--ease-apple-spring)",
            }}
          />
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            onClick={() => switchMode("login")}
            className="relative z-10 rounded-full text-[13.5px] cursor-pointer transition-colors duration-200"
            style={{
              color: mode === "login" ? "var(--text)" : "var(--muted)",
              fontWeight: mode === "login" ? 600 : 500,
            }}
          >
            登录
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            onClick={() => switchMode("register")}
            className="relative z-10 rounded-full text-[13.5px] cursor-pointer transition-colors duration-200"
            style={{
              color: mode === "register" ? "var(--text)" : "var(--muted)",
              fontWeight: mode === "register" ? 600 : 500,
            }}
          >
            注册账号
          </button>
        </div>
      )}

      {/* Offline Banner */}
      {authStatus === "offline" && (
        <div
          role="status"
          className="mb-4 px-3.5 py-2.5 rounded-[12px] border text-[12.5px] leading-[19px]"
          style={{
            backgroundColor: "var(--subtle)",
            borderColor: "var(--border)",
            color: "var(--text-2)",
          }}
        >
          当前网络似乎未连接，联网后即可登录或注册；离线期间访客数据仍会安全保留在本机。
        </div>
      )}

      {/* Inline Error Alert */}
      {errorMessage && (
        <div
          role="alert"
          className="anim-fade-soft mb-4 px-3.5 py-2.5 rounded-[12px] border text-[13px] leading-[20px] flex items-start gap-2"
          style={{
            backgroundColor: "var(--danger-bg)",
            borderColor: "var(--danger-border)",
            color: "var(--danger)",
          }}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="shrink-0 mt-0.5"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <path d="M12 8v4M12 16h.01" />
          </svg>
          <div className="space-y-1.5 min-w-0">
            <span>{errorMessage}</span>
            {mode === "register" && errorCode === "email_unavailable" && (
              <div className="flex items-center gap-3 pt-0.5 text-[12.5px] font-semibold">
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  className="underline underline-offset-2 cursor-pointer"
                  style={{ color: "var(--brand)" }}
                >
                  去登录
                </button>
                {passwordResetAvailable && (
                  <button
                    type="button"
                    onClick={() => switchMode("forgot")}
                    className="underline underline-offset-2 cursor-pointer"
                    style={{ color: "var(--brand)" }}
                  >
                    找回密码
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Inline Info Banner */}
      {infoMessage && (
        <div
          role="status"
          className="anim-fade-soft mb-4 px-3.5 py-2.5 rounded-[12px] border text-[13px] leading-[20px]"
          style={{
            backgroundColor: "var(--brand-soft)",
            borderColor: "var(--brand-ring)",
            color: "var(--brand)",
          }}
        >
          {infoMessage}
        </div>
      )}

      {/* ===================== LOGIN FORM ===================== */}
      {mode === "login" && (
        <form
          key="auth-mode-login"
          method="post"
          onSubmit={(e) => void handleLoginSubmit(e)}
          noValidate
          className="anim-fade-soft space-y-4"
        >
          <div className="space-y-1.5">
            <label
              htmlFor="auth-login-email"
              className="block text-[13px] font-semibold"
              style={{ color: "var(--text-2)" }}
            >
              邮箱
            </label>
            <EmailAutocompleteInput
              id="auth-login-email"
              name="email"
              value={email}
              onChange={(next) => {
                setEmail(next);
                setErrorMessage(null);
              }}
              autoComplete="username"
              placeholder="name@qq.com"
              disabled={pending}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="auth-login-password"
                className="block text-[13px] font-semibold"
                style={{ color: "var(--text-2)" }}
              >
                密码
              </label>
              <button
                type="button"
                onClick={() => switchMode("forgot")}
                className="text-[12.5px] font-medium cursor-pointer transition-opacity active:opacity-70"
                style={{ color: "var(--brand)" }}
              >
                忘记密码？
              </button>
            </div>
            <PasswordInput
              id="auth-login-password"
              name="password"
              value={loginPassword}
              onChange={(next) => {
                setLoginPassword(next);
                setErrorMessage(null);
              }}
              autoComplete="current-password"
              placeholder="输入登录密码"
              disabled={pending}
            />
          </div>

          <button
            type="submit"
            disabled={pending || !email.trim() || !loginPassword}
            className="w-full min-h-[46px] mt-1 rounded-full text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-transform duration-200 active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed"
            style={{
              backgroundColor: "var(--chip-active-bg)",
              color: "var(--chip-active-fg)",
            }}
          >
            {pending && <Spinner />}
            <span>{pending ? "正在登录并同步…" : "登录"}</span>
          </button>

          <p className="m-0 pt-1 text-[12px] leading-[19px]" style={{ color: "var(--muted)" }}>
            登录后将自动上传并合并本机访客期间的收藏与浏览记录，跨设备以云端账号数据为准。
          </p>
        </form>
      )}

      {/* ===================== REGISTER FORM ===================== */}
      {mode === "register" && (
        <form
          key="auth-mode-register"
          method="post"
          onSubmit={(e) => void handleRegisterSubmit(e)}
          noValidate
          className="anim-fade-soft space-y-4"
        >
          <div className="space-y-1.5">
            <label
              htmlFor="auth-register-email"
              className="block text-[13px] font-semibold"
              style={{ color: "var(--text-2)" }}
            >
              邮箱
            </label>
            <EmailAutocompleteInput
              id="auth-register-email"
              name="email"
              value={email}
              onChange={(next) => {
                setEmail(next);
                setErrorMessage(null);
              }}
              autoComplete="username"
              placeholder="输入常用邮箱"
              disabled={pending}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="auth-register-password"
                className="block text-[13px] font-semibold"
                style={{ color: "var(--text-2)" }}
              >
                设置密码
              </label>
              <span
                className="text-[11.5px] font-medium tabular-nums"
                style={{
                  color:
                    registerPassword.length >= MIN_PASSWORD_LENGTH
                      ? "var(--success)"
                      : "var(--muted)",
                }}
              >
                {registerPassword.length >= MIN_PASSWORD_LENGTH
                  ? "已满 8 位"
                  : `至少 ${MIN_PASSWORD_LENGTH} 位`}
              </span>
            </div>
            <PasswordInput
              id="auth-register-password"
              name="password"
              value={registerPassword}
              onChange={(next) => {
                setRegisterPassword(next);
                setErrorMessage(null);
              }}
              autoComplete="new-password"
              minLength={MIN_PASSWORD_LENGTH}
              placeholder={`输入至少 ${MIN_PASSWORD_LENGTH} 位密码`}
              disabled={pending}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="auth-register-confirm"
              className="block text-[13px] font-semibold"
              style={{ color: "var(--text-2)" }}
            >
              确认密码
            </label>
            <PasswordInput
              id="auth-register-confirm"
              name="confirmPassword"
              value={registerConfirm}
              onChange={(next) => {
                setRegisterConfirm(next);
                setErrorMessage(null);
              }}
              autoComplete="new-password"
              minLength={MIN_PASSWORD_LENGTH}
              placeholder="再次输入密码"
              disabled={pending}
              invalid={
                registerConfirm.length > 0 && registerConfirm !== registerPassword
              }
            />
          </div>

          {turnstileSiteKey && (
            <div className="pt-0.5">
              <TurnstileWidget
                siteKey={turnstileSiteKey}
                theme={resolvedTheme}
                resetKey={registerTurnstileResetKey}
                onTokenChange={setRegisterTurnstileToken}
              />
            </div>
          )}

          <button
            type="submit"
            disabled={
              pending ||
              !email.trim() ||
              registerPassword.length < MIN_PASSWORD_LENGTH ||
              registerPassword !== registerConfirm ||
              (Boolean(turnstileSiteKey) && !registerTurnstileToken)
            }
            className="w-full min-h-[46px] mt-1 rounded-full text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-transform duration-200 active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed"
            style={{
              backgroundColor: "var(--chip-active-bg)",
              color: "var(--chip-active-fg)",
            }}
          >
            {pending && <Spinner />}
            <span>{pending ? "正在创建账号…" : "注册并同步"}</span>
          </button>

          <p className="m-0 pt-1 text-[12px] leading-[19px]" style={{ color: "var(--muted)" }}>
            支持使用浏览器密码管理器保存凭据；注册后会自动保留本机访客期间的收藏与阅读设置。
          </p>
        </form>
      )}

      {/* ===================== FORGOT / RESET PASSWORD ===================== */}
      {mode === "forgot" && (
        <div key="auth-mode-forgot" className="anim-fade-soft space-y-4">
          <div className="flex items-center justify-between gap-2 pb-1 border-b" style={{ borderColor: "var(--border)" }}>
            <div>
              <h2 className="m-0 text-[16.5px] font-bold" style={{ color: "var(--text)" }}>
                找回密码
              </h2>
              <p className="m-0 mt-0.5 text-[12px]" style={{ color: "var(--muted)" }}>
                通过注册邮箱接收 6 位验证码并重置密码
              </p>
            </div>
            <button
              type="button"
              onClick={() => switchMode("login")}
              className="h-9 px-3 rounded-full text-[12.5px] font-semibold shrink-0 cursor-pointer transition-transform active:scale-95"
              style={{
                backgroundColor: "var(--subtle)",
                color: "var(--text-2)",
              }}
            >
              返回登录
            </button>
          </div>

          {!passwordResetAvailable ? (
            <div className="py-4 text-center space-y-3">
              <div
                className="w-11 h-11 mx-auto rounded-full grid place-items-center"
                style={{ backgroundColor: "var(--subtle)", color: "var(--muted)" }}
                aria-hidden="true"
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect width="20" height="16" x="2" y="4" rx="2" />
                  <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                </svg>
              </div>
              <div className="space-y-1">
                <p className="m-0 text-[15px] font-semibold" style={{ color: "var(--text)" }}>
                  邮箱重置密码暂未启用
                </p>
                <p className="m-0 text-[13px] leading-[20px]" style={{ color: "var(--muted)" }}>
                  当前暂未开启邮件找回密码服务，你可以返回使用原密码登录，或继续以访客模式浏览。
                </p>
              </div>
              <button
                type="button"
                onClick={() => switchMode("login")}
                className="min-h-[44px] px-6 rounded-full text-[14px] font-semibold cursor-pointer transition-transform active:scale-95"
                style={{
                  backgroundColor: "var(--chip-active-bg)",
                  color: "var(--chip-active-fg)",
                }}
              >
                返回登录
              </button>
            </div>
          ) : forgotStep === "request" ? (
            <form
              key="forgot-step-request"
              method="post"
              onSubmit={(e) => void handleForgotRequest(e)}
              noValidate
              className="anim-fade-soft space-y-4"
            >
              <div className="flex items-center gap-2 text-[12px] font-medium">
                <span
                  className="px-2.5 py-1 rounded-full"
                  style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                >
                  1. 验证邮箱
                </span>
                <span style={{ color: "var(--muted)" }}>→</span>
                <span style={{ color: "var(--muted)" }}>2. 输入验证码与新密码</span>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-forgot-email"
                  className="block text-[13px] font-semibold"
                  style={{ color: "var(--text-2)" }}
                >
                  注册邮箱
                </label>
                <EmailAutocompleteInput
                  id="auth-forgot-email"
                  name="email"
                  value={email}
                  onChange={(next) => {
                    setEmail(next);
                    setErrorMessage(null);
                  }}
                  autoComplete="email"
                  placeholder="输入账号绑定的邮箱"
                  disabled={pending}
                />
              </div>

              {turnstileSiteKey && (
                <div className="pt-0.5">
                  <TurnstileWidget
                    siteKey={turnstileSiteKey}
                    theme={resolvedTheme}
                    resetKey={forgotTurnstileResetKey}
                    onTokenChange={setForgotTurnstileToken}
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={
                  pending ||
                  !email.trim() ||
                  (Boolean(turnstileSiteKey) && !forgotTurnstileToken)
                }
                className="w-full min-h-[46px] rounded-full text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-transform duration-200 active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: "var(--chip-active-bg)",
                  color: "var(--chip-active-fg)",
                }}
              >
                {pending && <Spinner />}
                <span>{pending ? "正在发送验证码…" : "发送 6 位验证码"}</span>
              </button>
            </form>
          ) : forgotStep === "verify" ? (
            <form
              key="forgot-step-verify"
              method="post"
              onSubmit={(e) => void handleResetPasswordSubmit(e)}
              noValidate
              className="anim-fade-soft space-y-4"
            >
              <div className="flex items-center gap-2 text-[12px] font-medium">
                <span style={{ color: "var(--muted)" }}>1. 验证邮箱</span>
                <span style={{ color: "var(--muted)" }}>→</span>
                <span
                  className="px-2.5 py-1 rounded-full"
                  style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                >
                  2. 输入验证码与新密码
                </span>
              </div>

              <div
                className="rounded-[12px] p-3.5 space-y-2.5 border"
                style={{
                  backgroundColor: "var(--subtle)",
                  borderColor: "var(--border)",
                }}
              >
                <p className="m-0 text-[13px] leading-[20px]" style={{ color: "var(--text-2)" }}>
                  如果该邮箱已注册，我们已向{" "}
                  <strong className="font-semibold break-all" style={{ color: "var(--text)" }}>
                    {forgotSubmittedEmail}
                  </strong>{" "}
                  发送 6 位验证码，请注意查收邮件（含垃圾箱）。
                </p>

                <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotStep("request");
                      setErrorMessage(null);
                      setInfoMessage(null);
                      setForgotTurnstileToken(null);
                      setForgotTurnstileResetKey((k) => k + 1);
                      setResendChallengeOpen(false);
                    }}
                    className="text-[12.5px] font-medium cursor-pointer"
                    style={{ color: "var(--muted)" }}
                  >
                    更换邮箱
                  </button>

                  <button
                    type="button"
                    disabled={resendCooldown > 0 || resending}
                    onClick={() => void handleForgotResend()}
                    className="h-8 px-3 rounded-full text-[12.5px] font-semibold tabular-nums cursor-pointer transition-transform active:scale-95 disabled:opacity-55 disabled:cursor-not-allowed"
                    style={{
                      backgroundColor: "var(--surface)",
                      color: resendCooldown > 0 ? "var(--muted)" : "var(--brand)",
                    }}
                  >
                    {resending
                      ? "正在重发…"
                      : resendCooldown > 0
                        ? `重新发送 (${resendCooldown}s)`
                        : resendChallengeOpen && turnstileSiteKey && !forgotTurnstileToken
                          ? "完成验证后重发"
                          : "重新发送验证码"}
                  </button>
                </div>

                {resendChallengeOpen && turnstileSiteKey && resendCooldown === 0 && (
                  <div className="pt-1 space-y-2">
                    <TurnstileWidget
                      siteKey={turnstileSiteKey}
                      theme={resolvedTheme}
                      resetKey={forgotTurnstileResetKey}
                      onTokenChange={setForgotTurnstileToken}
                    />
                    {forgotTurnstileToken && (
                      <button
                        type="button"
                        disabled={resending}
                        onClick={() => void handleForgotResend()}
                        className="w-full h-9 rounded-full text-[13px] font-semibold cursor-pointer transition-transform active:scale-95"
                        style={{
                          backgroundColor: "var(--brand-soft)",
                          color: "var(--brand)",
                        }}
                      >
                        {resending ? "正在重新发送…" : "验证已通过，立即重发验证码"}
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-reset-code"
                  className="block text-[13px] font-semibold"
                  style={{ color: "var(--text-2)" }}
                >
                  6 位邮件验证码
                </label>
                <input
                  id="auth-reset-code"
                  name="code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  disabled={pending}
                  value={resetCode}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "").slice(0, 6);
                    setResetCode(digits);
                    setErrorMessage(null);
                  }}
                  placeholder="000000"
                  className="w-full h-12 px-3.5 rounded-[12px] border border-transparent text-center font-mono text-[20px] tracking-[0.32em] tabular-nums outline-none focus:border-[var(--brand)] transition-colors"
                  style={{
                    backgroundColor: "var(--subtle)",
                    color: "var(--text)",
                    caretColor: "var(--brand)",
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="auth-reset-password"
                    className="block text-[13px] font-semibold"
                    style={{ color: "var(--text-2)" }}
                  >
                    新密码
                  </label>
                  <span
                    className="text-[11.5px] font-medium tabular-nums"
                    style={{
                      color:
                        resetNewPassword.length >= MIN_PASSWORD_LENGTH
                          ? "var(--success)"
                          : "var(--muted)",
                    }}
                  >
                    {resetNewPassword.length >= MIN_PASSWORD_LENGTH
                      ? "已满 8 位"
                      : `至少 ${MIN_PASSWORD_LENGTH} 位`}
                  </span>
                </div>
                <PasswordInput
                  id="auth-reset-password"
                  name="newPassword"
                  value={resetNewPassword}
                  onChange={(next) => {
                    setResetNewPassword(next);
                    setErrorMessage(null);
                  }}
                  autoComplete="new-password"
                  minLength={MIN_PASSWORD_LENGTH}
                  placeholder={`输入至少 ${MIN_PASSWORD_LENGTH} 位新密码`}
                  disabled={pending}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-reset-confirm"
                  className="block text-[13px] font-semibold"
                  style={{ color: "var(--text-2)" }}
                >
                  确认新密码
                </label>
                <PasswordInput
                  id="auth-reset-confirm"
                  name="confirmNewPassword"
                  value={resetConfirmPassword}
                  onChange={(next) => {
                    setResetConfirmPassword(next);
                    setErrorMessage(null);
                  }}
                  autoComplete="new-password"
                  minLength={MIN_PASSWORD_LENGTH}
                  placeholder="再次输入新密码"
                  disabled={pending}
                  invalid={
                    resetConfirmPassword.length > 0 &&
                    resetConfirmPassword !== resetNewPassword
                  }
                />
              </div>

              <button
                type="submit"
                disabled={
                  pending ||
                  resetCode.length !== 6 ||
                  resetNewPassword.length < MIN_PASSWORD_LENGTH ||
                  resetNewPassword !== resetConfirmPassword
                }
                className="w-full min-h-[46px] rounded-full text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-transform duration-200 active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: "var(--chip-active-bg)",
                  color: "var(--chip-active-fg)",
                }}
              >
                {pending && <Spinner />}
                <span>{pending ? "正在重置密码…" : "确认重置密码"}</span>
              </button>
            </form>
          ) : (
            <div className="anim-fade-soft py-4 text-center space-y-4">
              <div
                className="w-12 h-12 mx-auto rounded-full grid place-items-center"
                style={{
                  backgroundColor: "var(--success-bg)",
                  color: "var(--success)",
                }}
                aria-hidden="true"
              >
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              </div>
              <div className="space-y-1.5">
                <h3 className="m-0 text-[16.5px] font-bold" style={{ color: "var(--text)" }}>
                  密码已重置
                </h3>
                <p className="m-0 text-[13.5px] leading-[21px]" style={{ color: "var(--muted)" }}>
                  该账号在所有设备上的旧登录状态已退出，请返回使用新密码重新登录。
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEmail(forgotSubmittedEmail || email);
                  setLoginPassword("");
                  switchMode("login");
                }}
                className="w-full min-h-[46px] rounded-full text-[14.5px] font-semibold cursor-pointer transition-transform active:scale-[0.985]"
                style={{
                  backgroundColor: "var(--chip-active-bg)",
                  color: "var(--chip-active-fg)",
                }}
              >
                返回登录
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
