"use client";

import React, { useEffect, useRef, useState } from "react";
import { RollingPrice } from "@/components/RollingPrice";
import { useSheetDragDismiss } from "@/components/useSheetDragDismiss";
import {
  FEATURED_MARKET_BOARD_COUNT,
  type MarketIndexData,
  type TrendPoint,
} from "@/lib/market-data";

interface MarketFollowedBoardsSheetProps {
  open: boolean;
  boards: MarketIndexData[];
  selectedId: string;
  featuredLimit?: number;
  bullHex: string;
  bearHex: string;
  onSelect: (id: string) => void;
  onOpenEditor: () => void;
  onBrowseAll?: () => void;
  onClose: () => void;
}

function formatPrice(val: number): string {
  return val.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatSignedPct(val: number): string {
  return `${val > 0 ? "+" : ""}${val.toFixed(2)}%`;
}

function SheetSparkline({ points, color }: { points: TrendPoint[]; color: string }) {
  if (!points.length) {
    return <span className="w-[52px] h-[20px] shrink-0" aria-hidden="true" />;
  }
  const vals = points.map((p) => p.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = Math.max(max - min, 0.01);
  const w = 52;
  const h = 20;
  const d = points
    .map((p, i) => {
      const x = points.length <= 1 ? 0 : (i / (points.length - 1)) * w;
      const y = h - 2 - ((p.value - min) / span) * (h - 4);
      return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="shrink-0">
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MarketFollowedBoardsSheet({
  open,
  boards,
  selectedId,
  featuredLimit = FEATURED_MARKET_BOARD_COUNT,
  bullHex,
  bearHex,
  onSelect,
  onOpenEditor,
  onBrowseAll,
  onClose,
}: MarketFollowedBoardsSheetProps) {
  const [rendered, setRendered] = useState(false);
  const [visible, setVisible] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const {
    handleProps,
    sheetTouchProps,
    sheetTransform,
    sheetTransition,
    backdropOpacity,
    backdropTransition,
  } = useSheetDragDismiss({ open, visible, onDismiss: onClose, scrollRef });

  useEffect(() => {
    if (open) {
      prevFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setRendered(true);
      setScrolled(false);
      const frame = requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setVisible(true);
          closeBtnRef.current?.focus();
        });
      });
      return () => cancelAnimationFrame(frame);
    }
    setVisible(false);
    const timer = window.setTimeout(() => {
      setRendered(false);
      prevFocusRef.current?.focus();
      prevFocusRef.current = null;
    }, 380);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!rendered) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [rendered, onClose]);

  if (!rendered) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="全部关注板块"
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center"
    >
      <div
        onClick={onClose}
        aria-hidden="true"
        className="absolute inset-0 bg-black/35 backdrop-blur-[5px]"
        style={{
          opacity: backdropOpacity,
          transition: backdropTransition,
        }}
      />

      <div
        {...sheetTouchProps}
        className="relative z-10 w-full md:max-w-[560px] h-[80dvh] md:h-[min(680px,82dvh)] rounded-t-[24px] md:rounded-[24px] overflow-hidden flex flex-col border-t md:border shadow-2xl"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          transform: sheetTransform,
          transition: sheetTransition,
          willChange: "transform",
        }}
      >
        {/* Top handle */}
        <div
          {...handleProps}
          className="relative z-20 shrink-0 flex justify-center pt-2.5 pb-1 touch-none cursor-grab active:cursor-grabbing"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0"
            style={{
              backgroundColor: "var(--surface)",
              opacity: scrolled ? 0 : 1,
              transition: "opacity 360ms var(--ease-apple)",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-0 right-0 top-0 z-0 h-[64px]"
            style={{
              background: "var(--sheet-veil)",
              opacity: scrolled ? 1 : 0,
              transition: "opacity 360ms var(--ease-apple)",
            }}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭全部关注"
            className="relative z-10 px-6 py-1.5 rounded-full cursor-pointer"
          >
            <span
              className="block w-10 h-1 rounded-full"
              style={{ backgroundColor: "var(--border-strong)" }}
            />
          </button>
        </div>

        {/* Header */}
        <div className="relative z-20 shrink-0 px-5 pb-3 flex items-center justify-between gap-3">
          <div>
            <h2 className="m-0 text-[18px] font-bold" style={{ color: "var(--text)" }}>
              全部关注
            </h2>
            <p className="m-0 mt-0.5 text-[12px] tabular-nums" style={{ color: "var(--muted)" }}>
              共关注 {boards.length} 项 · 前 {featuredLimit} 项在首页展示，点击任意一项切换走势图
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenEditor();
              }}
              className="h-8 px-3 rounded-full text-[12px] font-semibold cursor-pointer border transition-transform active:scale-95"
              style={{
                backgroundColor: "var(--brand-soft)",
                borderColor: "var(--brand-ring)",
                color: "var(--brand)",
              }}
            >
              编辑排序
            </button>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="关闭"
              className="w-8 h-8 rounded-full grid place-items-center cursor-pointer transition-opacity active:opacity-70"
              style={{ backgroundColor: "var(--subtle)", color: "var(--text-2)" }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* List */}
        <div
          ref={scrollRef}
          onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 8)}
          className="flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(28px+var(--safe-b))] space-y-2"
        >
          {boards.map((board, index) => {
            const active = board.id === selectedId;
            const isFeatured = index < featuredLimit;
            const up = board.change >= 0;
            const hasQuote = board.quoteMode !== "unavailable" && board.price > 0;

            return (
              <button
                key={board.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  onSelect(board.id);
                  onClose();
                }}
                className="w-full rounded-[14px] border px-3.5 py-2.5 text-left flex items-center justify-between gap-3 cursor-pointer transition-all duration-200 active:scale-[0.99]"
                style={{
                  backgroundColor: active ? "var(--brand-soft)" : "var(--bg)",
                  borderColor: active ? "var(--brand)" : "var(--border)",
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-5 h-5 rounded-md text-[11px] font-bold tabular-nums grid place-items-center shrink-0"
                    style={{
                      backgroundColor: isFeatured ? "var(--brand-soft)" : "var(--subtle)",
                      color: isFeatured ? "var(--brand)" : "var(--muted)",
                    }}
                  >
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[14px] font-semibold truncate" style={{ color: "var(--text)" }}>
                        {board.name}
                      </span>
                      <span
                        className="text-[10.5px] px-1.5 py-0.5 rounded-full font-medium shrink-0"
                        style={{
                          backgroundColor: active ? "var(--surface)" : "var(--subtle)",
                          color: "var(--muted)",
                        }}
                      >
                        {board.market}
                      </span>
                      {isFeatured && (
                        <span
                          className="text-[10px] px-1.5 py-0.5 rounded-full font-semibold shrink-0"
                          style={{
                            backgroundColor: "var(--brand-soft)",
                            color: "var(--brand)",
                          }}
                        >
                          首页
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11.5px] tabular-nums" style={{ color: "var(--muted)" }}>
                      {board.code}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <SheetSparkline points={board.series["1d"]} color={up ? bullHex : bearHex} />
                  <div className="text-right min-w-[78px]">
                    <div className="text-[14.5px] font-bold leading-tight" style={{ color: "var(--text)" }}>
                      <RollingPrice
                        value={hasQuote ? formatPrice(board.price) : "—"}
                        identityKey={board.id}
                      />
                    </div>
                    <div
                      className="mt-0.5 text-[11.5px] font-semibold tabular-nums"
                      style={{ color: hasQuote ? (up ? "var(--bull-fg)" : "var(--bear-fg)") : "var(--muted)" }}
                    >
                      {hasQuote ? formatSignedPct(board.changePct) : "—"}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}

          {onBrowseAll && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onBrowseAll();
              }}
              className="w-full mt-2 rounded-[14px] border border-dashed px-3.5 py-2.5 text-center text-[12.5px] font-semibold cursor-pointer transition-opacity active:opacity-75"
              style={{
                backgroundColor: "transparent",
                borderColor: "var(--border-strong)",
                color: "var(--brand)",
              }}
            >
              浏览全部市场指数与行业板块 →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
