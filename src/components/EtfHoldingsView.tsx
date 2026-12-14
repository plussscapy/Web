"use client";

import { useState } from "react";
import { useAppState } from "@/components/AppProviders";
import { MarketPriceChart } from "@/components/MarketPriceChart";
import { useMarketPolling } from "@/components/useMarketPolling";
import type { EtfHoldingsResult } from "@/lib/market-holdings";

export function EtfHoldingsView({
  code,
  upColor,
  downColor,
}: {
  code: string;
  upColor: string;
  downColor: string;
}) {
  const { resolvedTheme } = useAppState();
  const [data, setData] = useState<EtfHoldingsResult>();
  const [selectedId, setSelectedId] = useState<string>();
  const [failed, setFailed] = useState(false);
  const params = new URLSearchParams({ code });
  if (selectedId) params.set("holding", selectedId);
  useMarketPolling<EtfHoldingsResult>(
    `/api/market/holdings?${params}`,
    (next) => {
      setData(next);
      setFailed(false);
    },
    () => setFailed(true),
  );

  const active = data?.holdings.find(({ id }) => id === selectedId) ?? data?.holdings[0];
  const trend = data?.trendId === active?.id ? data?.trend : undefined;
  const quote = active && data?.quotes[active.id];
  const last = trend?.points[trend.points.length - 1];
  const prevClose =
    last?.time?.slice(0, 10) === quote?.updatedAt?.slice(0, 10) ? quote?.prevClose ?? 0 : 0;

  return (
    <section
      aria-label="ETF 持仓走势"
      className="w-full min-w-0 space-y-2.5 border-t border-[var(--border)] pt-3"
    >
      <h3 className="m-0 text-[13px] font-semibold text-[var(--text)]">ETF 持仓走势</h3>
      {data && (
        <p className="m-0 text-[11.5px] text-[var(--muted)]">
          {data.sourceUrl ? "持仓更新" : "披露日期"} {data.date} ·{" "}
          {data.sourceUrl ? (
            <a
              href={data.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline transition-opacity hover:opacity-80"
            >
              {data.source}
            </a>
          ) : (
            data.source
          )}
        </p>
      )}
      {!data &&
        (failed ? (
          <p role="status" className="anim-fade-soft text-[12px] text-[var(--muted)]">
            暂未获取到基金持仓披露
          </p>
        ) : (
          <div role="status" aria-busy="true" className="space-y-2.5">
            <span className="sr-only">正在读取基金持仓披露…</span>
            <div aria-hidden="true" className="grid gap-1.5 sm:grid-cols-2">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="flex min-h-11 items-center justify-between gap-2 rounded-lg border border-[var(--border)] px-2.5 py-1.5"
                >
                  <div className="space-y-1.5 flex-1">
                    <div className="skeleton-shimmer h-3.5 w-20 rounded" />
                    <div className="skeleton-shimmer h-3 w-24 rounded" />
                  </div>
                  <div className="space-y-1.5 text-right">
                    <div className="skeleton-shimmer h-3.5 w-12 rounded ml-auto" />
                    <div className="skeleton-shimmer h-3 w-10 rounded ml-auto" />
                  </div>
                </div>
              ))}
            </div>
            <div aria-hidden="true" className="skeleton-shimmer h-[180px] w-full rounded-[12px]" />
          </div>
        ))}
      {data?.holdings.length === 0 && (
        <p className="anim-fade-soft text-[12px] text-[var(--muted)]">该期披露暂无股票持仓明细。</p>
      )}
      {Boolean(data?.holdings.length) && (
        <div className="anim-fade-soft grid gap-1.5 sm:grid-cols-2">
          {data?.holdings.map((holding) => {
            const current = data.quotes[holding.id];
            const change = current?.changePct;
            return (
              <button
                key={holding.id}
                type="button"
                onClick={() => setSelectedId(holding.id)}
                aria-pressed={active?.id === holding.id}
                className="flex min-h-11 min-w-0 cursor-pointer items-center justify-between gap-2 rounded-lg border border-[var(--border)] px-2.5 py-1 text-left transition-colors transition-transform hover:bg-[var(--subtle)] active:scale-[0.98] aria-pressed:border-[var(--brand)] aria-pressed:bg-[var(--brand-soft)]"
              >
                <span className="min-w-0">
                  <span className="block truncate text-[12.5px] font-semibold">{holding.name}</span>
                  <span className="block text-[11px] text-[var(--muted)]">
                    {holding.code}
                    {holding.weight != null ? ` · 持仓 ${holding.weight.toFixed(2)}%` : ""}
                  </span>
                </span>
                <span
                  className="shrink-0 text-right text-[12px] tabular-nums"
                  style={{
                    color:
                      change == null
                        ? "var(--muted)"
                        : change >= 0
                          ? "var(--bull-fg)"
                          : "var(--bear-fg)",
                  }}
                >
                  <span className="block">
                    {current?.price.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 3,
                    }) ?? "—"}
                  </span>
                  {change == null ? "—" : `${change > 0 ? "+" : ""}${change.toFixed(2)}%`}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {active && (
        <div key={active.id} className="anim-fade-soft space-y-2">
          {quote?.updatedAt && (
            <p className="m-0 text-[11.5px] text-[var(--muted)]">
              {quote.quoteSource} · {quote.updatedAt}
            </p>
          )}
          {trend?.points.length ? (
            <MarketPriceChart
              key={active.id}
              name={active.name}
              points={trend.points}
              range="1d"
              prevClose={prevClose}
              upColor={upColor}
              downColor={downColor}
              theme={resolvedTheme}
              timeZoneLabel={trend.timeZoneLabel}
            />
          ) : (
            <p className="text-[12px] text-[var(--muted)]">
              暂未获取到 {active.name} 的分时走势。
            </p>
          )}
        </div>
      )}
    </section>
  );
}
