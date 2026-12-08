"use client";

import React, { useEffect, useState } from "react";
import {
  ALL_MARKET_BOARDS,
  DEFAULT_BOARD_IDS,
  MAX_MARKET_BOARDS,
  type BoardCategory,
  type MarketIndexData,
} from "@/lib/market-data";

interface MarketBoardEditorSheetProps {
  open: boolean;
  selectedIds: string[];
  onChangeIds: (nextIds: string[]) => void;
  onClose: () => void;
}

const CATEGORIES: BoardCategory[] = ["A股指数", "港美及亚太", "热门板块"];

function formatSignedPct(val: number): string {
  return `${val > 0 ? "+" : ""}${val.toFixed(2)}%`;
}

export function MarketBoardEditorSheet({
  open,
  selectedIds,
  onChangeIds,
  onClose,
}: MarketBoardEditorSheetProps) {
  const [rendered, setRendered] = useState(false);
  const [visible, setVisible] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeCategory, setActiveCategory] = useState<BoardCategory>("A股指数");

  useEffect(() => {
    if (open) {
      setRendered(true);
      setScrolled(false);
      const frame = requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
      return () => cancelAnimationFrame(frame);
    }
    setVisible(false);
    const timer = window.setTimeout(() => setRendered(false), 400);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!rendered) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [rendered, onClose]);

  if (!rendered) return null;

  const selectedBoards = selectedIds
    .map((id) => ALL_MARKET_BOARDS.find((b) => b.id === id))
    .filter((b): b is MarketIndexData => Boolean(b));

  const isFull = selectedIds.length >= MAX_MARKET_BOARDS;
  const catBoards = ALL_MARKET_BOARDS.filter((b) => b.category === activeCategory);

  const handleRemove = (id: string) => {
    if (selectedIds.length <= 1) return;
    onChangeIds(selectedIds.filter((item) => item !== id));
  };

  const handleToggle = (id: string) => {
    if (selectedIds.includes(id)) {
      handleRemove(id);
      return;
    }
    if (selectedIds.length >= MAX_MARKET_BOARDS) return;
    onChangeIds([...selectedIds, id]);
  };

  const handleMoveUp = (idx: number) => {
    if (idx <= 0) return;
    const next = [...selectedIds];
    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
    onChangeIds(next);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="编辑展示板块"
      className="fixed inset-0 z-50 flex items-end justify-center"
    >
      <div
        onClick={onClose}
        aria-hidden="true"
        className="absolute inset-0 bg-black/35 backdrop-blur-[5px]"
        style={{
          opacity: visible ? 1 : 0,
          transition: "opacity 420ms var(--ease-apple-sheet)",
        }}
      />

      <div
        className="relative z-10 w-full md:max-w-[560px] h-[84dvh] rounded-t-[24px] overflow-hidden flex flex-col border-t md:border-x shadow-2xl"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          transform: visible ? "translate3d(0, 0, 0)" : "translate3d(0, 100%, 0)",
          transition: visible
            ? "transform 520ms var(--ease-apple-sheet)"
            : "transform 380ms var(--ease-apple-sheet)",
          willChange: "transform",
        }}
      >
        {/* Top handle + scroll veil */}
        <div className="relative z-20 shrink-0 flex justify-center pt-2.5 pb-1">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0"
            style={{
              backgroundColor: "var(--surface)",
              opacity: scrolled ? 0 : 1,
              transition: "opacity 420ms var(--ease-apple)",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-0 right-0 top-0 z-0 h-[68px]"
            style={{
              background: "var(--sheet-veil)",
              opacity: scrolled ? 1 : 0,
              transition: "opacity 440ms var(--ease-apple)",
            }}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭编辑板块"
            className="relative z-10 px-6 py-1.5 rounded-full cursor-pointer"
          >
            <span
              className="block w-10 h-1 rounded-full"
              style={{ backgroundColor: "var(--border-strong)" }}
            />
          </button>
        </div>

        {/* Title bar */}
        <div className="relative z-20 shrink-0 px-5 pb-3 flex items-center justify-between gap-3">
          <div>
            <h2 className="m-0 text-[18px] font-bold" style={{ color: "var(--text)" }}>
              编辑大盘板块
            </h2>
            <p className="m-0 mt-0.5 text-[12px] tabular-nums" style={{ color: "var(--muted)" }}>
              已选 {selectedIds.length} / {MAX_MARKET_BOARDS} 个（至少保留 1 个，最多 {MAX_MARKET_BOARDS} 个）
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onChangeIds(DEFAULT_BOARD_IDS)}
              className="h-8 px-3 rounded-full text-[12px] font-medium cursor-pointer transition-opacity active:opacity-70"
              style={{ backgroundColor: "var(--subtle)", color: "var(--text-2)" }}
            >
              恢复默认
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3.5 rounded-full text-[12.5px] font-semibold cursor-pointer transition-transform active:scale-95"
              style={{ backgroundColor: "var(--chip-active-bg)", color: "var(--chip-active-fg)" }}
            >
              完成
            </button>
          </div>
        </div>

        <div
          onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 8)}
          className="flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(28px+var(--safe-b))] space-y-5"
        >
          {/* Selected boards section */}
          <section className="space-y-2">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-semibold" style={{ color: "var(--text-2)" }}>
                当前展示（点击 × 移除）
              </span>
              {isFull && (
                <span
                  className="px-2 py-0.5 rounded-full text-[11px] font-medium"
                  style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                >
                  已达上限 {MAX_MARKET_BOARDS} 个
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {selectedBoards.map((board, idx) => {
                const up = board.change >= 0;
                const canRemove = selectedIds.length > 1;
                return (
                  <div
                    key={board.id}
                    className="rounded-[12px] border px-3 py-2 flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: "var(--bg)",
                      borderColor: "var(--border)",
                    }}
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold truncate" style={{ color: "var(--text)" }}>
                        {board.name}
                      </div>
                      <div
                        className="text-[11px] font-medium tabular-nums"
                        style={{ color: up ? "var(--bull-fg)" : "var(--bear-fg)" }}
                      >
                        {formatSignedPct(board.changePct)}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => handleMoveUp(idx)}
                          aria-label={`前移 ${board.name}`}
                          className="w-6 h-6 rounded-full grid place-items-center cursor-pointer transition-opacity active:opacity-65"
                          style={{ backgroundColor: "var(--surface)", color: "var(--muted)" }}
                        >
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                            <path d="m18 15-6-6-6 6" />
                          </svg>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!canRemove}
                        onClick={() => handleRemove(board.id)}
                        aria-label={`移除 ${board.name}`}
                        className="w-6 h-6 rounded-full grid place-items-center cursor-pointer transition-opacity active:opacity-65 disabled:opacity-35 disabled:cursor-not-allowed"
                        style={{ backgroundColor: "var(--surface)", color: "var(--muted)" }}
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                          <path d="M18 6 6 18M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Addable catalog section */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              {CATEGORIES.map((cat) => {
                const active = cat === activeCategory;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className="h-8 px-3.5 rounded-full text-[12.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? "var(--chip-active-bg)" : "var(--subtle)",
                      color: active ? "var(--chip-active-fg)" : "var(--text-2)",
                    }}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <div
              className="rounded-[14px] border overflow-hidden divide-y"
              style={{
                backgroundColor: "var(--bg)",
                borderColor: "var(--border)",
              }}
            >
              {catBoards.map((board) => {
                const added = selectedIds.includes(board.id);
                const up = board.change >= 0;
                const disabledAdd = !added && isFull;
                const disabledRemove = added && selectedIds.length <= 1;

                return (
                  <div
                    key={board.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                    style={{ borderColor: "var(--border)" }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13.5px] font-semibold truncate" style={{ color: "var(--text)" }}>
                          {board.name}
                        </span>
                        <span
                          className="text-[10.5px] px-1.5 py-0.5 rounded-full"
                          style={{ backgroundColor: "var(--surface)", color: "var(--muted)" }}
                        >
                          {board.market}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11.5px] tabular-nums">
                        <span style={{ color: "var(--muted)" }}>{board.code}</span>
                        <span style={{ color: "var(--text-2)" }}>
                          {board.price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                        <span
                          className="font-semibold"
                          style={{ color: up ? "var(--bull-fg)" : "var(--bear-fg)" }}
                        >
                          {formatSignedPct(board.changePct)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={disabledAdd || disabledRemove}
                      onClick={() => handleToggle(board.id)}
                      className="h-8 px-3 rounded-full text-[12px] font-semibold shrink-0 cursor-pointer transition-transform active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed"
                      style={
                        added
                          ? {
                              backgroundColor: "var(--surface)",
                              color: "var(--muted)",
                              border: "1px solid var(--border)",
                            }
                          : {
                              backgroundColor: "var(--brand-soft)",
                              color: "var(--brand)",
                            }
                      }
                    >
                      {added ? "已添加" : "+ 添加"}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
