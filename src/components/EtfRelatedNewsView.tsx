"use client";

import { ArticleSourceBadge } from "@/components/ArticleSourceBadge";
import React, { useEffect, useState } from "react";
import { useAppState } from "@/components/AppProviders";
import { PublishedTime } from "@/components/PublishedTime";
import type { RelatedMarketNewsItem } from "@/lib/market-related-news";

interface EtfRelatedNewsViewProps {
  code: string;
}

interface RelatedNewsState {
  code: string;
  status: "loading" | "ready" | "error";
  items: RelatedMarketNewsItem[];
}

const REQUEST_TIMEOUT_MS = 10_000;

function isRelatedNewsItem(value: unknown): value is RelatedMarketNewsItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    item.id.length > 0 &&
    typeof item.title === "string" &&
    item.title.length > 0 &&
    typeof item.source === "string" &&
    (item.sourceTier === "primary" || item.sourceTier === "media") &&
    (item.publicationType === undefined || item.publicationType === "personal") &&
    typeof item.publishedAt === "string" &&
    (item.matchType === "symbol" || item.matchType === "theme") &&
    (item.filingType === undefined || typeof item.filingType === "string")
  );
}

export function EtfRelatedNewsView({ code }: EtfRelatedNewsViewProps) {
  const { openArticle } = useAppState();
  const [retryCount, setRetryCount] = useState(0);
  const [state, setState] = useState<RelatedNewsState>({
    code,
    status: "loading",
    items: [],
  });

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    setState({ code, status: "loading", items: [] });

    const loadRelatedNews = async () => {
      try {
        const response = await fetch(
          `/api/market/related-news?code=${encodeURIComponent(code)}`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );
        if (!response.ok) {
          throw new Error(`Related news HTTP ${response.status}`);
        }
        const payload = (await response.json()) as { items?: unknown };
        if (!payload || !Array.isArray(payload.items)) {
          throw new Error("Invalid related news payload");
        }
        const items = payload.items.filter(isRelatedNewsItem);
        if (!active) return;
        setState({ code, status: "ready", items });
      } catch {
        if (!active) return;
        setState({ code, status: "error", items: [] });
      } finally {
        window.clearTimeout(timeoutId);
      }
    };

    void loadRelatedNews();

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [code, retryCount]);

  const isCurrent = state.code === code;
  const status = isCurrent ? state.status : "loading";
  const items = isCurrent ? state.items : [];

  return (
    <section
      aria-label="相关公告与资讯"
      className="w-full min-w-0 space-y-2.5 border-t border-[var(--border)] pt-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="m-0 text-[13px] font-semibold text-[var(--text)]">相关公告与资讯</h3>
        {status === "ready" && items.length > 0 && (
          <span className="text-[11px] tabular-nums text-[var(--muted)]">
            当日 {items.length} 条
          </span>
        )}
      </div>

      {status === "loading" && (
        <div role="status" aria-busy="true" className="space-y-2">
          <p className="m-0 text-[12px] text-[var(--muted)]">正在加载相关公告与资讯…</p>
          <div
            aria-hidden="true"
            className="rounded-[12px] border overflow-hidden divide-y divide-[var(--border)]"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="px-3 py-2.5 space-y-2"
                style={{ borderColor: "var(--border)" }}
              >
                <div className="skeleton-shimmer h-3.5 w-[88%] rounded" />
                <div className="flex items-center justify-between gap-3">
                  <div className="skeleton-shimmer h-3 w-24 rounded" />
                  <div className="skeleton-shimmer h-3 w-16 rounded" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {status === "error" && (
        <div
          role="alert"
          className="rounded-[12px] border px-3 py-2.5 flex items-center justify-between gap-3"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
          }}
        >
          <p className="m-0 text-[12px] leading-[18px] text-[var(--muted)]">
            相关公告与资讯加载失败
          </p>
          <button
            type="button"
            onClick={() => setRetryCount((n) => n + 1)}
            className="min-h-[34px] px-3 rounded-full text-[12px] font-semibold shrink-0 cursor-pointer transition-transform active:scale-95"
            style={{
              backgroundColor: "var(--brand-soft)",
              color: "var(--brand)",
            }}
          >
            重试
          </button>
        </div>
      )}

      {status === "ready" && items.length === 0 && (
        <p role="status" className="m-0 text-[12px] text-[var(--muted)]">
          当日暂无相关公告与资讯。
        </p>
      )}

      {status === "ready" && items.length > 0 && (
        <div
          className="rounded-[12px] border overflow-hidden divide-y divide-[var(--border)]"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
          }}
        >
          {items.map((item) => (
            <a
              key={item.id}
              href={`/news/${encodeURIComponent(item.id)}`}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                  return;
                }
                e.preventDefault();
                openArticle(item.id);
              }}
              className="block min-h-[44px] px-3 py-2.5 text-left transition-colors hover:bg-[var(--subtle)] active:opacity-80"
              style={{ borderColor: "var(--border)" }}
            >
              <div
                className="text-[13px] leading-[19px] font-medium line-clamp-2-zh"
                style={{ color: "var(--text)" }}
              >
                {item.title}
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11.5px] leading-4 min-w-0">
                <span className="flex items-center gap-1.5 min-w-0">
                  <ArticleSourceBadge article={item} showFilingType />
                  <span
                    className="font-medium truncate min-w-0"
                    style={{ color: "var(--text-2)" }}
                  >
                    {item.source}
                  </span>
                  {item.matchType === "theme" && (
                    <span
                      className="px-1.5 py-[1px] rounded-[4px] text-[10px] leading-[13px] font-medium shrink-0"
                      style={{
                        backgroundColor: "var(--subtle)",
                        color: "var(--muted)",
                      }}
                    >
                      主题相关
                    </span>
                  )}
                </span>
                <span
                  className="shrink-0 tabular-nums text-[11px]"
                  style={{ color: "var(--muted)" }}
                >
                  <PublishedTime article={item} />
                </span>
              </div>
            </a>
          ))}
        </div>
      )}
    </section>
  );
}
