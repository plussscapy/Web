"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_FEED_FILTERS, getFeedDateRange, type FeedFilters } from "@/lib/news-feed-filters";
import {
  NEWS_SAVE_POSITION_EVENT,
  NEWS_SCROLL_TOP_EVENT,
  readNewsPosition,
  saveNewsPosition,
  type NewsPosition,
} from "@/lib/news-position";
import type { Article } from "@/lib/types";
import bottomNavStyles from "./BottomNav.module.css";
import { FeedFilterDialog } from "./FeedFilterDialog";
import { FlashFeedPanel } from "./FlashFeedPanel";
import { GreetingBanner } from "./GreetingBanner";
import s from "./HomeFeedClient.module.css";
import { LeadHeroCard } from "./LeadHeroCard";
import { PortfolioFeedPanel } from "./PortfolioFeedPanel";
import { SecondaryFocusStrip } from "./SecondaryFocusStrip";
import { WaterfallGrid } from "./WaterfallGrid";

interface HomeFeedClientProps {
  initialArticles: Article[];
}

type FeedView = "featured" | "portfolio" | "flash";

const VIEW_TABS: ReadonlyArray<{ id: FeedView; label: string }> = [
  { id: "featured", label: "精选要闻" },
  { id: "portfolio", label: "我的持仓" },
  { id: "flash", label: "7×24 快讯" },
];

const INITIAL_BATCH = 6;
const LOAD_MORE_STEP = 6;

export function HomeFeedClient({ initialArticles }: HomeFeedClientProps) {
  const [articles, setArticles] = useState<Article[]>(initialArticles);
  const [activeView, setActiveView] = useState<FeedView>("featured");
  const [refreshingFeed, setRefreshingFeed] = useState(false);
  const [portfolioLoading, setPortfolioLoading] = useState(false);
  const [portfolioRefreshTick, setPortfolioRefreshTick] = useState(0);
  const [updatedLabel, setUpdatedLabel] = useState<string>("");
  const lastRefreshAtRef = useRef<number>(0);
  const [filters, setFilters] = useState(DEFAULT_FEED_FILTERS);
  const [dateRange, setDateRange] = useState<ReturnType<typeof getFeedDateRange>>(null);
  const [visibleCount, setVisibleCount] = useState(INITIAL_BATCH);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const feedRef = useRef<HTMLElement>(null);
  const [restorePosition, setRestorePosition] = useState<NewsPosition | null>();
  const [restored, setRestored] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    setArticles(initialArticles);
  }, [initialArticles]);

  useLayoutEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get("view");
    if (viewParam === "portfolio" || viewParam === "flash") {
      setActiveView(viewParam);
    }
    const saved = readNewsPosition();
    if (saved) {
      setFilters(saved.filters);
      setDateRange(getFeedDateRange(saved.filters, Date.now()));
      setVisibleCount(saved.visibleCount);
    }
    setRestorePosition(saved);
  }, []);

  const leadArticle = articles.find((a) => a.isLead) ?? articles[0];
  const secondaryFocusArticles = useMemo(
    () =>
      articles.filter(
        (article) =>
          article.isSecondaryFocus && article.id !== leadArticle?.id
      ),
    [articles, leadArticle]
  );

  const allFeedArticles = useMemo(() => {
    const pinnedIds = new Set<string>([
      ...(leadArticle ? [leadArticle.id] : []),
      ...secondaryFocusArticles.map((article) => article.id),
    ]);
    return articles.filter((article) => {
      if (pinnedIds.has(article.id)) return false;
      if (filters.onlyPrimary && (article.sourceTier !== "primary" || article.publicationType === "personal")) return false;
      if (filters.channel !== "全部" && article.channel !== filters.channel) return false;
      if (!dateRange) return true;
      const published = Date.parse(article.publishedAt ?? "");
      return published >= dateRange.start && published < dateRange.end;
    }).sort((a, b) => {
      const aTime = Date.parse(a.publishedAt ?? "") || 0;
      const bTime = Date.parse(b.publishedAt ?? "") || 0;
      return bTime - aTime || b.id.localeCompare(a.id);
    });
  }, [articles, leadArticle, secondaryFocusArticles, filters, dateRange]);

  function applyFilters(next: FeedFilters) {
    setFilters(next);
    setDateRange(getFeedDateRange(next, Date.now()));
    setVisibleCount(INITIAL_BATCH);
  }

  const formatClock = () => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  };

  useEffect(() => {
    lastRefreshAtRef.current = Date.now();
    setUpdatedLabel(formatClock());
  }, []);

  const handleManualRefresh = useCallback(async () => {
    lastRefreshAtRef.current = Date.now();
    if (activeView === "portfolio") {
      setPortfolioRefreshTick((v) => v + 1);
      setUpdatedLabel(formatClock());
      return;
    }
    if (refreshingFeed) return;
    setRefreshingFeed(true);
    try {
      const res = await fetch("/api/articles", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as { items?: Article[] };
        if (Array.isArray(json.items) && json.items.length > 0) {
          setArticles(json.items);
        }
        setUpdatedLabel(formatClock());
      }
    } catch {
      // Keep existing articles on transient network failure.
    } finally {
      setRefreshingFeed(false);
    }
  }, [activeView, refreshingFeed]);

  // Silently refresh when returning to the tab after 2 minutes
  useEffect(() => {
    const onVisible = () => {
      if (document.hidden) return;
      if (Date.now() - lastRefreshAtRef.current >= 120_000) {
        void handleManualRefresh();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [handleManualRefresh]);

  const anchorIndex = !restored && restorePosition?.anchor
    ? allFeedArticles.findIndex(({ id }) => id === restorePosition.anchor?.id)
    : -1;
  const renderCount = Math.max(visibleCount, anchorIndex + 1);
  const visibleArticles = allFeedArticles.slice(0, renderCount);
  const hasMore = renderCount < allFeedArticles.length;

  useLayoutEffect(() => {
    if (restored || restorePosition === undefined) return;
    if (!restorePosition || activeView !== "featured") {
      setShowScrollTop(window.scrollY > 0);
      setRestored(true);
      return;
    }
    let afterLayout = 0;
    const frame = requestAnimationFrame(() => {
      // Wait for the waterfall grid's measured row heights before restoring.
      afterLayout = requestAnimationFrame(() => {
        const anchor = restorePosition.anchor;
        const cards = feedRef.current?.querySelectorAll<HTMLElement>("[data-waterfall-card]");
        const card = anchor && cards && Array.from(cards).find((item) => item.dataset.waterfallCard === anchor.id);
        const target = anchor && card
          ? window.scrollY + card.getBoundingClientRect().top - anchor.offset
          : restorePosition.y;
        window.scrollTo(0, Math.max(0, target));
        setVisibleCount(renderCount);
        setShowScrollTop(window.scrollY > 0);
        setRestored(true);
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(afterLayout);
    };
  }, [restorePosition, restored, renderCount, activeView]);

  const scrollToTop = () => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    feedRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
  };

  useEffect(() => {
    if (!restored) return;
    let timer: number | undefined;
    let y = Math.max(0, window.scrollY);
    let saved: NewsPosition | undefined;
    const capture = () => {
      window.clearTimeout(timer);
      timer = undefined;
      if (window.location.pathname !== "/" || activeView !== "featured") return;
      y = Math.max(0, window.scrollY);
      let anchor: NewsPosition["anchor"];
      if (y > 0) {
        for (const card of feedRef.current?.querySelectorAll<HTMLElement>("[data-waterfall-card]") ?? []) {
          const rect = card.getBoundingClientRect();
          const id = card.dataset.waterfallCard;
          if (id && rect.bottom > 0 && rect.top < window.innerHeight &&
              (!anchor || Math.abs(rect.top) < Math.abs(anchor.offset))) {
            anchor = { id, offset: rect.top };
          }
        }
      }
      saved = { y, visibleCount, filters, anchor };
      saveNewsPosition(saved);
    };
    const onScroll = () => {
      if (window.location.pathname !== "/") return;
      y = Math.max(0, window.scrollY);
      setShowScrollTop(y > 0);
      if (activeView === "featured") {
        timer ??= window.setTimeout(capture, 120);
      }
    };
    const onVisibility = () => {
      if (document.hidden) capture();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", capture);
    window.addEventListener(NEWS_SAVE_POSITION_EVENT, capture);
    window.addEventListener(NEWS_SCROLL_TOP_EVENT, scrollToTop);
    document.addEventListener("visibilitychange", onVisibility);
    capture();
    return () => {
      window.clearTimeout(timer);
      if (saved && saved.y !== y && activeView === "featured") saveNewsPosition({ y, visibleCount, filters });
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", capture);
      window.removeEventListener(NEWS_SAVE_POSITION_EVENT, capture);
      window.removeEventListener(NEWS_SCROLL_TOP_EVENT, scrollToTop);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [restored, visibleCount, filters, activeView]);

  // Immediate progressive loading without artificial delay
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!restored || activeView !== "featured" || !sentinel || !hasMore || allFeedArticles.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => prev + LOAD_MORE_STEP);
        }
      },
      { rootMargin: "0px 0px 240px 0px", threshold: 0.01 }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [restored, activeView, hasMore, allFeedArticles.length]);

  const animateKey = `${filters.channel}-${filters.onlyPrimary}-${dateRange?.start}-${dateRange?.end}`;
  const activeTabIndex = VIEW_TABS.findIndex((tab) => tab.id === activeView);
  const isRefreshing = activeView === "portfolio" ? portfolioLoading : refreshingFeed;

  return (
    <main ref={feedRef} tabIndex={-1} className="app-shell pt-5 lg:pt-6 page-bottom-clearance flex flex-col gap-[20px] focus:outline-none">
      <GreetingBanner
        action={
          <button
            type="button"
            className={s.greetingRefreshBtn}
            disabled={isRefreshing}
            onClick={handleManualRefresh}
            aria-label="刷新当前资讯"
            title="点击刷新"
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={isRefreshing ? "anim-spin" : undefined}
              aria-hidden="true"
            >
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <path d="M21 3v6h-6" />
            </svg>
            <span>{isRefreshing ? "更新中…" : updatedLabel ? `${updatedLabel} 更新` : "更新"}</span>
          </button>
        }
      />

      <div className={s.viewBar}>
        <div role="tablist" aria-label="首页资讯视图" className={s.segmented}>
          <div
            aria-hidden="true"
            className={s.segmentedThumb}
            style={{ transform: `translate3d(${activeTabIndex * 100}%, 0, 0)` }}
          />
          {VIEW_TABS.map((tab) => {
            const selected = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                title={selected ? "再次点击刷新" : undefined}
                className={s.segmentedBtn}
                onClick={() => {
                  if (selected) void handleManualRefresh();
                  else setActiveView(tab.id);
                }}
              >
                {tab.id === "portfolio" && <span className={s.dotBadge} aria-hidden="true" />}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {activeView === "portfolio" ? (
        <section aria-label="我的持仓动态">
          <PortfolioFeedPanel
            active={activeView === "portfolio"}
            refreshTick={portfolioRefreshTick}
            onLoadingChange={setPortfolioLoading}
          />
        </section>
      ) : activeView === "flash" ? (
        <section aria-label="7×24 快讯">
          <FlashFeedPanel articles={articles} />
        </section>
      ) : (
        <>
          {leadArticle && <LeadHeroCard article={leadArticle} />}
          {secondaryFocusArticles.length > 0 && (
            <SecondaryFocusStrip articles={secondaryFocusArticles} />
          )}

          <section
            aria-labelledby="news-feed-title"
            className="anim-rise flex flex-col gap-3"
            style={{ animationDelay: "120ms" }}
          >
            <FeedFilterDialog filters={filters} onApply={applyFilters} />

            {visibleArticles.length > 0 ? (
              <>
                <WaterfallGrid articles={visibleArticles} animateKey={animateKey} />

                <div
                  ref={sentinelRef}
                  data-feed-footer="true"
                  className="pt-3 pb-1 min-h-[36px] flex items-center justify-center"
                >
                  {!hasMore && (
                    <div
                      className="anim-fade-soft flex items-center gap-3 text-[12.5px]"
                      style={{ color: "var(--muted)" }}
                    >
                      <span className="w-8 h-px" style={{ backgroundColor: "var(--border)" }} />
                      <span>已经到底了～</span>
                      <span className="w-8 h-px" style={{ backgroundColor: "var(--border)" }} />
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div
                role="status"
                className="rounded-[12px] border p-7 text-center text-[13px]"
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)",
                  color: "var(--muted)",
                }}
              >
                当前筛选条件下暂无匹配资讯
              </div>
            )}
          </section>
        </>
      )}

      {showScrollTop && (
        <button
          type="button"
          aria-label="回到顶部"
          title="回到顶部"
          onClick={scrollToTop}
          className={bottomNavStyles.scrollTop}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 19V9m-5 5 5-5 5 5M5 5h14" />
          </svg>
        </button>
      )}
    </main>
  );
}
