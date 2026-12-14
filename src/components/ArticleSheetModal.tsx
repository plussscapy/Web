"use client";

import { ArticleSourceBadge } from "@/components/ArticleSourceBadge";
import { PublishedTime } from "@/components/PublishedTime";
import React, { useEffect, useRef, useState } from "react";
import type { Article } from "@/lib/types";
import { useAppState } from "./AppProviders";
import { EditorialCover } from "./EditorialCover";
import { KeyPointsSummaryCard } from "./KeyPointsSummaryCard";
import { ArticleBodySkeleton } from "./PageSkeletons";

// 内存缓存已拉取过的完整正文，二次打开同一篇文章秒开
const fullArticleCache = new Map<string, Article>();

export function ArticleSheetModal() {
  const {
    activeArticleId,
    openArticle,
    closeArticle,
    isBookmarked,
    bookmarkCounts,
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
  const [loadedDetail, setLoadedDetail] = useState<Article | null>(null);
  const [loadingBody, setLoadingBody] = useState(false);
  const [failedId, setFailedId] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const dragStartYRef = useRef<number | null>(null);
  const dragStartTimeRef = useRef<number>(0);

  const listArticle = renderedId ? getArticleById(renderedId) : undefined;

  useEffect(() => {
    if (!renderedId) {
      setLoadedDetail(null);
      setLoadingBody(false);
      setFailedId(null);
      return;
    }

    const cached = fullArticleCache.get(renderedId);
    if (cached) {
      setLoadedDetail(cached);
      setLoadingBody(false);
      setFailedId(null);
      return;
    }

    if (listArticle && listArticle.paragraphs.length > 0) {
      setLoadedDetail(listArticle);
      setLoadingBody(false);
      setFailedId(null);
      return;
    }

    // 列表页仅下发轻量摘要，打开弹窗时按需拉取完整正文（弱网下展示扫光骨架屏）
    let cancelled = false;
    const controller = new AbortController();
    setLoadedDetail(null);
    setLoadingBody(true);
    setFailedId(null);

    void fetch(`/api/articles/${encodeURIComponent(renderedId)}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { article?: Article } | null) => {
        if (cancelled) return;
        if (data?.article) {
          if (fullArticleCache.size >= 40) fullArticleCache.delete(fullArticleCache.keys().next().value!);
          fullArticleCache.set(renderedId, data.article);
          setLoadedDetail(data.article);
          setFailedId(null);
        } else {
          setFailedId(renderedId);
        }
      })
      .catch(() => {
        if (!cancelled) setFailedId(renderedId);
      })
      .finally(() => {
        if (!cancelled) setLoadingBody(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [renderedId, listArticle, retryNonce]);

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

  const article = (loadedDetail?.id === renderedId ? loadedDetail : null) ?? listArticle;
  const loadFailed = failedId === renderedId;
  const isInitialLoading = !article && (loadingBody || !loadFailed);

  const displayParagraphs = article
    ? article.paragraphs.length > 0
      ? article.paragraphs
      : loadingBody
        ? []
        : [article.excerpt]
    : [];

  const saved = article ? isBookmarked(article.id) : false;
  const displayBookmarkCount = Math.max(
    saved ? 1 : 0,
    bookmarkCounts.get(renderedId) ?? listArticle?.bookmarkCount ?? article?.bookmarkCount ?? 0
  );
  const related = article ? getRelatedArticles(article, 4) : [];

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
    } else if (dragging) {
      setDragY(-Math.min(Math.abs(dy) * 0.16, 20));
    }
  };

  const handleTouchEnd = () => {
    if (dragStartYRef.current === null) return;
    const elapsed = Math.max(Date.now() - dragStartTimeRef.current, 1);
    const velocity = dragY / elapsed;
    dragStartYRef.current = null;
    setDragging(false);

    if (dragY > 100 || (dragY > 28 && velocity > 0.55)) {
      closeArticle();
    } else {
      setDragY(0);
    }
  };

  const sheetTranslate = !visible ? "100%" : `${dragY.toFixed(1)}px`;
  const backdropOpacity = !visible ? 0 : Math.max(0.14, 1 - Math.max(0, dragY) / 480);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={article?.title ?? "文章详情"}
      className="fixed inset-0 z-50 flex items-end justify-center"
    >
      {/* Dimmed frosted backdrop: tap anywhere outside to dismiss */}
      <div
        onClick={closeArticle}
        aria-hidden="true"
        className="absolute inset-0 bg-black/35 backdrop-blur-[5px]"
        style={{
          opacity: backdropOpacity,
          transition: dragging
            ? "none"
            : visible
              ? "opacity 360ms var(--ease-apple-sheet)"
              : "opacity 240ms var(--ease-apple-exit)",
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
              ? "transform 420ms var(--ease-apple-sheet)"
              : "transform 260ms var(--ease-apple-exit)",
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
          {!article ? (
            isInitialLoading ? (
              <div aria-busy="true" aria-label="正在加载文章详情" className="space-y-3 pt-1">
                <div className="flex items-center gap-2">
                  <div className="skeleton-shimmer h-5 w-14 rounded-md" />
                  <div className="skeleton-shimmer h-4 w-16 rounded-md" />
                </div>
                <div className="space-y-2">
                  <div className="skeleton-shimmer h-6 w-full rounded-md" />
                  <div className="skeleton-shimmer h-6 w-[76%] rounded-md" />
                </div>
                <div
                  className="flex items-center justify-between pb-3 border-b"
                  style={{ borderColor: "var(--border)" }}
                >
                  <div className="skeleton-shimmer h-4 w-28 rounded" />
                  <div className="skeleton-shimmer h-4 w-20 rounded" />
                </div>
                <ArticleBodySkeleton />
              </div>
            ) : (
              <div role="alert" className="py-16 text-center space-y-3">
                <p className="m-0 text-[15px] font-semibold" style={{ color: "var(--text)" }}>
                  暂时无法加载这篇资讯详情
                </p>
                <p className="m-0 text-[12.5px]" style={{ color: "var(--muted)" }}>
                  请检查网络后重试，或关闭返回上一视图。
                </p>
                <div className="pt-2 flex items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRetryNonce((n) => n + 1)}
                    className="min-h-[38px] px-4 rounded-full text-[13px] font-semibold cursor-pointer transition-transform active:scale-95"
                    style={{
                      backgroundColor: "var(--brand-soft)",
                      color: "var(--brand)",
                    }}
                  >
                    重试
                  </button>
                  <button
                    type="button"
                    onClick={closeArticle}
                    className="min-h-[38px] px-4 rounded-full text-[13px] font-semibold cursor-pointer transition-transform active:scale-95"
                    style={{
                      backgroundColor: "var(--subtle)",
                      color: "var(--text-2)",
                    }}
                  >
                    关闭
                  </button>
                </div>
              </div>
            )
          ) : (
            <>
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
            <ArticleSourceBadge article={article} variant="detail" />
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
              <PublishedTime article={article} full />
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

          {loadingBody && displayParagraphs.length === 0 ? (
            <ArticleBodySkeleton />
          ) : (
            <div className="space-y-4 mt-4">
              {displayParagraphs.map((paragraph, index) => (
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
          )}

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
                <ArticleSourceBadge article={article} variant="source" />
              </div>
              <p className="m-0 mt-0.5 text-[11.5px] truncate" style={{ color: "var(--muted)" }}>
                {article.publicationType === "personal" ? "查看发布者的原文" : "要点由规则引擎结构化提炼 · 点击核验原文"}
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
                  <div className="flex items-center justify-between gap-2 text-[11.5px] min-w-0">
                    <span className="flex items-center gap-1 min-w-0">
                      <ArticleSourceBadge article={item} />
                      <span className="truncate" style={{ color: "var(--text-2)" }}>
                        {item.source}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums" style={{ color: "var(--muted)" }}>
                      <PublishedTime article={item} />
                    </span>
                  </div>
                </button>
              ))}
            </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
