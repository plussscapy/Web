"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAppState } from "@/components/AppProviders";
import { DividendThermometerSheet } from "@/components/DividendThermometerSheet";
import { HistorySheet } from "@/components/HistorySheet";
import { MARKET_TREND_SUMMARY } from "@/components/MarketTrendView";
import { Masthead } from "@/components/Masthead";
import { UserAvatar } from "@/components/UserAvatar";
import { SITE_CONFIG } from "@/lib/site-config";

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
    hydrated,
  } = useAppState();

  const [thermometerOpen, setThermometerOpen] = useState(false);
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

  const handleConfirmReset = () => {
    resetLocalData();
    setResetModalOpen(false);
    showToast("已清除本地缓存并恢复默认设置");
  };

  return (
    <>
      <Masthead />
      <main className="app-shell pt-5 lg:pt-6 page-bottom-clearance flex flex-col gap-[24px] max-w-[720px]">
        {/* Vertical Avatar -> Name -> Bookmarks & Views Profile Card with Bottom-Aligned Action Button */}
        <section
          aria-label="个人名片"
          className="anim-rise rounded-[14px] border p-4 flex items-end justify-between gap-4"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
            boxShadow: "var(--shadow-card)",
          }}
        >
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
        </section>

        {/* Featured Market Tools: Dividend Thermometer & Market Trend */}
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
                    感受红利赛道行情变化，把握投资信号
                  </div>
                </div>
              </div>
              <span className="flex items-center gap-2 shrink-0">
                <span
                  className="px-2 py-0.5 rounded-full text-[11.5px] font-semibold tabular-nums"
                  style={{
                    backgroundColor: "var(--bull-bg)",
                    color: "var(--bull-fg)",
                  }}
                >
                  90°C 高温
                </span>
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
                <span
                  className="px-2 py-0.5 rounded-full text-[11.5px] font-semibold tabular-nums"
                  style={{
                    backgroundColor: MARKET_TREND_SUMMARY.isUp ? "var(--bull-bg)" : "var(--bear-bg)",
                    color: MARKET_TREND_SUMMARY.isUp ? "var(--bull-fg)" : "var(--bear-fg)",
                  }}
                >
                  {MARKET_TREND_SUMMARY.badgeText}
                </span>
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

            <Link
              href="/saved"
              className="w-full min-h-[54px] px-4 flex items-center justify-between gap-3 transition-colors active:opacity-75"
              style={{ borderColor: "var(--border)" }}
            >
              <span className="text-[14.5px] font-medium" style={{ color: "var(--text)" }}>
                我的收藏
              </span>
              <ChevronRight />
            </Link>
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
                  backgroundColor: autoSummary ? "var(--brand)" : "var(--border-strong)",
                }}
              >
                <span
                  className="block w-[22px] h-[22px] rounded-full bg-white shadow-sm"
                  style={{
                    transform: autoSummary ? "translate3d(18px, 0, 0)" : "translate3d(0, 0, 0)",
                    transition: "transform 340ms var(--ease-apple-spring)",
                  }}
                />
              </button>
            </div>
          </div>
        </section>

        {/* Group 3: Local Data Cleanup */}
        <section
          aria-label="数据管理"
          className="anim-rise flex flex-col gap-2"
          style={{ animationDelay: "200ms" }}
        >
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
              <span className="text-[14.5px] font-medium" style={{ color: "#DC2626" }}>
                清除本地缓存与偏好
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
            {SITE_CONFIG.name} · {SITE_CONFIG.version}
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
              清除全部本地数据？
            </h2>
            <p className="m-0 mt-2 text-[13.5px] leading-[21px]" style={{ color: "var(--muted)" }}>
              清除后不可恢复，将清空收藏、浏览历史并恢复默认显示偏好。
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
          className="anim-toast-drop fixed left-1/2 top-[36px] z-50 flex items-center gap-2 px-4 h-10 rounded-full border backdrop-blur-xl shadow-lg"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
          }}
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
