"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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
import { GreetingBanner } from "./GreetingBanner";
import { LeadHeroCard } from "./LeadHeroCard";
import { SecondaryFocusStrip } from "./SecondaryFocusStrip";
import { WaterfallGrid } from "./WaterfallGrid";

interface HomeFeedClientProps {
  initialArticles: Article[];
}

const INITIAL_BATCH = 6;
const LOAD_MORE_STEP = 6;

export function HomeFeedClient({ initialArticles }: HomeFeedClientProps) {
  const [filters, setFilters] = useState(DEFAULT_FEED_FILTERS);
  const [dateRange, setDateRange] = useState<ReturnType<typeof getFeedDateRange>>(null);
  const [visibleCount, setVisibleCount] = useState(INITIAL_BATCH);
  const [footerState, setFooterState] = useState<"idle" | "loading" | "end">("idle");
  const sentinelRef = useRef<HTMLDivElement>(null);
  const feedRef = useRef<HTMLElement>(null);
  const [restorePosition, setRestorePosition] = useState<NewsPosition | null>();
  const [restored, setRestored] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  useLayoutEffect(() => {
    const saved = readNewsPosition();
    if (saved) {
      setFilters(saved.filters);
      setDateRange(getFeedDateRange(saved.filters, Date.now()));
      setVisibleCount(saved.visibleCount);
    }
    setRestorePosition(saved);
  }, []);

  const leadArticle = initialArticles.find((a) => a.isLead) ?? initialArticles[0];
  const secondaryFocusArticles = useMemo(
    () =>
      initialArticles.filter(
        (article) =>
          article.isSecondaryFocus && article.id !== leadArticle?.id
      ),
    [initialArticles, leadArticle]
  );

  const allFeedArticles = useMemo(() => {
    const pinnedIds = new Set<string>([
      ...(leadArticle ? [leadArticle.id] : []),
      ...secondaryFocusArticles.map((article) => article.id),
    ]);
    return initialArticles.filter((article) => {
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
  }, [initialArticles, leadArticle, secondaryFocusArticles, filters, dateRange]);

  function applyFilters(next: FeedFilters) {
    setFilters(next);
    setDateRange(getFeedDateRange(next, Date.now()));
    setVisibleCount(INITIAL_BATCH);
    setFooterState("idle");
  }

  const anchorIndex = !restored && restorePosition?.anchor
    ? allFeedArticles.findIndex(({ id }) => id === restorePosition.anchor?.id)
    : -1;
  const renderCount = Math.max(visibleCount, anchorIndex + 1);
  const visibleArticles = allFeedArticles.slice(0, renderCount);
  const hasMore = renderCount < allFeedArticles.length;

  useLayoutEffect(() => {
    if (restored || restorePosition === undefined) return;
    if (!restorePosition) {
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
  }, [restorePosition, restored, renderCount]);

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
      if (window.location.pathname !== "/") return;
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
      timer ??= window.setTimeout(capture, 120);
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
      if (saved && saved.y !== y) saveNewsPosition({ y, visibleCount, filters });
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", capture);
      window.removeEventListener(NEWS_SAVE_POSITION_EVENT, capture);
      window.removeEventListener(NEWS_SCROLL_TOP_EVENT, scrollToTop);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [restored, visibleCount, filters]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!restored || !sentinel || footerState !== "idle" || allFeedArticles.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setFooterState("loading");
        }
      },
      { rootMargin: "0px 0px 40px 0px", threshold: 0.1 }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [restored, footerState, allFeedArticles]);

  useEffect(() => {
    if (footerState !== "loading") return;

    const timer = window.setTimeout(() => {
      if (hasMore) {
        setVisibleCount((prev) => prev + LOAD_MORE_STEP);
        setFooterState("idle");
      } else {
        setFooterState("end");
      }
    }, 760);

    return () => window.clearTimeout(timer);
  }, [footerState, hasMore]);

  const animateKey = `${filters.channel}-${filters.onlyPrimary}-${dateRange?.start}-${dateRange?.end}`;

  return (
    <main ref={feedRef} tabIndex={-1} className="app-shell pt-5 lg:pt-6 page-bottom-clearance flex flex-col gap-[24px] focus:outline-none">
      <GreetingBanner />
      {leadArticle && <LeadHeroCard article={leadArticle} />}
      {secondaryFocusArticles.length > 0 && (
        <SecondaryFocusStrip articles={secondaryFocusArticles} />
      )}

      <section
        aria-labelledby="news-feed-title"
        className="anim-rise flex flex-col gap-3"
        style={{ animationDelay: "210ms" }}
      >
        <FeedFilterDialog filters={filters} onApply={applyFilters} />

        {visibleArticles.length > 0 ? (
          <>
            <WaterfallGrid articles={visibleArticles} animateKey={animateKey} />

            {/* Bottom refresh sentinel & status */}
            <div
              ref={sentinelRef}
              data-feed-footer="true"
              className="pt-3 pb-1 min-h-[44px] flex items-center justify-center"
            >
              {footerState === "loading" && (
                <div
                  className="anim-fade-soft inline-flex items-center gap-2 text-[12.5px] font-medium"
                  style={{ color: "var(--muted)" }}
                  role="status"
                  aria-live="polite"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    className="anim-spin"
                    aria-hidden="true"
                  >
                    <circle
                      cx="12"
                      cy="12"
                      r="9"
                      stroke="currentColor"
                      strokeOpacity="0.22"
                      strokeWidth="2.4"
                    />
                    <path
                      d="M21 12a9 9 0 0 0-9-9"
                      stroke="var(--brand)"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  </svg>
                  <span>正在刷新…</span>
                </div>
              )}

              {footerState === "end" && (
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
