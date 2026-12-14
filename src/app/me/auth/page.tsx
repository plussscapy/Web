"use client";

import React, { Suspense, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAppState } from "@/components/AppProviders";
import { FloatingMastheadShell } from "@/components/FloatingMastheadShell";
import { AuthFlowCard } from "@/components/auth/AuthFlowCard";
import { setMeFlashToast, type AuthMode } from "@/components/auth/types";
import { SITE_CONFIG } from "@/lib/site-config";

const ALLOWED_RETURN_TO = "/me/stock-basics" as const;
type AllowedReturnTo = typeof ALLOWED_RETURN_TO;

function parseMode(raw: string | null): AuthMode {
  if (raw === "register" || raw === "forgot") return raw;
  return "login";
}

function parseReturnTo(raw: string | null): AllowedReturnTo | null {
  return raw === ALLOWED_RETURN_TO ? ALLOWED_RETURN_TO : null;
}

function AuthHeaderBackButton() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = parseReturnTo(searchParams.get("returnTo"));
  const target = returnTo ?? "/me";

  return (
    <button
      type="button"
      onClick={() => router.push(target)}
      aria-label={returnTo ? "返回股票基础知识" : "返回我的页面"}
      className="justify-self-start w-11 h-11 rounded-full grid place-items-center cursor-pointer floating-masthead-btn"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m15 18-6-6 6-6" />
      </svg>
    </button>
  );
}

function AuthPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialMode = parseMode(searchParams.get("mode"));
  const returnTo = parseReturnTo(searchParams.get("returnTo"));
  const { authStatus, account, refreshAuth } = useAppState();

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const handleAuthenticated = (action: "login" | "register") => {
    if (returnTo) {
      router.replace(returnTo);
      return;
    }
    setMeFlashToast(
      action === "register"
        ? "账号已创建，数据已同步至云端"
        : "已登录见势账号，云端数据已同步"
    );
    router.replace("/me");
  };

  if (authStatus === "loading") {
    return (
      <div
        aria-busy="true"
        aria-label="正在检查账号状态"
        className="rounded-[16px] border p-6 space-y-4"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          boxShadow: "var(--shadow-card)",
        }}
      >
        <div className="skeleton-shimmer h-10 w-full rounded-full" />
        <div className="space-y-2 pt-2">
          <div className="skeleton-shimmer h-3.5 w-14 rounded-md" />
          <div className="skeleton-shimmer h-11 w-full rounded-[12px]" />
        </div>
        <div className="space-y-2">
          <div className="skeleton-shimmer h-3.5 w-14 rounded-md" />
          <div className="skeleton-shimmer h-11 w-full rounded-[12px]" />
        </div>
        <div className="skeleton-shimmer h-11 w-full rounded-full mt-2" />
      </div>
    );
  }

  if (account) {
    return (
      <section
        aria-label="已登录状态"
        className="anim-rise rounded-[16px] border p-6 text-center space-y-4"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          boxShadow: "var(--shadow-card)",
        }}
      >
        <div
          className="w-12 h-12 mx-auto rounded-full grid place-items-center"
          style={{ backgroundColor: "var(--success-bg)", color: "var(--success)" }}
          aria-hidden="true"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </div>
        <div className="space-y-1">
          <h2 className="m-0 text-[17px] font-bold" style={{ color: "var(--text)" }}>
            当前已登录
          </h2>
          <p className="m-0 text-[13.5px] font-medium tabular-nums" style={{ color: "var(--text-2)" }}>
            {account.maskedEmail}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
          {returnTo ? (
            <Link
              href={returnTo}
              className="min-h-[44px] px-5 rounded-full inline-flex items-center justify-center text-[14px] font-semibold transition-transform active:scale-95"
              style={{
                backgroundColor: "var(--chip-active-bg)",
                color: "var(--chip-active-fg)",
              }}
            >
              返回股票基础知识
            </Link>
          ) : (
            <Link
              href="/me/security"
              className="min-h-[44px] px-5 rounded-full inline-flex items-center justify-center text-[14px] font-semibold transition-transform active:scale-95"
              style={{
                backgroundColor: "var(--chip-active-bg)",
                color: "var(--chip-active-fg)",
              }}
            >
              账号与安全
            </Link>
          )}
          <Link
            href="/me"
            className="min-h-[44px] px-5 rounded-full inline-flex items-center justify-center text-[14px] font-semibold transition-transform active:scale-95"
            style={{
              backgroundColor: "var(--subtle)",
              color: "var(--text-2)",
            }}
          >
            返回我的
          </Link>
        </div>
      </section>
    );
  }

  return (
    <AuthFlowCard initialMode={initialMode} onAuthenticated={handleAuthenticated} />
  );
}

export default function MeAuthPage() {
  return (
    <div style={{ backgroundColor: "var(--bg)", minHeight: "100vh" }}>
      <FloatingMastheadShell
        shellClassName="[--masthead-shell-max-width:540px]"
        frameClassName="grid grid-cols-[minmax(44px,1fr)_auto_minmax(44px,1fr)] items-center gap-2"
      >
        <Suspense
          fallback={
            <Link
              href="/me"
              aria-label="返回我的页面"
              className="justify-self-start w-11 h-11 rounded-full grid place-items-center floating-masthead-btn"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m15 18-6-6 6-6" />
              </svg>
            </Link>
          }
        >
          <AuthHeaderBackButton />
        </Suspense>

        <span
          className="floating-masthead-title text-[16px] font-bold tracking-[-0.015em] truncate"
          style={{ color: "var(--text)" }}
        >
          见势账号
        </span>

        <span aria-hidden="true" />
      </FloatingMastheadShell>

      <main className="app-shell pt-3 pb-12 max-w-[540px] flex flex-col gap-5">
        {/* Editorial Brand Masthead Accent */}
        <div className="anim-rise px-1 space-y-1.5">
          <div className="flex items-center">
            <span
              className="w-[3px] h-4 mr-2 rounded-sm shrink-0"
              style={{ backgroundColor: "var(--accent)" }}
              aria-hidden="true"
            />
            <span
              className="text-[20px] leading-6 font-bold tracking-[-0.02em]"
              style={{ color: "var(--text)" }}
            >
              {SITE_CONFIG.name}
            </span>
            <span
              className="ml-2 mt-[2px] text-[11px] leading-4 font-semibold tracking-[0.12em] uppercase"
              style={{ color: "var(--muted)" }}
            >
              {SITE_CONFIG.englishName}
            </span>
          </div>
          <p className="m-0 text-[13px] leading-[20px]" style={{ color: "var(--muted)" }}>
            跨设备云端同步收藏资讯、自选列表、大盘看板与阅读偏好。访客模式始终可免登录使用。
          </p>
        </div>

        <Suspense
          fallback={
            <div
              className="rounded-[16px] border p-6 space-y-4"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
              }}
            >
              <div className="skeleton-shimmer h-10 w-full rounded-full" />
              <div className="skeleton-shimmer h-11 w-full rounded-[12px]" />
              <div className="skeleton-shimmer h-11 w-full rounded-[12px]" />
            </div>
          }
        >
          <AuthPageInner />
        </Suspense>
      </main>
    </div>
  );
}
