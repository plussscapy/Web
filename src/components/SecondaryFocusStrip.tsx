"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import type { Article } from "@/lib/types";
import { useAppState } from "./AppProviders";
import { EditorialCover } from "./EditorialCover";

interface SecondaryFocusStripProps {
  articles: Article[];
}

export function SecondaryFocusStrip({ articles }: SecondaryFocusStripProps) {
  const { openArticle } = useAppState();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(true);

  const syncScrollEdges = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 4);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    syncScrollEdges();
    window.addEventListener("resize", syncScrollEdges);
    return () => window.removeEventListener("resize", syncScrollEdges);
  }, [syncScrollEdges, articles.length]);

  if (!articles.length) return null;

  const scrollByCards = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * 336, behavior: "smooth" });
  };

  return (
    <section
      aria-label="今日速览"
      className="anim-rise"
      style={{ animationDelay: "140ms" }}
    >
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <h2 className="m-0 text-[15px] lg:text-[16px] leading-5 font-bold" style={{ color: "var(--text)" }}>
          今日速览
        </h2>

        <div className="hidden lg:flex items-center gap-1.5">
          <button
            type="button"
            disabled={!canLeft}
            onClick={() => scrollByCards(-1)}
            aria-label="向左滑动今日速览"
            className="w-8 h-8 rounded-full border grid place-items-center transition-all duration-300 active:scale-90 disabled:opacity-35 disabled:pointer-events-none"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              color: "var(--text-2)",
            }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
          <button
            type="button"
            disabled={!canRight}
            onClick={() => scrollByCards(1)}
            aria-label="向右滑动今日速览"
            className="w-8 h-8 rounded-full border grid place-items-center transition-all duration-300 active:scale-90 disabled:opacity-35 disabled:pointer-events-none"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              color: "var(--text-2)",
            }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        </div>
      </div>

      <div
        ref={scrollerRef}
        onScroll={syncScrollEdges}
        className="flex items-stretch gap-2.5 lg:gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory py-1 -my-1"
      >
        {articles.map((article) => (
          <button
            key={article.id}
            type="button"
            onClick={() => openArticle(article.id)}
            data-focus-card="true"
            className="group interactive-card snap-start shrink-0 text-left w-[280px] max-[359px]:w-[252px] md:w-[324px] h-[94px] md:h-[100px] rounded-[12px] border overflow-hidden flex items-stretch"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <div className="w-[92px] max-[359px]:w-[82px] md:w-[104px] h-full shrink-0 overflow-hidden">
              {article.cover && <EditorialCover cover={article.cover} variant="thumb" />}
            </div>

            <div className="flex-1 min-w-0 px-3 py-2.5 flex flex-col justify-center gap-1">
              <h3
                className="m-0 text-[14px] leading-[20px] font-semibold truncate no-underline"
                style={{ color: "var(--text)" }}
                title={article.title}
              >
                {article.sentiment && (
                  <span
                    className="inline-flex items-center align-[1px] mr-1.5 px-1.5 py-[0.5px] rounded-[4px] text-[10px] leading-[14px] font-semibold"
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
                className="m-0 text-[12px] leading-[17px] truncate"
                style={{ color: "var(--text-2)" }}
                title={article.subtitle || article.excerpt}
              >
                {article.subtitle || article.excerpt}
              </p>

              <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] leading-[15px] min-w-0">
                <span className="flex items-center gap-1 min-w-0">
                  {article.sourceTier === "primary" && (
                    <span
                      className="px-1 py-[0.5px] rounded-[3px] text-[10px] leading-[13px] font-semibold shrink-0"
                      style={{
                        backgroundColor: "var(--brand-soft)",
                        color: "var(--brand)",
                      }}
                    >
                      官方
                    </span>
                  )}
                  <span className="truncate font-medium min-w-0" style={{ color: "var(--muted)" }}>
                    {article.source}
                  </span>
                </span>
                <span className="shrink-0 tabular-nums" style={{ color: "var(--muted)" }}>
                  {article.publishedLabel}
                </span>
              </div>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
