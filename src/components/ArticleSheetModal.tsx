"use client";

import React, { useEffect, useRef, useState } from "react";
import { useAppState } from "./AppProviders";
import { EditorialCover } from "./EditorialCover";
import { KeyPointsSummaryCard } from "./KeyPointsSummaryCard";

export function ArticleSheetModal() {
  const {
    activeArticleId,
    openArticle,
    closeArticle,
    isBookmarked,
    toggleBookmark,
    getArticleById,
    getRelatedArticles,
    fontSize,
    autoSummary,
  } = useAppState();
  const [renderedId, setRenderedId] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [sheetScrolled, setSheetScrolled] = useState(false);
  const [bookmarkPop, setBookmarkPop] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const dragStartYRef = useRef<number | null>(null);
  const dragStartTimeRef = useRef<number>(0);

  useEffect(() => {
    if (activeArticleId) {
      setRenderedId(activeArticleId);
      setDragY(0);
      setDragging(false);
      setSheetScrolled(false);
      const frame = requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
      if (scrollRef.current) {
        scrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
      }
      return () => cancelAnimationFrame(frame);
    }

    setVisible(false);
    setDragY(0);
    setDragging(false);
    const timer = window.setTimeout(() => setRenderedId(null), 420);
    return () => window.clearTimeout(timer);
  }, [activeArticleId]);

  useEffect(() => {
    if (!renderedId) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeArticle();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [renderedId, closeArticle]);

  if (!renderedId) return null;

  const article = getArticleById(renderedId);
  if (!article) return null;

  const saved = isBookmarked(article.id);
  const displayBookmarkCount = article.bookmarkCount;
  const related = getRelatedArticles(article, 4);

  const handleTouchStart = (e: React.TouchEvent) => {
    const scrollEl = scrollRef.current;
    if (scrollEl && scrollEl.scrollTop > 2) return;
    dragStartYRef.current = e.touches[0].clientY;
    dragStartTimeRef.current = Date.now();
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (dragStartYRef.current === null) return;
    const dy = e.touches[0].clientY - dragStartYRef.current;
    if (dy > 0) {
      setDragging(true);
      setDragY(dy);
    }
  };

  const handleTouchEnd = () => {
    if (dragStartYRef.current === null) return;
    const elapsed = Math.max(Date.now() - dragStartTimeRef.current, 1);
    const velocity = dragY / elapsed;
    dragStartYRef.current = null;
    setDragging(false);

    if (dragY > 110 || velocity > 0.65) {
      closeArticle();
    } else {
      setDragY(0);
    }
  };

  const sheetTranslate = !visible ? "100%" : `${dragY}px`;
  const backdropOpacity = !visible ? 0 : Math.max(0.15, 1 - dragY / 520);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={article.title}
      className="fixed inset-0 z-50 flex items-end justify-center"
    >
      {/* Dimmed frosted backdrop: tap anywhere outside to dismiss */}
      <div
        onClick={closeArticle}
        aria-hidden="true"
        className="absolute inset-0 bg-black/35 backdrop-blur-[5px]"
        style={{
          opacity: backdropOpacity,
          transition: dragging ? "none" : "opacity 440ms var(--ease-apple-sheet)",
        }}
      />

      {/* Bottom-up Apple-style modal sheet */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="relative z-10 w-full md:max-w-[740px] h-[92dvh] md:h-[89dvh] rounded-t-[24px] overflow-hidden flex flex-col border-t md:border-x shadow-2xl"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          transform: `translate3d(0, ${sheetTranslate}, 0)`,
          transition: dragging
            ? "none"
            : visible
              ? "transform 520ms var(--ease-apple-sheet)"
              : "transform 380ms var(--ease-apple-sheet)",
          willChange: "transform",
        }}
      >
        {/* Minimal iOS grab handle + single continuous gradient veil (zero seam) */}
        <div className="relative z-20 shrink-0 flex justify-center pt-2.5 pb-1.5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0"
            style={{
              backgroundColor: "var(--surface)",
              opacity: sheetScrolled ? 0 : 1,
              transition: "opacity 420ms var(--ease-apple)",
            }}
          />
          <div
            aria-hidden="true"
            data-sheet-topbar-veil="true"
            className="pointer-events-none absolute left-0 right-0 top-0 z-0 h-[68px]"
            style={{
              background: "var(--sheet-veil)",
              opacity: sheetScrolled ? 1 : 0,
              transition: "opacity 440ms var(--ease-apple)",
            }}
          />
          <button
            type="button"
            onClick={closeArticle}
            aria-label="关闭文章详情"
            className="relative z-10 px-6 py-1.5 rounded-full group cursor-pointer"
          >
            <span
              className="block w-10 h-1 rounded-full transition-colors duration-200 group-hover:opacity-80"
              style={{ backgroundColor: "var(--border-strong)" }}
            />
          </button>
        </div>

        {/* Scrollable reading body */}
        <div
          ref={scrollRef}
          onScroll={(e) => setSheetScrolled(e.currentTarget.scrollTop > 8)}
          className="flex-1 overflow-y-auto overscroll-contain px-4 md:px-7 pt-2 pb-[calc(40px+var(--safe-b))]"
        >
          <div className="flex flex-wrap items-center gap-2 mb-2.5">
            <span
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[5px] text-[11px] font-semibold"
              style={{
                backgroundColor: "var(--brand-soft)",
                color: "var(--brand)",
              }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: "var(--accent)" }}
              />
              {article.channel}
            </span>
            {article.sentiment && (
              <span
                className="inline-flex items-center px-2 py-0.5 rounded-[5px] text-[11px] font-semibold"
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
            {article.sourceTier === "primary" && (
              <span
                className="inline-flex items-center px-2 py-0.5 rounded-[5px] text-[11px] font-semibold"
                style={{
                  backgroundColor: "var(--brand-soft)",
                  color: "var(--brand)",
                }}
              >
                官方披露{article.filingType ? ` · ${article.filingType}` : ""}
              </span>
            )}
            <span className="text-[12px]" style={{ color: "var(--muted)" }}>
              {article.readTime}
            </span>
          </div>

          <h1
            className="m-0 text-[21px] md:text-[25px] leading-[30px] md:leading-[35px] font-bold tracking-[-0.015em]"
            style={{ color: "var(--text)" }}
          >
            {article.title}
          </h1>

          <div
            className="mt-3 pb-3.5 border-b flex items-center justify-between gap-2 text-[12.5px]"
            style={{ borderColor: "var(--border)" }}
          >
            <span className="font-medium" style={{ color: "var(--text-2)" }}>
              来源：{article.source}
            </span>
            <span className="tabular-nums" style={{ color: "var(--muted)" }}>
              {article.publishedLabel}
            </span>
          </div>

          {article.cover && (
            <div
              className="my-4 rounded-[12px] overflow-hidden border"
              style={{ borderColor: "var(--border)" }}
            >
              <EditorialCover cover={article.cover} variant="detail" />
            </div>
          )}

          {autoSummary && (
            <KeyPointsSummaryCard articleId={article.id} keyPoints={article.keyPoints} />
          )}

          <div className="space-y-4 mt-4">
            {article.paragraphs.map((paragraph, index) => (
              <p
                key={index}
                className={`m-0 ${
                  fontSize === "large"
                    ? "text-[17.5px] leading-[30px]"
                    : "text-[15.5px] leading-[27px]"
                }`}
                style={{ color: "var(--text-2)" }}
              >
                {paragraph}
              </p>
            ))}
          </div>

          {/* Original Source Verification & Direct Outbound Link */}
          <div
            data-original-source-card="true"
            className="mt-6 rounded-[12px] border p-3.5 flex items-center justify-between gap-3"
            style={{
              backgroundColor: "var(--bg)",
              borderColor: "var(--border)",
            }}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[13px] font-semibold truncate" style={{ color: "var(--text)" }}>
                  {article.source}
                </span>
                <span
                  className="text-[10.5px] font-semibold px-1.5 py-[1px] rounded shrink-0"
                  style={{
                    backgroundColor:
                      article.sourceTier === "primary" ? "var(--brand-soft)" : "var(--subtle)",
                    color: article.sourceTier === "primary" ? "var(--brand)" : "var(--muted)",
                  }}
                >
                  {article.sourceTier === "primary" ? "官方信源" : "权威媒体"}
                </span>
              </div>
              <p className="m-0 mt-0.5 text-[11.5px] truncate" style={{ color: "var(--muted)" }}>
                要点由规则引擎结构化提炼 · 点击直达官方出处核验原文
              </p>
            </div>
            <a
              href={article.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 min-h-[38px] px-3.5 rounded-full inline-flex items-center gap-1 text-[12.5px] font-semibold transition-transform duration-200 active:scale-95"
              style={{
                backgroundColor: "var(--surface)",
                color: "var(--brand)",
                border: "1px solid var(--border)",
              }}
            >
              <span>查看原文</span>
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M7 17 17 7M9 7h8v8" />
              </svg>
            </a>
          </div>

          {/* Centered Bookmark Action + Bookmark Count at end of article */}
          <div
            data-article-bookmark-block="true"
            className="my-8 flex flex-col items-center justify-center gap-2"
          >
            <button
              type="button"
              aria-pressed={saved}
              onClick={() => {
                toggleBookmark(article.id);
                setBookmarkPop((p) => p + 1);
              }}
              className="min-h-[48px] px-7 rounded-full inline-flex items-center justify-center gap-2 text-[14px] font-semibold transition-all duration-300 active:scale-[0.94]"
              style={{
                backgroundColor: saved ? "var(--brand-soft)" : "var(--subtle)",
                color: saved ? "var(--brand)" : "var(--text)",
                boxShadow: saved ? "inset 0 0 0 1px var(--brand-ring)" : "none",
              }}
            >
              <span key={bookmarkPop} className={bookmarkPop > 0 ? "anim-tab-pop inline-flex" : "inline-flex"}>
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill={saved ? "currentColor" : "none"}
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M6 4h12v17l-6-4-6 4z" />
                </svg>
              </span>
              <span>{saved ? "已收藏" : "收藏"}</span>
            </button>
            <span
              data-bookmark-count="true"
              className="text-[12.5px] tabular-nums"
              style={{ color: "var(--muted)" }}
            >
              {displayBookmarkCount} 人已收藏
            </span>
          </div>

          <div className="pt-5 border-t" style={{ borderColor: "var(--border)" }}>
            <h2 className="m-0 mb-3 text-[15px] font-bold" style={{ color: "var(--text)" }}>
              相关股市资讯
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {related.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openArticle(item.id)}
                  className="interactive-card text-left rounded-[12px] border p-3 flex flex-col justify-between gap-2"
                  style={{
                    backgroundColor: "var(--bg)",
                    borderColor: "var(--border)",
                  }}
                >
                  <div
                    className="text-[13.5px] leading-[19.5px] font-semibold line-clamp-2-zh no-underline"
                    style={{ color: "var(--text)" }}
                  >
                    {item.title}
                  </div>
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="truncate" style={{ color: "var(--text-2)" }}>
                      {item.source}
                    </span>
                    <span className="shrink-0 tabular-nums" style={{ color: "var(--muted)" }}>
                      {item.publishedLabel}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
