"use client";

import React from "react";
import type { Article } from "@/lib/types";
import { useAppState } from "./AppProviders";
import { EditorialCover } from "./EditorialCover";

interface NewsCardProps {
  article: Article;
}

export function NewsCard({ article }: NewsCardProps) {
  const { isBookmarked, openArticle } = useAppState();
  const saved = isBookmarked(article.id);
  const isTextOnly = !article.cover;

  return (
    <button
      type="button"
      onClick={() => openArticle(article.id)}
      className="group interactive-card flex flex-col w-full text-left rounded-[12px] overflow-hidden border"
      style={{
        backgroundColor: "var(--surface)",
        borderColor: "var(--border)",
        boxShadow: "var(--shadow-card)",
      }}
    >
      {article.cover && <EditorialCover cover={article.cover} variant="card" />}

      <div className="p-[10px_11px_11px] flex flex-col gap-1.5 min-w-0">
        <h3
          className="m-0 text-[14px] max-[359px]:text-[13.5px] leading-[20px] max-[359px]:leading-[19px] font-semibold line-clamp-2-zh no-underline"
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

        {isTextOnly && (
          <p
            className="m-0 text-[12px] leading-[18px] line-clamp-2-zh"
            style={{ color: "var(--text-2)" }}
          >
            {article.excerpt}
          </p>
        )}

        <div className="flex items-center justify-between gap-2 pt-0.5 text-[12px] leading-4 min-w-0">
          <span className="flex items-center gap-1 min-w-0">
            {article.sourceTier === "primary" && (
              <span
                className="px-1 py-[1px] rounded-[4px] text-[10px] leading-[13px] font-semibold shrink-0"
                style={{
                  backgroundColor: "var(--brand-soft)",
                  color: "var(--brand)",
                }}
              >
                官方
              </span>
            )}
            <span
              className="font-medium truncate min-w-0"
              style={{ color: "var(--text-2)" }}
            >
              {article.source}
            </span>
          </span>
          <span className="flex items-center gap-1 shrink-0 tabular-nums" style={{ color: "var(--muted)" }}>
            {saved && (
              <span
                aria-label="已收藏"
                title="已收藏"
                className="inline-block w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: "var(--brand)" }}
              />
            )}
            {article.publishedLabel}
          </span>
        </div>
      </div>
    </button>
  );
}
