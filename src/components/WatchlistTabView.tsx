"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useBook } from "@/app/ledger/useBook";
import { instrumentPath, type Instrument } from "@/lib/instruments";
import type { InstrumentPrice } from "@/lib/instrument-prices";
import type { MarketIndexData } from "@/lib/market-data";
import { watchlistEntry, watchlistKey, type WatchlistEntry } from "@/lib/watchlist";
import { useAppState } from "./AppProviders";
import { useInstrumentPrices } from "./useInstrumentPrices";
import s from "./WatchlistTabView.module.css";

const filters = ["全部", "我的持仓", "ETF/基金", "A股", "港美"] as const;
type Filter = typeof filters[number];
type Sort = "price" | "percent" | "change";

export function watchlistQuote(entry: WatchlistEntry, price?: InstrumentPrice, board?: MarketIndexData) {
  if (entry.boardId) {
    if (board && board.quoteMode !== "unavailable" && board.price > 0 && board.updatedAt) {
      return { price: board.price, change: board.change, percent: board.changePct, date: board.updatedAt, source: board.quoteSource };
    }
    return {};
  }
  if (!price) return {};
  return {
    price: price.price,
    change: price.prevClose ? price.price - price.prevClose : undefined,
    percent: price.prevClose ? (price.price / price.prevClose - 1) * 100 : undefined,
    date: price.updatedAt,
    source: price.source,
  };
}

export function formatWatchlistValue(value: number | undefined, precision = 2, signed = false) {
  return value === undefined || !Number.isFinite(value) ? "—" : value.toLocaleString("zh-CN", {
    minimumFractionDigits: precision, maximumFractionDigits: precision, signDisplay: signed ? "exceptZero" : "auto",
  });
}

function inFilter(entry: WatchlistEntry, filter: Filter, held: Set<string>) {
  switch (filter) {
    case "全部": return true;
    case "我的持仓": return Boolean(entry.symbol && held.has(entry.symbol));
    case "ETF/基金": return entry.kind === "ETF" || entry.kind === "基金";
    case "A股": return entry.kind === "股票" && /^(sh|sz|bj)/.test(entry.symbol ?? "");
    case "港美": return Boolean(entry.symbol && /^(hk|us)/.test(entry.symbol)) || entry.boardId === "spx";
  }
}

function SearchSheet({ close }: { close: () => void }) {
  const { watchlistEntries, changeWatchlist, watchlistIssue } = useAppState();
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Instrument[]>([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const selected = new Set(watchlistEntries.map(watchlistKey));

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);

  useEffect(() => {
    const term = query.trim();
    setResults([]);
    setStatus("");
    if (!term) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/market/instruments?q=${encodeURIComponent(term)}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Search unavailable");
        const data = await response.json() as { items: Instrument[]; unavailable: string[] };
        if (controller.signal.aborted) return;
        const items = data.items.filter(instrument => Boolean(instrument.symbol));
        setResults(items);
        setStatus(data.unavailable.length ? `${data.unavailable.join("、")}检索暂不可用` : items.length ? "" : "未找到匹配的标的");
      } catch {
        if (!controller.signal.aborted) setStatus("检索暂不可用，请重试。");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return (
    <dialog ref={dialog} className={s.dialog} aria-labelledby="watch-search-title" onClose={close} onClick={event => {
      if (event.target !== event.currentTarget) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
    }}>
      <div className={s.head}>
        <h2 id="watch-search-title">搜索全市场标的</h2>
        <button type="button" onClick={close} aria-label="关闭搜索">×</button>
      </div>
      <label className={s.search}>
        <span className="sr-only">证券名称或代码</span>
        <input autoFocus type="search" value={query} maxLength={80} placeholder="输入股票、ETF 或基金名称 / 代码"
          onChange={event => setQuery(event.target.value)} />
      </label>
      <div role="status" className={s.muted}>{loading ? "搜索中…" : status || watchlistIssue}</div>
      <ul className={s.results}>
        {results.map(instrument => {
          const entry = watchlistEntry(instrument);
          if (!entry?.symbol) return null;
          const symbol = entry.symbol;
          const exists = selected.has(symbol);
          return <li key={symbol}>
            <Link href={instrumentPath(symbol) + "?" + new URLSearchParams({ name: instrument.name })} onClick={close}>
              <strong>{instrument.name}</strong>
              <small>{instrument.code} · {instrument.market} · {instrument.kind}</small>
            </Link>
            <button className={s.secondary} type="button" aria-pressed={exists} onClick={() => changeWatchlist(
              exists ? { action: "remove", key: symbol } : { action: "add", entry },
            )}>{exists ? "已自选" : "加自选"}</button>
          </li>;
        })}
      </ul>
    </dialog>
  );
}

export function WatchlistTabView({ onJumpToBoard, boards }: {
  onJumpToBoard: (boardId: string) => void;
  boards: MarketIndexData[];
}) {
  const { watchlistEntries, changeWatchlist, watchlistIssue, retryWatchlist, hydrated } = useAppState();
  const { book, issue } = useBook(false);
  const [filter, setFilter] = useState<Filter>("全部");
  const [sort, setSort] = useState<{ field: Sort; descending: boolean }>();
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [limit, setLimit] = useState(48);
  const held = useMemo(() => new Set(book?.holdings.map(holding => holding.symbol)), [book]);
  const filtered = watchlistEntries.filter(entry => inFilter(entry, filter, held));
  const visible = filtered.slice(0, limit);
  const { prices, loading, refresh } = useInstrumentPrices(visible.flatMap(entry => entry.symbol ? [entry.symbol] : []));
  const quoteMap = new Map(prices.map(price => [price.symbol, price]));
  const boardMap = new Map(boards.map(board => [board.id, board]));
  const rows = visible.map(entry => ({
    entry,
    quote: watchlistQuote(entry, entry.symbol ? quoteMap.get(entry.symbol) : undefined, entry.boardId ? boardMap.get(entry.boardId) : undefined),
  }));
  if (sort) rows.sort((a, b) => {
    const first = a.quote[sort.field];
    const second = b.quote[sort.field];
    if (first === undefined || second === undefined) return Number(first === undefined) - Number(second === undefined);
    return (first - second) * (sort.descending ? -1 : 1);
  });

  function changeSort(field: Sort) {
    setSort(previous => previous?.field === field ? previous.descending ? { field, descending: false } : undefined : { field, descending: true });
  }

  return (
    <section className={s.panel} aria-label="全市场自选">
      <div className={s.head}>
        <h2>我的自选</h2>
        <div className={s.tools}>
          <button className={s.secondary} type="button" onClick={refresh} disabled={loading}>{loading ? "更新中…" : "刷新"}</button>
          <button className={s.secondary} type="button" aria-pressed={editing} onClick={() => setEditing(value => !value)}>{editing ? "完成" : "编辑"}</button>
          <button className={s.primary} type="button" disabled={!hydrated} onClick={() => setAdding(true)}>＋ 添加标的</button>
        </div>
      </div>
      <div className={s.filters} role="group" aria-label="自选筛选">
        {filters.map(item => <button type="button" key={item} aria-pressed={item === filter} onClick={() => { setFilter(item); setLimit(48); }}>{item}</button>)}
      </div>
      {watchlistIssue && <div role="status" className={s.notice}>{watchlistIssue} <button type="button" onClick={retryWatchlist}>重试</button></div>}
      {filter === "我的持仓" && !book && <p className={s.notice} role="status">{issue || "正在读取持仓…"}</p>}
      {rows.length ? (
        <>
          <div className={`${s.columns} ${s.labels}`}>
            <span>标的</span>
            {([["price", "最新价"], ["change", "涨跌额"], ["percent", "涨跌幅"]] as const).map(([field, label]) =>
              <button key={field} type="button" aria-pressed={sort?.field === field} onClick={() => changeSort(field)}>
                {label}{sort?.field === field ? sort.descending ? " ↓" : " ↑" : ""}
              </button>)}
          </div>
          <ul className={s.list}>
            {rows.map(({ entry, quote }) => {
              const key = watchlistKey(entry);
              const precision = entry.symbol?.startsWith("fund") ? 4 : entry.kind === "ETF" ? 3 : 2;
              const color = quote.percent && quote.percent > 0 ? "var(--bull-fg)" : quote.percent && quote.percent < 0 ? "var(--bear-fg)" : "var(--text-2)";
              const label = <><strong>{entry.name}</strong><small>{key} · {entry.kind}{entry.symbol && held.has(entry.symbol) && <em>持有</em>}</small></>;
              return <li key={key}>
                <div className={s.columns}>
                  {entry.symbol
                    ? <Link className={s.track} href={instrumentPath(entry.symbol) + "?" + new URLSearchParams({ name: entry.name })}>{label}</Link>
                    : <button className={s.track} type="button" onClick={() => onJumpToBoard(entry.boardId!)}>{label}</button>}
                  <span className={s.price}>{formatWatchlistValue(quote.price, precision)}
                    {quote.date && <small title={quote.source}>{quote.date.slice(5, 16)}</small>}
                    {quote.source === "重仓股估算" && <small>估算净值</small>}
                  </span>
                  <span style={{ color }}>{formatWatchlistValue(quote.change, precision, true)}</span>
                  <b style={{ color }}>{formatWatchlistValue(quote.percent, 2, true)}{quote.percent === undefined ? "" : "%"}</b>
                </div>
                {editing && <div className={s.rowActions}>
                  <button className={s.secondary} type="button" onClick={() => changeWatchlist({ action: "pin", key })}>置顶</button>
                  <button className={s.secondary} type="button" onClick={() => changeWatchlist({ action: "remove", key })}>移除</button>
                </div>}
              </li>;
            })}
          </ul>
          {filtered.length > limit && <button className={s.secondary} type="button" onClick={() => setLimit(value => value + 48)}>显示更多</button>}
        </>
      ) : (filter !== "我的持仓" || book) && <p className={s.muted}>{filter === "全部" ? "还没有自选标的。点击「添加标的」开始。" : "此筛选暂无标的。"}</p>}
      {adding && <SearchSheet close={() => setAdding(false)} />}
    </section>
  );
}
