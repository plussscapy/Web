"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Entry } from "@/app/ledger/Entry";
import { useBook } from "@/app/ledger/useBook";
import { useAppState } from "@/components/AppProviders";
import { MarketPriceChart } from "@/components/MarketPriceChart";
import { StockBasicsMicroTip } from "@/components/StockBasicsMicroTip";
import type { InstrumentDetail, InstrumentRange, InstrumentSection, InstrumentSeries } from "@/lib/instrument-detail";
import { currencyFor, instrumentPath, validSymbol } from "@/lib/instruments";
import { ledgerSummary } from "@/lib/ledger";
import { watchlistEntry } from "@/lib/watchlist";
import s from "./instrument.module.css";

const securityRanges = [
  ["1d", "分时"], ["day", "日 K"], ["week", "周 K"],
] as const;
const fundRanges = [
  ["1m", "近 1 月"], ["3m", "近 3 月"], ["1y", "近 1 年"],
] as const;

const number = (value?: number, precision = 2, signed = false, fixed = false) => value === undefined ? "—"
  : value.toLocaleString("zh-CN", { maximumFractionDigits: precision, minimumFractionDigits: fixed ? precision : 0, signDisplay: signed ? "exceptZero" : "auto" });
const percent = (value?: number) => value === undefined ? "—" : number(value, 2, true) + "%";
const tone = (value?: number) => value && value > 0 ? "var(--bull-fg)" : value && value < 0 ? "var(--bear-fg)" : "var(--text-2)";

export function InstrumentView({ initial, hint, backHref }: { initial: InstrumentDetail; hint?: string; backHref?: string }) {
  const { watchlistEntries, changeWatchlist, watchlistIssue, retryWatchlist, resolvedTheme, marketColor, openArticle, hydrated } = useAppState();
  const router = useRouter();
  const [detail, setDetail] = useState(initial);
  const [range, setRange] = useState(initial.range);
  const [series, setSeries] = useState<InstrumentSection<InstrumentSeries>>(initial.series);
  const [chartLoading, setChartLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshIssue, setRefreshIssue] = useState(false);
  const [editing, setEditing] = useState(false);
  const { book, issue, persist } = useBook(editing);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  const symbol = detail.symbol;
  const isFund = symbol.startsWith("fund");
  const ranges = isFund ? fundRanges : securityRanges;
  const instrument = detail.instrument;
  const quote = detail.price.status === "ready" ? detail.price.data : undefined;
  const delta = quote?.prevClose ? quote.price - quote.prevClose : undefined;
  const change = delta !== undefined && quote?.prevClose ? delta / quote.prevClose * 100 : undefined;
  const code = instrument?.code ?? symbol;
  const name = instrument?.name ?? hint ?? symbol;
  const currency = currencyFor(symbol);
  const precision = isFund ? 4 : instrument?.kind === "ETF" ? 3 : 2;
  const position = book?.holdings.find(holding => holding.symbol === symbol);
  const editorTarget = position ?? (instrument ? { symbol, name: instrument.name } : undefined);
  const held = position ? ledgerSummary(
    [position], quote ? [quote] : [], new Date(Date.now() + 28_800_000).toISOString().slice(0, 10),
  ).rows[0] : undefined;
  const isWatched = watchlistEntries.some(entry => entry.symbol === symbol);
  const newEntry = instrument && watchlistEntry(instrument);
  const disclosure = detail.disclosure.status === "ready" ? detail.disclosure.data : undefined;
  const showHoldings = isFund || instrument?.kind === "ETF" || instrument?.kind === "基金";
  const up = resolvedTheme === "dark" ? "#f87171" : "#c81e1e";
  const down = resolvedTheme === "dark" ? "#34d399" : "#0f7648";
  const chart = series.status === "ready" ? series.data : undefined;

  async function load(next: InstrumentRange, all = false) {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setRange(next);
    setChartLoading(true);
    setRefreshing(all);
    setRefreshIssue(false);
    const query = new URLSearchParams({ symbol, range: next });
    if (!all) query.set("part", "series");
    try {
      const res = await fetch(`/api/market/instrument-detail?${query}`, { signal: controller.signal, cache: "no-store" });
      if (!res.ok) throw new Error("Instrument unavailable");
      const payload = await res.json() as InstrumentDetail;
      if (controller.signal.aborted || payload.symbol !== symbol || payload.range !== next) return;
      setSeries(payload.series);
      if (all) setDetail(payload);
    } catch {
      if (controller.signal.aborted) return;
      setSeries({ status: "unavailable" });
      if (all) setRefreshIssue(true);
    } finally {
      if (!controller.signal.aborted) {
        setChartLoading(false);
        setRefreshing(false);
      }
    }
  }

  function back() {
    if (backHref) {
      router.push(backHref);
      return;
    }
    try {
      if (document.referrer && new URL(document.referrer).origin === location.origin) {
        router.back();
        return;
      }
    } catch { /* The watchlist is the fallback for a direct link. */ }
    router.push("/market?tab=watchlist");
  }

  return (
    <main className={`app-shell ${s.shell}`}>
      <nav className={s.context} aria-label="标的导航">
        <button type="button" onClick={back}>‹ 返回</button>
        <Link href="/market?tab=watchlist">走势 / 自选</Link>
      </nav>
      <header className={`${s.card} ${s.hero}`}>
        <div className={s.heading}>
          <div>
            <h1>{name}</h1>
            <div className={s.tags}>
              <span>{code}</span>
              {instrument && <><span>{instrument.market}</span><span>{instrument.kind}</span></>}
            </div>
          </div>
          <button className={s.secondary} onClick={() => void load(range, true)} type="button" disabled={refreshing}>
            {refreshing ? "更新中…" : "刷新"}
          </button>
        </div>
        <div className={s.quote}>
          <div className={s.quoteNumber}>{number(quote?.price, precision, false, true)}</div>
          <strong style={{ color: tone(change) }}>{number(delta, precision, true, true)} · {percent(change)}</strong>
        </div>
        <div className={s.actionBar} aria-label="标的操作">
          <button className={s.secondary} type="button" aria-pressed={isWatched} disabled={!hydrated || (!isWatched && !newEntry)}
            onClick={() => {
              if (isWatched) changeWatchlist({ action: "remove", key: symbol });
              else if (newEntry) changeWatchlist({ action: "add", entry: newEntry });
            }}>{isWatched ? "★ 已自选" : "☆ 加自选"}</button>
          <button className={s.primary} type="button" disabled={!book || !editorTarget} onClick={() => setEditing(true)}>
            {position ? "编辑持仓" : "记入账本"}
          </button>
        </div>
        <p className={s.muted}>
          {quote ? [quote.source, currency, quote.zone, quote.updatedAt].filter(Boolean).join(" · ")
            : detail.price.status === "unavailable" ? "报价暂不可用" : "暂无报价"}
        </p>
        {quote?.nav && <p className={s.notice}>估算不代表实际净值。已披露单位净值 {number(quote.nav.price, 4)} · {quote.nav.updatedAt}</p>}
        {!instrument && <p className={s.notice}>暂未确认标的资料。刷新后可重试。</p>}
        {refreshIssue && <p role="alert" className={s.notice}>刷新失败，请稍后重试。</p>}
      </header>
      <StockBasicsMicroTip
        context={isFund ? "instrument:fund" : instrument?.kind === "ETF" ? "instrument:etf" : "instrument:stock"}
      />
      <div className={s.layout}>
        <div className={s.content}>
          <section className={s.card} aria-label={isFund ? "历史净值走势" : "价格走势"}>
            <div className={s.sectionHead}>
              <h2>{isFund ? "历史净值走势" : "价格走势"}</h2>
              <div className={s.segments} role="group" aria-label="走势周期">
                {ranges.map(([key, label]) => (
                  <button key={key} type="button" aria-pressed={range === key} onClick={() => void load(key)}>{label}</button>
                ))}
              </div>
            </div>
            {chartLoading ? <div className={s.chartSkeleton} role="status">正在加载走势…</div> : (
              <>
                {chart?.adjustment && <p className={s.muted}>{chart.adjustment}</p>}
                <MarketPriceChart name={name} range={range} points={chart?.points ?? []} prevClose={quote?.prevClose ?? 0}
                  theme={resolvedTheme} timeZoneLabel={chart?.timeZoneLabel ?? ""} quoteSource={chart?.source}
                  upColor={marketColor === "global" ? down : up} downColor={marketColor === "global" ? up : down}
                  valueLabel={isFund ? "单位净值" : undefined} precision={precision}
                  emptyMessage={series.status === "unavailable" ? "走势暂不可用" : "暂无该周期的走势数据"}
                  emptyActionLabel="重试" onEmptyAction={() => void load(range)}
                />
              </>
            )}
          </section>
          {showHoldings && (
            <section className={s.card}>
              <div className={s.sectionHead}>
                <h2>基金重仓股</h2>
                {disclosure && <span className={s.muted}>{disclosure.date} · {disclosure.source}</span>}
              </div>
              {disclosure ? (
                <ul className={s.rows}>
                  {disclosure.holdings.map(holding => (
                    <li key={holding.id} className={s.row}>
                      <div>
                        {holding.symbol && validSymbol.test(holding.symbol) ? <Link href={instrumentPath(holding.symbol) + "?" + new URLSearchParams({ back: instrumentPath(symbol) })}>{holding.name} ›</Link> : <strong>{holding.name}</strong>}
                        <small>{holding.code}{holding.updatedAt ? ` · ${holding.updatedAt.slice(0, 10)}` : ""}</small>
                      </div>
                      <span aria-label="权重">{holding.weight === undefined ? "—" : number(holding.weight) + "%"}</span>
                      <b aria-label="涨跌幅" style={{ color: tone(holding.changePct) }}>{percent(holding.changePct)}</b>
                    </li>
                  ))}
                </ul>
              ) : <p className={s.muted}>{detail.disclosure.status === "unavailable" ? "披露暂不可用" : "暂无重仓股披露"}</p>}
            </section>
          )}
          <section className={s.card}>
            <div className={s.sectionHead}><h2>相关动态</h2><span className={s.muted}>近 7 天</span></div>
            {detail.news.status === "ready" ? (
              <ul className={s.rows}>
                {detail.news.data.map(article => (
                  <li key={article.id}>
                    <Link className={s.news} href={`/news/${encodeURIComponent(article.id)}`} onClick={event => {
                      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                      event.preventDefault();
                      openArticle(article.id);
                    }}>
                      <strong>{article.title}</strong>
                      <small>{article.source} · {article.publishedAt.slice(0, 10)}</small>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className={s.muted}>{detail.news.status === "unavailable" ? "新闻暂不可用" : "暂无相关动态"}</p>}
          </section>
        </div>
        {held && (
          <aside className={`${s.card} ${s.position}`}>
            <div className={s.sectionHead}><h2>我的持仓</h2></div>
            <dl className={s.positionData}>
              {[
                [`市值 · ${currency}`, number(held.value)],
                ["持有份额", number(held.units, 6)],
                ["单位成本", number(held.costPrice, 6)],
                ["累计盈亏", number(held.profit, 2, true), tone(held.profit)],
                ["持有收益率", percent(held.returnPct), tone(held.returnPct)],
                ["当日估算盈亏", number(held.daily, 2, true), tone(held.daily)],
              ].map(([label, value, color]) => <div key={label}>
                <dt>{label}</dt><dd style={{ color: book?.hidden ? undefined : color }}>{book?.hidden ? "••••" : value}</dd>
              </div>)}
            </dl>
          </aside>
        )}
      </div>
      {(issue || watchlistIssue) && <div className={s.notice} role="status">
        {issue && <div>{issue}</div>}
        {watchlistIssue && <div>{watchlistIssue} <button type="button" onClick={retryWatchlist}>重试同步</button></div>}
      </div>}
      {editing && book && editorTarget && <Entry editor={{ target: editorTarget, locked: true }} holdings={book.holdings}
        price={quote} close={() => setEditing(false)} save={holdings => persist({ ...book, holdings })} />}
    </main>
  );
}
