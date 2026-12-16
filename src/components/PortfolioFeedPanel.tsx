"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useBook } from "@/app/ledger/useBook";
import { currencyFor, instrumentPath } from "@/lib/instruments";
import type { PortfolioFeedResponse, PortfolioNewsReason } from "@/lib/portfolio-types";
import { useAppState } from "./AppProviders";
import { ArticleSourceBadge } from "./ArticleSourceBadge";
import { PublishedTime } from "./PublishedTime";
import s from "./HomeFeedClient.module.css";

interface PortfolioFeedPanelProps {
  active: boolean;
  refreshTick: number;
  onLoadingChange?: (loading: boolean) => void;
}

type ScopeFilter = "all" | "held" | "constituent" | "watch";

function reasonHref(reason: PortfolioNewsReason): string | null {
  if (reason.level === "direct") return instrumentPath(reason.symbol);
  if (reason.level === "constituent") {
    return instrumentPath(reason.constituentSymbol ?? reason.holdingSymbol);
  }
  return null;
}

function reasonText(reason: PortfolioNewsReason): string {
  if (reason.level === "direct") {
    return `${reason.isHeld ? "持仓直击" : "自选关注"} · ${reason.holdingName}`;
  }
  if (reason.level === "constituent") {
    const pct = reason.weight != null ? ` ${reason.weight.toFixed(1)}%` : "";
    return `重仓穿透 · ${reason.holdingName}（含 ${reason.constituentName}${pct}）`;
  }
  return `赛道宏观 · ${reason.label}`;
}

function reasonClass(reason: PortfolioNewsReason): string {
  if (reason.level === "direct") return reason.isHeld ? s.reasonDirectHeld : s.reasonWatchlist;
  if (reason.level === "constituent") return s.reasonConstituent;
  return s.reasonTheme;
}

export function PortfolioFeedPanel({ active, refreshTick, onLoadingChange }: PortfolioFeedPanelProps) {
  const { watchlistEntries, openArticle, isBookmarked, hydrated } = useAppState();
  const { book } = useBook(false, active);
  const [scope, setScope] = useState<ScopeFilter>("all");
  const [data, setData] = useState<PortfolioFeedResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retryTick, setRetryTick] = useState(0);

  const holdingsPayload = useMemo(
    () =>
      (book?.holdings ?? []).map((h) => ({
        symbol: h.symbol,
        name: h.name,
        currency: currencyFor(h.symbol),
      })),
    [book?.holdings]
  );

  const watchlistPayload = useMemo(
    () =>
      watchlistEntries.flatMap((entry) =>
        entry.symbol ? [{ symbol: entry.symbol, name: entry.name, kind: entry.kind }] : []
      ),
    [watchlistEntries]
  );

  const { cappedHoldings, cappedWatchlist } = useMemo(() => {
    const MAX_SYMBOLS = 60;
    const heldMap = new Map<string, (typeof holdingsPayload)[number]>();
    for (const item of holdingsPayload) {
      if (heldMap.size >= MAX_SYMBOLS) break;
      if (!heldMap.has(item.symbol)) heldMap.set(item.symbol, item);
    }
    const watchList: typeof watchlistPayload = [];
    const seen = new Set(heldMap.keys());
    for (const item of watchlistPayload) {
      if (seen.size >= MAX_SYMBOLS) break;
      if (!seen.has(item.symbol)) {
        seen.add(item.symbol);
        watchList.push(item);
      }
    }
    return { cappedHoldings: [...heldMap.values()], cappedWatchlist: watchList };
  }, [holdingsPayload, watchlistPayload]);

  const hasTargets = cappedHoldings.length > 0 || cappedWatchlist.length > 0;
  const payloadKey = useMemo(
    () =>
      JSON.stringify({
        h: cappedHoldings.map((h) => `${h.symbol}:${h.name}`),
        w: cappedWatchlist.map((w) => `${w.symbol}:${w.name}`),
      }),
    [cappedHoldings, cappedWatchlist]
  );

  useEffect(() => {
    onLoadingChange?.(loading);
  }, [loading, onLoadingChange]);

  useEffect(() => {
    if (!active || !hydrated) return;
    if (!hasTargets) {
      setData(null);
      setError("");
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError("");

    fetch("/api/feed/portfolio", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        holdings: cappedHoldings,
        watchlist: cappedWatchlist,
        limit: 40,
      }),
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as PortfolioFeedResponse;
      })
      .then((json) => {
        if (!controller.signal.aborted) {
          setData(json);
          setError("");
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted && err?.name !== "AbortError") {
          setError("持仓动态加载失败，请稍后重试。");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [active, hydrated, hasTargets, payloadKey, refreshTick, retryTick, cappedHoldings, cappedWatchlist]);

  const filteredItems = useMemo(() => {
    const items = data?.items ?? [];
    if (scope === "all") return items;
    if (scope === "held") return items.filter((item) => item.tier === 1 || item.tier === 2);
    if (scope === "constituent") {
      return items.filter((item) => item.reasons.some((r) => r.level === "constituent"));
    }
    return items.filter((item) => item.tier === 3 || item.tier === 4);
  }, [data, scope]);

  if (!hydrated) {
    return (
      <div className={s.portfolioList} aria-busy="true" aria-label="正在加载持仓动态">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className={`${s.portfolioCard} p-4 h-[142px] skeleton`} />
        ))}
      </div>
    );
  }

  if (!hasTargets) {
    return (
      <section className={`${s.emptyCard} anim-fade-soft`} aria-label="持仓动态引导">
        <span
          className="inline-grid h-11 w-11 place-items-center rounded-full"
          style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
          aria-hidden="true"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2v4m0 12v4M4.93 4.93l2.83 2.83m8.48 8.48 2.83 2.83M2 12h4m12 0h4M4.93 19.07l2.83-2.83m8.48-8.48 2.83-2.83" />
          </svg>
        </span>
        <h3 className={s.emptyTitle}>还没有关联持仓或自选</h3>
        <p className={s.emptyDesc}>
          添加你的基金、ETF 或股票后，这里会自动穿透基金前十大重仓股，把真正影响你持仓的新闻和公告按相关度排在前面。
        </p>
        <div className={s.emptyActions}>
          <Link href="/ledger" className={s.emptyPrimary}>
            去账本记一笔
          </Link>
          <Link href="/search" className={s.emptySecondary}>
            去搜索加自选
          </Link>
          <Link href="/me/stock-basics" className={s.emptySecondary}>
            新手课堂前三章
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className={`${s.panelWrap} anim-fade-soft`}>
      {holdingsPayload.length === 0 && (
        <div className={s.watchlistNotice}>
          <span>当前按你的 {watchlistPayload.length} 只自选标的匹配；记入持仓后将自动解锁基金重仓股穿透与优先提醒。</span>
          <Link href="/ledger" className={s.watchlistNoticeLink}>
            去记一笔持仓 ›
          </Link>
        </div>
      )}

      <div className={s.metaStrip}>
        <div className={s.chipRow} role="group" aria-label="持仓动态筛选">
          {(
            [
              ["all", "全部动态"],
              ["held", "持仓相关"],
              ["constituent", "重仓穿透"],
              ["watch", "自选与宏观"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={s.filterChip}
              aria-pressed={scope === key}
              onClick={() => setScope(key)}
            >
              {label}
            </button>
          ))}
        </div>
        {data?.meta && (
          <span className={s.metaSummary}>
            持仓 {data.meta.heldCount} · 自选 {data.meta.watchCount}
            {data.meta.expandedConstituentCount > 0 ? ` · 穿透重仓 ${data.meta.expandedConstituentCount} 只` : ""}
          </span>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-[13px]"
          style={{
            backgroundColor: "var(--danger-bg)",
            borderColor: "var(--danger-border)",
            color: "var(--danger)",
          }}
        >
          <span>{error}</span>
          <button
            type="button"
            className="font-semibold underline shrink-0 cursor-pointer"
            onClick={() => setRetryTick((v) => v + 1)}
          >
            重试
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className={s.portfolioList} aria-busy="true">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className={`${s.portfolioCard} p-4 h-[142px] skeleton`} />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div role="status" className={s.emptyCard}>
          <h3 className={s.emptyTitle}>近期暂无匹配的持仓动态</h3>
          <p className={s.emptyDesc}>
            {scope === "all"
              ? "近 14 天内未命中与当前持仓、基金重仓股或对应赛道直接相关的高权重动态。"
              : "当前子筛选下暂无命中新闻，可切换到「全部动态」查看。"}
          </p>
          {scope !== "all" && (
            <button type="button" className={s.emptySecondary} onClick={() => setScope("all")}>
              查看全部动态
            </button>
          )}
        </div>
      ) : (
        <div className={s.portfolioList}>
          {filteredItems.map(({ article, reasons }) => {
            const saved = isBookmarked(article.id);
            const shownReasons = reasons.slice(0, 2);
            return (
              <article key={article.id} className={s.portfolioCard}>
                {shownReasons.length > 0 && (
                  <div className={s.reasonBar}>
                    {shownReasons.map((reason, idx) => {
                      const href = reasonHref(reason);
                      const text = reasonText(reason);
                      const cls = `${s.reasonPill} ${reasonClass(reason)}`;
                      if (href) {
                        return (
                          <Link key={idx} href={href} className={cls} title={text}>
                            <span className={s.reasonLabel}>{text}</span>
                          </Link>
                        );
                      }
                      return (
                        <span key={idx} className={cls} title={text}>
                          <span className={s.reasonLabel}>{text}</span>
                        </span>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  className={s.cardBodyBtn}
                  onClick={() => openArticle(article.id)}
                >
                  <h3 className={s.cardTitle}>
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
                  {article.excerpt && <p className={s.cardExcerpt}>{article.excerpt}</p>}
                  <div className={s.cardMeta}>
                    <span className="flex items-center gap-1.5 min-w-0">
                      <ArticleSourceBadge article={article} />
                      <span className="font-medium truncate" style={{ color: "var(--text-2)" }}>
                        {article.source}
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {saved && (
                        <span
                          aria-label="已收藏"
                          className="inline-block w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: "var(--brand)" }}
                        />
                      )}
                      <PublishedTime article={article} />
                    </span>
                  </div>
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
