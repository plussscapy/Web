"use client";

import React from "react";
import type { Article } from "@/lib/types";
import { useAppState } from "./AppProviders";
import { EditorialCover } from "./EditorialCover";

interface LeadHeroCardProps {
  article: Article;
}

export function LeadHeroCard({ article }: LeadHeroCardProps) {
  const { openArticle } = useAppState();

  return (
    <button
      type="button"
      onClick={() => openArticle(article.id)}
      className="group interactive-card anim-rise block w-full text-left rounded-[12px] overflow-hidden border"
      style={{
        animationDelay: "70ms",
        backgroundColor: "var(--surface)",
        borderColor: "var(--border)",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-7">
          {article.cover && <EditorialCover cover={article.cover} variant="hero" />}
        </div>
        <div className="lg:col-span-5 p-3 lg:p-5 flex flex-col justify-between gap-2.5">
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <span
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[5px] text-[11px] leading-4 font-semibold"
                style={{
                  backgroundColor: "var(--brand-soft)",
                  color: "var(--brand)",
                }}
              >
                <span
                  className="anim-live-dot w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: "var(--accent)" }}
                  aria-hidden="true"
                />
                今日焦点
              </span>
              {article.sentiment && (
                <span
                  className="inline-flex items-center px-2 py-0.5 rounded-[5px] text-[11px] leading-4 font-semibold"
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
            </div>

            <h1
              className="m-0 text-[16.5px] max-[359px]:text-[15.5px] lg:text-[21px] leading-[23px] lg:leading-[30px] font-bold tracking-[-0.01em] line-clamp-2-zh no-underline"
              style={{ color: "var(--text)" }}
            >
              {article.title}
            </h1>

            <p
              className="m-0 text-[12.5px] lg:text-[13.5px] leading-[19px] lg:leading-[22px] line-clamp-2-zh lg:line-clamp-3-zh"
              style={{ color: "var(--text-2)" }}
            >
              {article.excerpt}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5 text-[12px] leading-4 min-w-0">
            <span className="flex items-center gap-1.5 min-w-0">
              {article.sourceTier === "primary" && (
                <span
                  className="px-1.5 py-[1px] rounded-[4px] text-[10.5px] leading-[14px] font-semibold shrink-0"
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
            </span>
            <span className="shrink-0 tabular-nums" style={{ color: "var(--muted)" }}>
              {article.publishedLabel}
            </span>
          </div>
        </div>
      </div>
    </button>
  );
}
