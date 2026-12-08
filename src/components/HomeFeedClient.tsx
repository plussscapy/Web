"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { Channel } from "@/lib/site-config";
import type { Article } from "@/lib/types";
import { useAppState } from "./AppProviders";
import { ChannelBar } from "./ChannelBar";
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
  const { disabledSourceIds, hydrated } = useAppState();
  const [channel, setChannel] = useState<Channel>("全部");
  const [onlyPrimary, setOnlyPrimary] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INITIAL_BATCH);
  const [footerState, setFooterState] = useState<"idle" | "loading" | "end">("idle");
  const sentinelRef = useRef<HTMLDivElement>(null);

  const disabledSet = useMemo(
    () => (hydrated ? new Set(disabledSourceIds) : new Set<string>()),
    [disabledSourceIds, hydrated]
  );

  const leadArticle = initialArticles.find((a) => a.isLead) ?? initialArticles[0];
  const secondaryFocusArticles = useMemo(
    () =>
      initialArticles.filter(
        (article) =>
          article.isSecondaryFocus && article.id !== leadArticle?.id && Boolean(article.cover)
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
      if (disabledSet.has(article.sourceId)) return false;
      if (onlyPrimary && article.sourceTier !== "primary") return false;
      if (channel === "全部") return true;
      return article.channel === channel;
    });
  }, [initialArticles, leadArticle, secondaryFocusArticles, disabledSet, onlyPrimary, channel]);

  useEffect(() => {
    setVisibleCount(INITIAL_BATCH);
    setFooterState("idle");
  }, [channel, onlyPrimary, disabledSourceIds]);

  const visibleArticles = allFeedArticles.slice(0, visibleCount);
  const hasMore = visibleCount < allFeedArticles.length;

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || footerState !== "idle" || allFeedArticles.length === 0) return;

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
  }, [footerState, allFeedArticles.length]);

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

  const animateKey = `${channel}-${onlyPrimary ? "primary" : "all"}`;

  return (
    <main className="app-shell pt-5 lg:pt-6 page-bottom-clearance flex flex-col gap-[24px]">
      <GreetingBanner />
      {leadArticle && <LeadHeroCard article={leadArticle} />}
      {secondaryFocusArticles.length > 0 && (
        <SecondaryFocusStrip articles={secondaryFocusArticles} />
      )}

      <section
        aria-label="瀑布流资讯"
        className="anim-rise flex flex-col gap-3"
        style={{ animationDelay: "210ms" }}
      >
        <ChannelBar
          activeChannel={channel}
          onSelect={setChannel}
          onlyPrimary={onlyPrimary}
          onTogglePrimary={() => setOnlyPrimary((prev) => !prev)}
        />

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
            className="rounded-[12px] border p-7 text-center text-[13px] space-y-2.5"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              color: "var(--muted)",
            }}
          >
            <div>当前筛选条件下暂无匹配资讯</div>
            <div className="flex items-center justify-center gap-2">
              {onlyPrimary && (
                <button
                  type="button"
                  onClick={() => setOnlyPrimary(false)}
                  className="px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold"
                  style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                >
                  显示全部信源
                </button>
              )}
              <Link
                href="/me"
                className="px-3.5 py-1.5 rounded-full text-[12.5px] font-medium"
                style={{ backgroundColor: "var(--subtle)", color: "var(--text-2)" }}
              >
                管理信源
              </Link>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
