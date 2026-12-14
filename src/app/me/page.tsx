"use client";

import { CourseBookIcon } from "@/components/CourseBookIcon";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAppState } from "@/components/AppProviders";
import { consumeMeFlashToast } from "@/components/auth/types";
import { DividendThermometerSheet } from "@/components/DividendThermometerSheet";
import { HistorySheet } from "@/components/HistorySheet";
import { Masthead } from "@/components/Masthead";
import { UserAvatar } from "@/components/UserAvatar";
import { SITE_CONFIG } from "@/lib/site-config";
import { stockBasicsLessons } from "@/lib/stock-basics/catalog";

function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
}) {
  const activeIdx = Math.max(
    0,
    options.findIndex((opt) => opt.value === value)
  );

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="relative grid h-[34px] p-[3px] rounded-full shrink-0"
      style={{
        gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
        backgroundColor: "var(--subtle)",
      }}
    >
      <div
        aria-hidden="true"
        className="absolute top-[3px] left-[3px] bottom-[3px] rounded-full pointer-events-none shadow-sm"
        style={{
          width: `calc((100% - 6px) / ${options.length})`,
          backgroundColor: "var(--surface)",
          transform: `translate3d(${activeIdx * 100}%, 0, 0)`,
          transition: "transform 420ms var(--ease-apple-spring)",
        }}
      />
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(opt.value)}
            className="relative z-10 h-[28px] px-2.5 rounded-full text-[12px] leading-none flex items-center justify-center whitespace-nowrap cursor-pointer transition-colors duration-200"
            style={{
              color: selected ? "var(--text)" : "var(--muted)",
              fontWeight: selected ? 600 : 500,
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

function ChevronRight() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ color: "var(--muted)" }}
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

export default function MePage() {
  const {
    theme,
    setTheme,
    marketColor,
    setMarketColor,
    fontSize,
    setFontSize,
    autoSummary,
    setAutoSummary,
    userName,
    userAvatar,
    bookmarks,
    historyIds,
    resetLocalData,
    cloudSyncMode,
    authStatus,
    account,
    accountAvailable,
    syncingState,
    hydrated,
  } = useAppState();

  const [thermometerOpen, setThermometerOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(location.search).get("sheet") === "saved") {
      setSavedOpen(true);
      window.history.replaceState(window.history.state, "", "/me");
    }
  }, []);
  const [historySheetOpen, setHistorySheetOpen] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!resetModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setResetModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [resetModalOpen]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = (msg: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToastMessage(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 8000);
  };

  useEffect(() => {
    const flash = consumeMeFlashToast();
    if (flash) {
      showToast(flash);
    }
  }, []);

  const handleConfirmReset = () => {
    resetLocalData();
    setResetModalOpen(false);
    showToast(
      account
        ? "已清除账号同步数据并恢复默认设置"
        : "已清除本地数据并恢复默认设置"
    );
  };

  const syncStatusText = syncingState
    ? "正在同步…"
    : cloudSyncMode === "cloudflare-d1"
      ? "云端已同步"
      : "离线缓存中";

  const syncStatusColor = syncingState
    ? "var(--brand)"
    : cloudSyncMode === "cloudflare-d1"
      ? "var(--success)"
      : "var(--muted)";

  return (
    <>
      <Masthead />
      <main className="app-shell pt-5 lg:pt-6 page-bottom-clearance flex flex-col gap-[24px] max-w-[720px]">
        {/* Unified Identity & Account Sync Card */}
        <section
          aria-label="个人名片与账号"
          className="anim-rise rounded-[14px] border overflow-hidden"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <div className="p-4 flex items-end justify-between gap-4">
            <div className="flex flex-col items-start gap-1.5 min-w-0">
              <UserAvatar name={userName} avatar={userAvatar} size="md" />
              <div
                className="text-[19px] leading-[25px] font-bold truncate max-w-full"
                style={{ color: "var(--text)" }}
              >
                {userName}
              </div>
              <div
                className="text-[12.5px] leading-[18px] tabular-nums"
                style={{ color: "var(--muted)" }}
              >
                收藏 {hydrated ? bookmarks.length : 0} · 浏览 {hydrated ? historyIds.length : 0}
              </div>
            </div>

            <Link
              href="/me/profile"
              className="h-9 px-4 rounded-full inline-flex items-center justify-center text-[13px] font-semibold shrink-0 transition-transform duration-200 active:scale-95"
              style={{
                backgroundColor: "var(--subtle)",
                color: "var(--text-2)",
              }}
            >
              编辑资料
            </Link>
          </div>

          <div className="border-t" style={{ borderColor: "var(--border)" }}>
            {authStatus === "loading" ? (
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="skeleton-shimmer h-3.5 w-36 rounded-md" />
                  <div className="skeleton-shimmer h-3 w-24 rounded-md" />
                </div>
                <div className="skeleton-shimmer h-8 w-20 rounded-full" />
              </div>
            ) : account ? (
              <Link
                href="/me/security"
                className="w-full min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 transition-colors active:opacity-75"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    aria-hidden="true"
                    className="w-8 h-8 rounded-[9px] grid place-items-center shrink-0"
                    style={{
                      backgroundColor: "var(--brand-soft)",
                      color: "var(--brand)",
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
                    >
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
                      <path d="m9 12 2 2 4-4" />
                    </svg>
                  </span>
                  <div className="min-w-0">
                    <div
                      className="text-[13.5px] font-semibold truncate tabular-nums"
                      style={{ color: "var(--text)" }}
                    >
                      {account.maskedEmail}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px]">
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: syncStatusColor }}
                      />
                      <span style={{ color: "var(--muted)" }}>{syncStatusText}</span>
                    </div>
                  </div>
                </div>
                <span className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[12.5px] font-medium" style={{ color: "var(--muted)" }}>
                    账号与安全
                  </span>
                  <ChevronRight />
                </span>
              </Link>
            ) : !accountAvailable ? (
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[13px] font-medium" style={{ color: "var(--text-2)" }}>
                    访客模式
                  </div>
                  <div className="text-[11.5px] mt-0.5" style={{ color: "var(--muted)" }}>
                    当前环境未开启云端账号，收藏与偏好保存在本机
                  </div>
                </div>
              </div>
            ) : (
              <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1 basis-[180px]">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[13.5px] font-semibold" style={{ color: "var(--text)" }}>
                      见势账号
                    </span>
                    <span
                      className="px-1.5 py-[1px] rounded-[5px] text-[10.5px] font-medium"
                      style={{
                        backgroundColor: "var(--subtle)",
                        color: "var(--muted)",
                      }}
                    >
                      访客模式
                    </span>
                  </div>
                  <div className="text-[12px] mt-0.5 leading-[18px]" style={{ color: "var(--muted)" }}>
                    {authStatus === "offline"
                      ? "当前离线，数据保存在本机，联网后可登录同步"
                      : "登录或注册，跨设备同步收藏、自选与阅读偏好"}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    href="/me/auth"
                    className="h-9 px-4 rounded-full inline-flex items-center justify-center text-[13px] font-semibold transition-transform duration-200 active:scale-95"
                    style={{
                      backgroundColor: "var(--chip-active-bg)",
                      color: "var(--chip-active-fg)",
                    }}
                  >
                    登录
                  </Link>
                  <Link
                    href="/me/auth?mode=register"
                    className="h-9 px-4 rounded-full inline-flex items-center justify-center text-[13px] font-semibold transition-transform duration-200 active:scale-95"
                    style={{
                      backgroundColor: "var(--brand-soft)",
                      color: "var(--brand)",
                    }}
                  >
                    注册
                  </Link>
                </div>
              </div>
            )}
          </div>
        </section>

        <section
          aria-label="市场工具"
          className="anim-rise flex flex-col gap-2"
          style={{ animationDelay: "60ms" }}
        >
          <h2
            className="m-0 px-1 text-[12.5px] font-semibold tracking-[0.02em]"
            style={{ color: "var(--muted)" }}
          >
            市场工具
          </h2>
          <div
            className="rounded-[14px] border overflow-hidden divide-y"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <button
              type="button"
              onClick={() => setThermometerOpen(true)}
              className="w-full min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors active:opacity-75"
              style={{ borderColor: "var(--border)" }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  aria-hidden="true"
                  className="w-9 h-9 rounded-[10px] grid place-items-center shrink-0"
                  style={{
                    backgroundColor: "var(--bull-bg)",
                    color: "var(--bull-fg)",
                  }}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0z" />
                  </svg>
                </span>
                <div className="min-w-0">
                  <div className="text-[14.5px] font-semibold" style={{ color: "var(--text)" }}>
                    红利温度计
                  </div>
                  <div className="text-[12px] mt-0.5 truncate" style={{ color: "var(--muted)" }}>
                    查看红利低波指数行情
                  </div>
                </div>
              </div>
              <span className="flex items-center gap-2 shrink-0">
                <ChevronRight />
              </span>
            </button>

            <Link
              href="/market"
              className="w-full min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors active:opacity-75"
              style={{ borderColor: "var(--border)" }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  aria-hidden="true"
                  className="w-9 h-9 rounded-[10px] grid place-items-center shrink-0"
                  style={{
                    backgroundColor: "var(--brand-soft)",
                    color: "var(--brand)",
                  }}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M3 17l6-6 4 4 8-8" />
                    <path d="M16 7h5v5" />
                  </svg>
                </span>
                <div className="min-w-0">
                  <div className="text-[14.5px] font-semibold" style={{ color: "var(--text)" }}>
                    大盘走势
                  </div>
                  <div className="text-[12px] mt-0.5 truncate" style={{ color: "var(--muted)" }}>
                    追踪A股、港股、美股核心宽基指数走势与宽度
                  </div>
                </div>
              </div>
              <span className="flex items-center gap-2 shrink-0">
                <ChevronRight />
              </span>
            </Link>

            <Link
              href="/me/stock-basics"
              className="w-full min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors active:opacity-75"
              style={{ borderColor: "var(--border)" }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="w-9 h-9 rounded-[10px] grid place-items-center shrink-0 bg-[var(--brand-soft)] text-[var(--brand)]"
                  aria-hidden="true"
                >
                  <CourseBookIcon />
                </span>
                <div className="min-w-0">
                  <div className="text-[14.5px] font-semibold text-[var(--text)]">股票基础知识</div>
                  <div className="text-[12px] mt-0.5 text-[var(--muted)]">{stockBasicsLessons.length} 节 · 交易、财报、估值与风险</div>
                </div>
              </div>
              <span className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] text-[var(--muted)]">付费课程</span>
                <ChevronRight />
              </span>
            </Link>
          </div>
        </section>

        {/* Group 1: Content & Records (clean, no counts) */}
        <section
          aria-label="内容与记录"
          className="anim-rise flex flex-col gap-2"
          style={{ animationDelay: "110ms" }}
        >
          <h2
            className="m-0 px-1 text-[12.5px] font-semibold tracking-[0.02em]"
            style={{ color: "var(--muted)" }}
          >
            内容与记录
          </h2>
          <div
            className="rounded-[14px] border overflow-hidden divide-y"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <button
              type="button"
              onClick={() => setHistorySheetOpen(true)}
              className="w-full min-h-[54px] px-4 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors active:opacity-75"
              style={{ borderColor: "var(--border)" }}
            >
              <span className="text-[14.5px] font-medium" style={{ color: "var(--text)" }}>
                最近浏览
              </span>
              <ChevronRight />
            </button>

            <button type="button"
              onClick={() => setSavedOpen(true)}
              className="w-full min-h-[54px] px-4 flex items-center justify-between gap-3 transition-colors active:opacity-75"
              style={{ borderColor: "var(--border)" }}
            >
              <span className="text-[14.5px] font-medium" style={{ color: "var(--text)" }}>
                我的收藏
              </span>
              <ChevronRight />
            </button>
          </div>
        </section>

        {/* Group 2: Reading & Display Preferences */}
        <section
          aria-label="阅读与显示"
          className="anim-rise flex flex-col gap-2"
          style={{ animationDelay: "160ms" }}
        >
          <h2
            className="m-0 px-1 text-[12.5px] font-semibold tracking-[0.02em]"
            style={{ color: "var(--muted)" }}
          >
            阅读与显示
          </h2>
          <div
            className="rounded-[14px] border overflow-hidden divide-y"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <div
              className="min-h-[54px] px-4 py-2.5 flex items-center justify-between gap-3"
              style={{ borderColor: "var(--border)" }}
            >
              <span className="text-[14.5px] font-medium" style={{ color: "var(--text)" }}>
                外观主题
              </span>
              <SegmentedControl
                ariaLabel="外观主题"
                value={theme}
                onChange={setTheme}
                options={[
                  { value: "light", label: "浅色" },
                  { value: "dark", label: "深色" },
                  { value: "system", label: "跟随系统" },
                ]}
              />
            </div>

            <div
              className="min-h-[54px] px-4 py-2.5 flex items-center justify-between gap-3"
              style={{ borderColor: "var(--border)" }}
            >
              <span className="text-[14.5px] font-medium" style={{ color: "var(--text)" }}>
                利好 / 利空配色
              </span>
              <SegmentedControl
                ariaLabel="利好利空配色"
                value={marketColor}
                onChange={setMarketColor}
                options={[
                  { value: "cn", label: "红涨绿跌" },
                  { value: "global", label: "绿涨红跌" },
                ]}
              />
            </div>

            <div
              className="min-h-[54px] px-4 py-2.5 flex items-center justify-between gap-3"
              style={{ borderColor: "var(--border)" }}
            >
              <span className="text-[14.5px] font-medium" style={{ color: "var(--text)" }}>
                正文字号
              </span>
              <SegmentedControl
                ariaLabel="正文字号"
                value={fontSize}
                onChange={setFontSize}
                options={[
                  { value: "normal", label: "标准" },
                  { value: "large", label: "偏大" },
                ]}
              />
            </div>

            <div
              className="min-h-[54px] px-4 py-2.5 flex items-center justify-between gap-3"
              style={{ borderColor: "var(--border)" }}
            >
              <span className="text-[14.5px] font-medium" style={{ color: "var(--text)" }}>
                要点速览自动总结
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={autoSummary}
                aria-label="要点速览自动总结"
                onClick={() => setAutoSummary(!autoSummary)}
                className="shrink-0 relative w-[44px] h-[26px] rounded-full p-[2px] transition-colors duration-300 cursor-pointer"
                style={{
                  backgroundColor: autoSummary ? "var(--switch-on)" : "var(--border-strong)",
                }}
              >
                <span
                  className="block w-[22px] h-[22px] rounded-full shadow-sm"
                  style={{
                    backgroundColor: autoSummary ? "var(--switch-thumb)" : "#fff",
                    transform: autoSummary ? "translate3d(18px, 0, 0)" : "translate3d(0, 0, 0)",
                    transition: "transform 340ms var(--ease-apple-spring)",
                  }}
                />
              </button>
            </div>
          </div>
        </section>

        {/* Group 3: Data Management */}
        <section
          aria-label="数据管理"
          className="anim-rise flex flex-col gap-2"
          style={{ animationDelay: "200ms" }}
        >
          <h2
            className="m-0 px-1 text-[12.5px] font-semibold tracking-[0.02em]"
            style={{ color: "var(--muted)" }}
          >
            数据管理
          </h2>
          <div
            className="rounded-[14px] border overflow-hidden"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <button
              type="button"
              onClick={() => setResetModalOpen(true)}
              className="w-full min-h-[52px] px-4 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors active:opacity-75"
            >
              <span className="text-[14.5px] font-medium" style={{ color: "var(--danger)" }}>
                {account ? "清除账号同步数据与偏好" : "清除本地数据与偏好"}
              </span>
              <ChevronRight />
            </button>
          </div>
        </section>

        {/* Minimalist Disclaimer Footer */}
        <footer
          className="anim-rise px-1 pt-1 text-center space-y-1"
          style={{ animationDelay: "240ms", color: "var(--muted)" }}
        >
          <div className="text-[12px] font-medium">
            {SITE_CONFIG.name}{" "}
            <span className="tracking-[0.08em] uppercase">{SITE_CONFIG.englishName}</span> ·{" "}
            {SITE_CONFIG.version}
          </div>
          <p className="m-0 text-[11.5px] leading-[18px] max-w-[420px] mx-auto">
            资讯内容整理自公开官方披露与权威财经媒体，仅供参考，不构成任何投资建议。
          </p>
        </footer>
      </main>

      {/* Bottom Sheets */}
      <DividendThermometerSheet
        open={thermometerOpen}
        onClose={() => setThermometerOpen(false)}
      />
      <HistorySheet saved open={savedOpen} onClose={() => setSavedOpen(false)} />
      <HistorySheet
        open={historySheetOpen}
        onClose={() => setHistorySheetOpen(false)}
        onCleared={() => showToast("已清空最近浏览记录")}
      />

      {/* Clear Local Data Confirmation Modal */}
      {resetModalOpen && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="清除本地缓存"
          className="fixed inset-0 z-50 flex items-center justify-center px-6"
        >
          <div
            onClick={() => setResetModalOpen(false)}
            aria-hidden="true"
            className="absolute inset-0 bg-black/35 backdrop-blur-[4px]"
          />
          <div
            className="anim-card-swap relative z-10 w-full max-w-[320px] rounded-[20px] border p-5 text-center shadow-2xl"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <h2 className="m-0 text-[17px] font-bold" style={{ color: "var(--text)" }}>
              {account ? "清除账号同步数据？" : "清除访客数据？"}
            </h2>
            <p className="m-0 mt-2 text-[13.5px] leading-[21px]" style={{ color: "var(--muted)" }}>
              {account
                ? `将清空当前账号（${account.maskedEmail}）在所有已登录设备上的收藏、浏览历史与显示偏好，不会退出或删除账号。此操作不可恢复。`
                : "将清空本机访客模式下的收藏、浏览历史与显示偏好，不影响其他账号数据。此操作不可恢复。"}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                className="min-h-[44px] rounded-full text-[14px] font-semibold transition-transform active:scale-95"
                style={{ backgroundColor: "var(--subtle)", color: "var(--text-2)" }}
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                className="min-h-[44px] rounded-full text-[14px] font-semibold text-white transition-transform active:scale-95"
                style={{ backgroundColor: "#DC2626" }}
              >
                确认清除
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Consistent 8-second Top-Center Toast (36px from top) */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="anim-toast-drop glass-toast fixed left-1/2 top-[36px] z-50 flex items-center gap-2 px-4 h-10 rounded-full"
        >
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ backgroundColor: "var(--brand)" }}
            aria-hidden="true"
          />
          <span
            className="text-[13px] font-medium whitespace-nowrap"
            style={{ color: "var(--text)" }}
          >
            {toastMessage}
          </span>
        </div>
      )}
    </>
  );
}
