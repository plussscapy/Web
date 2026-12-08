"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useAppState } from "@/components/AppProviders";
import { EditorialCover } from "@/components/EditorialCover";
import { Masthead } from "@/components/Masthead";
import type { Article } from "@/lib/types";

type SavedFilter = "all" | "bullish" | "bearish" | "primary";

type PendingDelete =
  | { kind: "single"; id: string; title: string }
  | { kind: "all"; count: number };

const SWIPE_ACTION_WIDTH = 76;

const SAVED_FILTERS: { key: SavedFilter; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "bullish", label: "利好" },
  { key: "bearish", label: "利空" },
  { key: "primary", label: "官方" },
];

function SavedFilterBar({
  active,
  onSelect,
}: {
  active: SavedFilter;
  onSelect: (filter: SavedFilter) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const pillRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const measure = useCallback(() => {
    const track = trackRef.current;
    const pill = pillRefs.current[active];
    if (!track || !pill) return;
    const trackRect = track.getBoundingClientRect();
    const pillRect = pill.getBoundingClientRect();
    setIndicator({
      left: pillRect.left - trackRect.left + track.scrollLeft,
      width: pillRect.width,
      ready: true,
    });
  }, [active]);

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  return (
    <nav aria-label="收藏筛选" className="-my-1.5">
      <div
        ref={trackRef}
        className="relative h-11 flex items-center gap-1.5 overflow-x-auto no-scrollbar isolate"
      >
        {indicator.ready && (
          <div
            aria-hidden="true"
            className="absolute top-1/2 left-0 h-[30px] rounded-full pointer-events-none z-10"
            style={{
              width: `${indicator.width}px`,
              transform: `translate3d(${indicator.left}px, -50%, 0)`,
              backgroundColor: "var(--chip-active-bg)",
              transition:
                "transform 480ms var(--ease-apple-spring), width 440ms var(--ease-apple-spring), background-color 240ms var(--ease-apple)",
            }}
          />
        )}

        {SAVED_FILTERS.map((item) => {
          const isActive = item.key === active;
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelect(item.key)}
              className="min-h-[44px] inline-flex items-center shrink-0 cursor-pointer"
            >
              <span
                ref={(el) => {
                  pillRefs.current[item.key] = el;
                }}
                className="relative h-[30px] px-3 rounded-full inline-flex items-center text-[13px] leading-[18px] whitespace-nowrap"
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full z-0"
                  style={{
                    backgroundColor:
                      !indicator.ready && isActive ? "var(--chip-active-bg)" : "var(--subtle)",
                  }}
                />
                <span
                  className="relative z-20 transition-colors duration-200"
                  style={{
                    color: isActive ? "var(--chip-active-fg)" : "var(--text-2)",
                    fontWeight: isActive ? 600 : 500,
                  }}
                >
                  {item.label}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function SavedListCard({
  article,
  managing,
  isSwipedOpen,
  onSwipeOpenChange,
  onOpen,
  onRemove,
}: {
  article: Article;
  managing: boolean;
  isSwipedOpen: boolean;
  onSwipeOpenChange: (open: boolean) => void;
  onOpen: () => void;
  onRemove: () => void;
}) {
  const [offsetX, setOffsetX] = useState(0);
  const [swiping, setSwiping] = useState(false);

  const gestureRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    startOffset: number;
    startTime: number;
    axis: "none" | "x" | "y";
    suppressClick: boolean;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    startOffset: 0,
    startTime: 0,
    axis: "none",
    suppressClick: false,
  });

  // Sync controlled open/closed state (single-open accordion + exit managing reset)
  useEffect(() => {
    if (managing) {
      setOffsetX(0);
      setSwiping(false);
      return;
    }
    if (!swiping) {
      setOffsetX(isSwipedOpen ? -SWIPE_ACTION_WIDTH : 0);
    }
  }, [isSwipedOpen, managing, swiping]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (managing || e.button !== 0) return;
    gestureRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startOffset: isSwipedOpen ? -SWIPE_ACTION_WIDTH : 0,
      startTime: Date.now(),
      axis: "none",
      suppressClick: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active || g.pointerId !== e.pointerId || managing) return;

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;

    if (g.axis === "none") {
      if (Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.1) {
        g.axis = "y";
        g.active = false;
        return;
      }
      g.axis = "x";
      g.suppressClick = true;
      setSwiping(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    }

    if (g.axis !== "x") return;

    const raw = g.startOffset + dx;
    let clamped = raw;
    if (raw > 0) {
      clamped = raw * 0.18;
    } else if (raw < -SWIPE_ACTION_WIDTH) {
      clamped = -SWIPE_ACTION_WIDTH + (raw + SWIPE_ACTION_WIDTH) * 0.25;
    }
    setOffsetX(clamped);
  };

  const finishSwipe = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active || g.pointerId !== e.pointerId) return;

    const wasHorizontal = g.axis === "x";
    if (wasHorizontal && e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const dx = e.clientX - g.startX;
    const elapsed = Math.max(Date.now() - g.startTime, 1);
    const velocityX = dx / elapsed;

    g.active = false;
    g.axis = "none";
    setSwiping(false);

    if (!wasHorizontal) return;

    const shouldOpen = offsetX < -SWIPE_ACTION_WIDTH * 0.45 || velocityX < -0.38;
    const shouldClose = velocityX > 0.35;
    const nextOpen = shouldClose ? false : shouldOpen;

    setOffsetX(nextOpen ? -SWIPE_ACTION_WIDTH : 0);
    onSwipeOpenChange(nextOpen);
  };

  const handleCardClick = () => {
    if (gestureRef.current.suppressClick) {
      gestureRef.current.suppressClick = false;
      return;
    }
    if (isSwipedOpen) {
      onSwipeOpenChange(false);
      return;
    }
    onOpen();
  };

  const revealProgress = Math.min(1, Math.max(0, -offsetX / SWIPE_ACTION_WIDTH));
  const isRevealing = revealProgress > 0.01;

  return (
    <div
      className="relative rounded-[12px] overflow-hidden border"
      style={{
        borderColor: "var(--border)",
        boxShadow: "var(--shadow-card)",
      }}
    >
      {/* Revealed swipe-left delete action: exact same height as photo & card, zero seam */}
      {!managing && (
        <div
          aria-hidden={!isSwipedOpen}
          className="absolute inset-y-0 right-0 flex items-center justify-end"
          style={{
            width: `${SWIPE_ACTION_WIDTH + 24}px`,
            backgroundColor: "#DC2626",
            opacity: isRevealing ? 1 : 0,
            pointerEvents: isSwipedOpen ? "auto" : "none",
            transition: swiping ? "none" : "opacity 220ms var(--ease-apple)",
          }}
        >
          <button
            type="button"
            tabIndex={isSwipedOpen ? 0 : -1}
            onClick={() => {
              onSwipeOpenChange(false);
              onRemove();
            }}
            aria-label={`删除收藏：${article.title}`}
            className="h-full flex flex-col items-center justify-center gap-1 text-white cursor-pointer active:scale-90 transition-transform duration-150"
            style={{
              width: `${SWIPE_ACTION_WIDTH}px`,
              transform: `scale(${0.78 + revealProgress * 0.22})`,
              transition: swiping ? "none" : "transform 360ms var(--ease-apple-spring)",
            }}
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
              <path d="M3 6h18" />
              <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
              <path d="M10 11v6M14 11v6" />
            </svg>
          </button>
        </div>
      )}

      {/* Draggable foreground card: borderless internally so photo edge & height align 1:1 with delete zone */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishSwipe}
        onPointerCancel={finishSwipe}
        className="group relative z-10 overflow-hidden flex items-stretch touch-pan-y select-none"
        style={{
          backgroundColor: "var(--surface)",
          transform: `translate3d(${offsetX.toFixed(1)}px, 0, 0)`,
          transition: swiping
            ? "none"
            : "transform 440ms var(--ease-apple-spring)",
          willChange: "transform",
        }}
      >
        <button
          type="button"
          onClick={handleCardClick}
          className="flex-1 min-w-0 flex items-stretch text-left cursor-pointer"
        >
          <div className="flex-1 min-w-0 p-3.5 flex flex-col justify-between gap-2">
            <div className="space-y-1.5">
              <h3
                className="m-0 text-[15px] leading-[21px] font-semibold line-clamp-2-zh no-underline"
                style={{ color: "var(--text)" }}
              >
                {article.sentiment && (
                  <span
                    className="inline-flex items-center align-[1px] mr-1.5 px-1.5 py-[1px] rounded-[4px] text-[10.5px] leading-[15px] font-semibold"
                    style={{
                      backgroundColor:
                        article.sentiment === "bullish" ? "var(--bull-bg)" : "var(--bear-bg)",
                      color:
                        article.sentiment === "bullish" ? "var(--bull-fg)" : "var(--bear-fg)",
                    }}
                  >
                    {article.sentiment === "bullish" ? "利好" : "利空"}
                  </span>
                )}
                {article.title}
              </h3>

              <p
                className={`m-0 text-[12.5px] leading-[18px] ${
                  article.cover ? "truncate" : "line-clamp-2-zh"
                }`}
                style={{ color: "var(--text-2)" }}
              >
                {article.subtitle || article.excerpt}
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5 text-[12px] leading-4 min-w-0">
              <span className="flex items-center gap-1.5 min-w-0">
                {article.sourceTier === "primary" && (
                  <span
                    className="px-1.5 py-[1px] rounded-[4px] text-[10px] leading-[13px] font-semibold shrink-0"
                    style={{
                      backgroundColor: "var(--brand-soft)",
                      color: "var(--brand)",
                    }}
                  >
                    官方
                  </span>
                )}
                <span className="font-medium truncate" style={{ color: "var(--text-2)" }}>
                  {article.source}
                </span>
                <span className="shrink-0" style={{ color: "var(--muted)" }}>
                  · {article.channel}
                </span>
              </span>
              <span className="shrink-0 tabular-nums" style={{ color: "var(--muted)" }}>
                {article.publishedLabel}
              </span>
            </div>
          </div>

          {article.cover && !managing && (
            <div className="w-[104px] sm:w-[116px] shrink-0 self-stretch overflow-hidden">
              <EditorialCover cover={article.cover} variant="thumb" />
            </div>
          )}
        </button>

        {managing && (
          <div
            className="shrink-0 flex items-center pr-2.5 pl-1 border-l"
            style={{ borderColor: "var(--border)" }}
          >
            <button
              type="button"
              onClick={onRemove}
              aria-label={`移除收藏：${article.title}`}
              className="min-w-[44px] min-h-[44px] rounded-full grid place-items-center transition-transform duration-200 active:scale-90"
              style={{ color: "var(--bull-fg)" }}
            >
              <span
                className="w-8 h-8 rounded-full grid place-items-center"
                style={{ backgroundColor: "var(--bull-bg)" }}
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                >
                  <path d="M5 12h14" />
                </svg>
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function SavedPage() {
  const { articles: allArticles, bookmarks, toggleBookmark, clearBookmarks, openArticle, hydrated } = useAppState();
  const [filter, setFilter] = useState<SavedFilter>("all");
  const [managing, setManaging] = useState(false);
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const savedArticles = useMemo(
    () =>
      bookmarks
        .map((id) => allArticles.find((article) => article.id === id))
        .filter((item): item is Article => Boolean(item)),
    [bookmarks, allArticles]
  );

  const filteredArticles = useMemo(() => {
    return savedArticles.filter((article) => {
      if (filter === "all") return true;
      if (filter === "primary") return article.sourceTier === "primary";
      return article.sentiment === filter;
    });
  }, [savedArticles, filter]);

  useEffect(() => {
    if (savedArticles.length === 0 && managing) {
      setManaging(false);
    }
  }, [savedArticles.length, managing]);

  useEffect(() => {
    if (managing) setOpenSwipeId(null);
  }, [managing]);

  useEffect(() => {
    setOpenSwipeId(null);
  }, [filter]);

  useEffect(() => {
    if (!pendingDelete) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPendingDelete(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pendingDelete]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = (message: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToastMessage(message);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 8000);
  };

  const confirmDelete = () => {
    if (!pendingDelete) return;
    if (pendingDelete.kind === "single") {
      toggleBookmark(pendingDelete.id);
      setOpenSwipeId(null);
      setPendingDelete(null);
      showToast("已移除收藏");
    } else {
      const count = pendingDelete.count;
      clearBookmarks();
      setOpenSwipeId(null);
      setManaging(false);
      setPendingDelete(null);
      showToast(`已清空 ${count} 篇收藏`);
    }
  };

  return (
    <>
      <Masthead />
      <main className="app-shell pt-5 lg:pt-6 page-bottom-clearance flex flex-col gap-[24px]">
        {/* Editorial Page Header aligned with Homepage 32px display scale */}
        <section className="anim-rise flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p
              className="m-0 text-[15px] leading-[22px] font-medium"
              style={{ color: "var(--muted)" }}
            >
              {hydrated && savedArticles.length > 0
                ? `共 ${savedArticles.length} 篇已存资讯`
                : "个人阅读清单"}
            </p>
            <h1
              className="m-0 mt-1 text-[32px] leading-[40px] font-bold tracking-[-0.025em]"
              style={{ color: "var(--text)" }}
            >
              我的收藏
            </h1>
          </div>

          {hydrated && savedArticles.length > 0 && (
            <div className="flex items-center gap-1.5 shrink-0 pb-1">
              {managing && (
                <button
                  type="button"
                  onClick={() =>
                    setPendingDelete({ kind: "all", count: savedArticles.length })
                  }
                  className="h-9 px-3.5 rounded-full text-[13px] font-semibold transition-transform duration-200 active:scale-95"
                  style={{
                    backgroundColor: "var(--bull-bg)",
                    color: "var(--bull-fg)",
                  }}
                >
                  全部清空
                </button>
              )}
              <button
                type="button"
                onClick={() => setManaging((prev) => !prev)}
                className="h-9 px-3.5 rounded-full text-[13px] font-semibold transition-all duration-200 active:scale-95"
                style={{
                  backgroundColor: managing ? "var(--chip-active-bg)" : "var(--subtle)",
                  color: managing ? "var(--chip-active-fg)" : "var(--text-2)",
                }}
              >
                {managing ? "完成" : "管理"}
              </button>
            </div>
          )}
        </section>

        {!hydrated ? (
          <div className="py-16 text-center text-[13px]" style={{ color: "var(--muted)" }}>
            正在读取收藏…
          </div>
        ) : savedArticles.length > 0 ? (
          <section
            aria-label="收藏资讯列表"
            className="anim-rise flex flex-col gap-3"
            style={{ animationDelay: "70ms" }}
          >
            <SavedFilterBar active={filter} onSelect={setFilter} />

            {filteredArticles.length > 0 ? (
              <div key={filter} className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:gap-3.5">
                {filteredArticles.map((article, idx) => (
                  <div
                    key={article.id}
                    className="anim-card-swap"
                    style={{ animationDelay: `${Math.min(idx * 36, 180)}ms` }}
                  >
                    <SavedListCard
                      article={article}
                      managing={managing}
                      isSwipedOpen={openSwipeId === article.id}
                      onSwipeOpenChange={(open) =>
                        setOpenSwipeId(open ? article.id : openSwipeId === article.id ? null : openSwipeId)
                      }
                      onOpen={() => openArticle(article.id)}
                      onRemove={() =>
                        setPendingDelete({
                          kind: "single",
                          id: article.id,
                          title: article.title,
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-12 text-center space-y-3">
                <p className="m-0 text-[13.5px]" style={{ color: "var(--muted)" }}>
                  暂无符合「{SAVED_FILTERS.find((f) => f.key === filter)?.label}」条件的收藏
                </p>
                <button
                  type="button"
                  onClick={() => setFilter("all")}
                  className="h-9 px-4 rounded-full text-[13px] font-semibold transition-transform active:scale-95"
                  style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                >
                  查看全部收藏
                </button>
              </div>
            )}
          </section>
        ) : (
          /* Borderless Airy Apple Reading List Empty State */
          <section
            aria-label="收藏空态"
            className="anim-rise py-14 px-4 flex flex-col items-center text-center"
            style={{ animationDelay: "80ms" }}
          >
            <div
              className="w-14 h-14 mb-4 rounded-full grid place-items-center"
              style={{ backgroundColor: "var(--subtle)", color: "var(--muted)" }}
              aria-hidden="true"
            >
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M6 4h12v17l-6-4-6 4z" />
              </svg>
            </div>
            <h2 className="m-0 text-[17px] font-semibold" style={{ color: "var(--text)" }}>
              还没有收藏资讯
            </h2>
            <p
              className="mt-2 mb-6 text-[13.5px] leading-[22px] max-w-[270px]"
              style={{ color: "var(--muted)" }}
            >
              阅读资讯时在文末轻点收藏，重要官方公告与研报会整齐收纳在这里。
            </p>
            <Link
              href="/"
              className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-full text-[14px] font-semibold transition-transform duration-200 active:scale-95"
              style={{
                backgroundColor: "var(--chip-active-bg)",
                color: "var(--chip-active-fg)",
              }}
            >
              去逛逛今日股市
            </Link>
          </section>
        )}
      </main>

      {/* Irreversible Delete Confirmation Dialog */}
      {pendingDelete && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
          aria-describedby="delete-dialog-desc"
          className="fixed inset-0 z-50 flex items-center justify-center px-6"
        >
          <div
            onClick={() => setPendingDelete(null)}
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
            <h2
              id="delete-dialog-title"
              className="m-0 text-[17px] font-bold"
              style={{ color: "var(--text)" }}
            >
              {pendingDelete.kind === "single" ? "删除这条收藏？" : "清空全部收藏？"}
            </h2>
            <p
              id="delete-dialog-desc"
              className="m-0 mt-2 text-[13.5px] leading-[21px]"
              style={{ color: "var(--muted)" }}
            >
              {pendingDelete.kind === "single"
                ? "删除后不可恢复，确定要移出当前收藏吗？"
                : `删除后不可恢复，确定要清空全部 ${pendingDelete.count} 篇收藏吗？`}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="min-h-[44px] rounded-full text-[14px] font-semibold transition-transform duration-200 active:scale-95"
                style={{
                  backgroundColor: "var(--subtle)",
                  color: "var(--text-2)",
                }}
              >
                取消
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="min-h-[44px] rounded-full text-[14px] font-semibold text-white transition-transform duration-200 active:scale-95"
                style={{
                  backgroundColor: "#DC2626",
                }}
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8-second Top-Center Toast (36px from top, no undo button) */}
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
