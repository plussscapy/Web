"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAppState } from "@/components/AppProviders";
import { LedgerContentSkeleton } from "@/components/PageSkeletons";
import { RollingPrice } from "@/components/RollingPrice";
import { StockBasicsMicroTip } from "@/components/StockBasicsMicroTip";
import { ledgerSummary, type Book } from "@/lib/ledger";
import { useInstrumentPrices } from "@/components/useInstrumentPrices";
import { currencyFor, instrumentPath } from "@/lib/instruments";
import type { CalendarBackfillDay, CalendarBackfillResponse } from "@/lib/phase3-types";
import type { PortfolioDiagnosis, PortfolioFeedResponse, PortfolioHoldingAlert } from "@/lib/portfolio-types";
import { Entry, type Editor, type EntryTarget } from "./Entry";
import { PortfolioDiagnosisCard } from "./PortfolioDiagnosisCard";
import { useBook } from "./useBook";
import s from "./ledger.module.css";

const empty: Book = { holdings: [], hidden: false, days: {} };
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const tone = (n?: number) => (!n ? "var(--text)" : n > 0 ? "var(--bull-fg)" : "var(--bear-fg)");
const money = (n?: number, signed = false) =>
  n == null
    ? "—"
    : n.toLocaleString("zh-CN", {
        maximumFractionDigits: 2,
        minimumFractionDigits: 2,
        signDisplay: signed ? "exceptZero" : "auto",
      });

function formatQuotePrice(price: number, symbol: string): string {
  const digits = symbol.startsWith("fund")
    ? 4
    : /^(?:sh(?:51|56|58)|sz159)\d{3,4}$/.test(symbol)
      ? 3
      : 2;
  return price.toLocaleString("zh-CN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function holdingKind(symbol: string): "基金" | "ETF" | "股票" {
  if (symbol.startsWith("fund")) return "基金";
  if (/^(?:sh(?:51|56|58)|sz159)\d{3,4}$/.test(symbol)) return "ETF";
  return "股票";
}

function CurrencySegmentedControl({
  currencies,
  value,
  onChange,
}: {
  currencies: string[];
  value: string;
  onChange: (next: string) => void;
}) {
  const activeIdx = Math.max(0, currencies.indexOf(value));
  return (
    <div
      role="radiogroup"
      aria-label="账本币种"
      className="relative grid h-[34px] p-[3px] rounded-full shrink-0"
      style={{
        gridTemplateColumns: `repeat(${currencies.length}, minmax(0, 1fr))`,
        backgroundColor: "var(--subtle)",
      }}
    >
      <div
        aria-hidden="true"
        className="absolute top-[3px] left-[3px] bottom-[3px] rounded-full pointer-events-none shadow-sm"
        style={{
          width: `calc((100% - 6px) / ${currencies.length})`,
          backgroundColor: "var(--surface)",
          transform: `translate3d(${activeIdx * 100}%, 0, 0)`,
          transition: "transform 420ms var(--ease-apple-spring)",
        }}
      />
      {currencies.map((code) => {
        const selected = code === value;
        return (
          <button
            key={code}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(code)}
            className="relative z-10 h-[28px] px-2.5 rounded-full text-[12px] leading-none flex items-center justify-center whitespace-nowrap cursor-pointer transition-colors duration-200"
            style={{
              color: selected ? "var(--text)" : "var(--muted)",
              fontWeight: selected ? 600 : 500,
            }}
          >
            {code}
          </button>
        );
      })}
    </div>
  );
}

function basisText(basis: CalendarBackfillDay["basis"]): string {
  if (basis === "nav") return "已披露净值核算";
  if (basis === "close") return "历史收盘核算";
  return "收盘/净值核算";
}

function Calendar({
  book,
  day,
  currency,
  backfilled,
  backfillLoading,
}: {
  book: Book;
  day: string;
  currency: string;
  backfilled: Record<string, CalendarBackfillDay>;
  backfillLoading: boolean;
}) {
  const [offset, setOffset] = useState(0);
  const base = new Date(day + "T00:00:00Z");
  const first = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + offset, 1));
  const month = first.toISOString().slice(0, 7);
  const count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const [selected, setSelected] = useState(day);
  const selectedKey = currency + selected;
  const savedDaily = book.days[selectedKey];
  const backfilledDaily = savedDaily == null ? backfilled[selectedKey] : undefined;
  const daily = savedDaily ?? backfilledDaily?.value;
  const backfillCount = Object.keys(backfilled).filter((k) => k.startsWith(currency) && !(k in book.days)).length;

  return (
    <section className={s.card}>
      <div className={s.line}>
        <div className="flex items-center gap-2">
          <h2>收益日历</h2>
          {backfillLoading ? (
            <span className={s.calendarTag}>回溯补算中…</span>
          ) : backfillCount > 0 ? (
            <span className={s.calendarTag}>已补算 {backfillCount} 天</span>
          ) : null}
        </div>
        <div className={s.line + " " + s.calendarNav}>
          <button
            type="button"
            className={s.icon}
            aria-label="上个月"
            onClick={() => setOffset((v) => v - 1)}
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
          <strong className="text-sm tabular-nums">{month.replace("-", "年")}月</strong>
          <button
            type="button"
            className={s.icon}
            disabled={!offset}
            aria-label="下个月"
            onClick={() => setOffset((v) => v + 1)}
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        </div>
      </div>
      <div key={month} className={`${s.calendar} anim-fade-soft`}>
        {Array.from("一二三四五六日").map((d) => (
          <span key={d}>{d}</span>
        ))}
        {Array.from({ length: count }, (_, i) => {
          const date = month + "-" + String(i + 1).padStart(2, "0");
          const cellKey = currency + date;
          const savedVal = book.days[cellKey];
          const backfillEntry = savedVal == null ? backfilled[cellKey] : undefined;
          const n = savedVal ?? backfillEntry?.value;
          const isBackfilled = Boolean(backfillEntry);
          const visible = !book.hidden && n != null;
          const isSelected = selected === date && date !== day;
          return (
            <button
              key={date}
              type="button"
              className={s.day}
              data-selected={isSelected ? "true" : undefined}
              data-backfilled={isBackfilled ? "true" : undefined}
              aria-current={date === day ? "date" : undefined}
              aria-pressed={selected === date}
              aria-label={
                date +
                (visible ? " " + money(n, true) : "") +
                (isBackfilled && backfillEntry ? " " + basisText(backfillEntry.basis) : "")
              }
              disabled={date > day}
              onClick={() => setSelected(date)}
              style={{
                gridColumnStart: !i ? ((first.getUTCDay() + 6) % 7) + 1 : undefined,
                color: visible ? tone(n) : undefined,
                background: visible && n ? (n > 0 ? "var(--bull-bg)" : "var(--bear-bg)") : undefined,
              }}
            >
              {i + 1}
              {n != null && (
                <small>
                  {book.hidden
                    ? "••"
                    : Intl.NumberFormat("zh-CN", {
                        notation: "compact",
                        maximumFractionDigits: 1,
                        signDisplay: "exceptZero",
                      }).format(n)}
                </small>
              )}
            </button>
          );
        })}
      </div>
      {selected.startsWith(month) && (
        <div key={selected} className={`${s.line} text-sm mb-3 anim-fade-soft`}>
          <span className="tabular-nums flex items-center gap-1.5">
            <span>{selected}</span>
            {savedDaily != null ? (
              <span className={s.calendarTag}>当日估算</span>
            ) : backfilledDaily ? (
              <span className={s.calendarTag}>{basisText(backfilledDaily.basis)}</span>
            ) : null}
          </span>
          <strong style={{ color: book.hidden ? undefined : tone(daily) }}>
            {book.hidden ? "••••" : daily == null ? "暂无记录" : money(daily, true) + " " + currency}
          </strong>
        </div>
      )}
      <p className={s.muted}>
        实线格为打开账本时记录的当日估算；虚线框日期为按当前持仓份额基于历史收盘价或已披露单位净值回溯估算，未含期间调仓与分红。
      </p>
    </section>
  );
}

export function Ledger({ initial }: { initial?: EntryTarget }) {
  const { openArticle } = useAppState();
  const [editor, setEditor] = useState<Editor | null>(initial ? { target: initial } : null);
  const [currency, setCurrency] = useState(initial ? currencyFor(initial.symbol) : "CNY");
  const [day, setDay] = useState(today);
  const { book, owner, local, saving, issue, persist, importLocal } = useBook(!!editor);
  const [holdingAlerts, setHoldingAlerts] = useState<Record<string, PortfolioHoldingAlert[]>>({});
  const [diagnosis, setDiagnosis] = useState<PortfolioDiagnosis | undefined>();
  const [intelLoading, setIntelLoading] = useState(false);
  const [backfilledDays, setBackfilledDays] = useState<Record<string, CalendarBackfillDay>>({});
  const [backfillLoading, setBackfillLoading] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => {
      setDay(today());
    }, 60000);
    return () => {
      clearInterval(timer);
    };
  }, []);
  const holdings = book?.holdings ?? empty.holdings;
  const { prices, loading, refresh } = useInstrumentPrices(holdings.map(holding => holding.symbol));
  const [official, setOfficial] = useState(false);
  const hasEstimate = prices.some(p => p.nav);
  const displayPrices = useMemo(() => !official ? prices : prices.map(p => p.nav
    ? { symbol: p.symbol, ...p.nav, source: "天天基金净值" as const } : p), [official, prices]);
  const { rows, totals } = useMemo(() => ledgerSummary(holdings, displayPrices, day), [holdings, displayPrices, day]);
  const intelPayload = useMemo(
    () =>
      [...rows]
        .sort((a, b) => (b.value ?? -1) - (a.value ?? -1))
        .slice(0, 60)
        .map((r) => ({
          symbol: r.symbol,
          name: r.name,
          value: r.value != null && Number.isFinite(r.value) ? Math.round(r.value * 100) / 100 : undefined,
          currency: r.currency,
          kind: holdingKind(r.symbol),
        })),
    [rows]
  );
  const intelKey = useMemo(
    () =>
      JSON.stringify(
        intelPayload.map((item) => [
          item.symbol,
          item.name,
          item.value != null ? Math.round(item.value) : null,
          item.currency,
        ])
      ),
    [intelPayload]
  );

  useEffect(() => {
    if (!book || intelPayload.length === 0) {
      setHoldingAlerts({});
      setDiagnosis(undefined);
      setIntelLoading(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setIntelLoading(true);
      fetch("/api/feed/portfolio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          holdings: intelPayload,
          watchlist: [],
          includeDiagnosis: true,
          limit: 30,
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
            setHoldingAlerts(json.holdingAlerts ?? {});
            setDiagnosis(json.diagnosis);
          }
        })
        .catch(() => {
          // Keep existing alerts/diagnosis on transient failure.
        })
        .finally(() => {
          if (!controller.signal.aborted) setIntelLoading(false);
        });
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [book, intelKey, intelPayload]);
  const backfillInput = useMemo(
    () =>
      holdings.length <= 60
        ? holdings.map((h) => ({
            symbol: h.symbol,
            units: h.units,
          }))
        : [],
    [holdings]
  );
  const backfillKey = useMemo(
    () => JSON.stringify(backfillInput.map((h) => [h.symbol, h.units])),
    [backfillInput]
  );
  const existingDaysKey = useMemo(
    () =>
      Object.keys(book?.days ?? {})
        .filter((k) => !k.endsWith(day))
        .sort()
        .join(","),
    [book?.days, day]
  );

  const hasBook = Boolean(book);
  useEffect(() => {
    setBackfilledDays({});
    if (!hasBook || backfillInput.length === 0) {
      setBackfillLoading(false);
      return;
    }
    const controller = new AbortController();
    setBackfillLoading(true);
    const existingDays = existingDaysKey ? existingDaysKey.split(",") : [];
    fetch("/api/ledger/calendar-backfill", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        holdings: backfillInput,
        existingDays,
        days: 30,
      }),
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as CalendarBackfillResponse;
      })
      .then((json) => {
        if (!controller.signal.aborted) {
          setBackfilledDays(json.days ?? {});
        }
      })
      .catch(() => {
        // Keep existing calendar records on transient error.
      })
      .finally(() => {
        if (!controller.signal.aborted) setBackfillLoading(false);
      });

    return () => controller.abort();
  }, [hasBook, backfillKey, existingDaysKey, backfillInput]);

  useEffect(() => {
    if (!book || loading || editor || saving || issue || (official && hasEstimate)) return;
    const days = { ...book.days };
    let changed = false;
    for (const t of totals) {
      const key = t.currency + day;
      if (t.daily != null && days[key] !== t.daily) {
        days[key] = t.daily;
        changed = true;
      }
    }
    if (changed) persist({ ...book, days });
  }, [book, totals, day, loading, editor, saving, issue, official, hasEstimate]);
  if (!book) {
    if (issue) {
      return (
        <main className={"app-shell page-bottom-clearance " + s.shell}>
          <div role="alert" className={`${s.alert} anim-fade-soft`}>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="shrink-0 mt-0.5"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="M12 8v4M12 16h.01" />
            </svg>
            <span>{issue}</span><button type="button" onClick={() => location.reload()}>刷新</button>
          </div>
        </main>
      );
    }
    return <LedgerContentSkeleton />;
  }
  const total = totals.find((t) => t.currency === currency) ?? totals[0];
  const unit = total?.currency ?? "CNY";
  const list = rows.filter((r) => r.currency === unit);
  const amount = (n?: number, signed = false) => (book.hidden ? "••••" : money(n, signed));
  const totalDisplay = amount(total ? total.value : 0);
  const close = () => {
    setEditor(null);
    if (initial) window.history.replaceState(window.history.state, "", "/ledger");
  };
  return (
    <main className={"app-shell page-bottom-clearance " + s.shell}>
      <div className={s.header}>
        <h1>我的账本</h1>
        <span className={s.muted}>{owner ? saving ? "同步中…" : issue ? "同步异常" : "已同步到账号" : <a href="/me">登录后跨设备同步 ›</a>}</span>
      </div>
      {owner && local && (
        <div className={s.line}>
          <span className={s.muted}>本机另有 {local.holdings.length} 只持仓及日历</span>
          <button type="button" className={s.link} disabled={saving} onClick={importLocal}>导入当前账号</button>
        </div>
      )}
      {issue && (
        <div role="alert" className={`${s.alert} anim-fade-soft`}>
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="shrink-0 mt-0.5"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <path d="M12 8v4M12 16h.01" />
          </svg>
          <span>{issue}</span><button type="button" onClick={() => location.reload()}>刷新</button>
        </div>
      )}
      <div className={s.grid}>
        <div className={s.column}>
          {hasEstimate && (
            <div role="group" aria-label="基金计价方式" className="grid grid-cols-2 rounded-xl bg-[var(--subtle)] p-1">
              {["重仓股估算", "已披露净值"].map((label, index) => (
                <button key={label} type="button" aria-pressed={official === !!index}
                  className="min-h-11 rounded-lg text-sm font-semibold aria-pressed:bg-[var(--surface)] aria-pressed:text-[var(--brand)]"
                  onClick={() => setOfficial(!!index)}>{label}</button>
              ))}
            </div>
          )}
          <section className={`${s.card} ${s.hero}`}>
            <div className={s.line}>
              <div className={s.line}>
                <span className="text-sm font-medium" style={{ color: "var(--text-2)" }}>
                  {list.some(h => h.quote?.coverage) ? "估算总资产" : "总资产"} · {unit}
                </span>
                <button
                  type="button"
                  className={s.icon}
                  aria-label={book.hidden ? "显示金额" : "隐藏金额"}
                  onClick={() => persist({ ...book, hidden: !book.hidden })}
                >
                  {book.hidden ? (
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                      <path d="m1 1 22 22" />
                    </svg>
                  ) : (
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
              {totals.length > 1 && (
                <CurrencySegmentedControl
                  currencies={totals.map((t) => t.currency)}
                  value={unit}
                  onChange={setCurrency}
                />
              )}
            </div>
            <div className={s.amount}>
              {book.hidden ? (
                totalDisplay
              ) : (
                <RollingPrice value={totalDisplay} identityKey={`${unit}-${book.hidden}`} />
              )}
            </div>
            <div className={s.metrics}>
              {(
                [
                  [total?.date && total.date !== day ? total.date.slice(5) + " 盈亏" : "当日估算盈亏", total?.latest],
                  ["涨跌幅", total?.percent],
                  ["累计盈亏", total?.profit],
                  ["持有收益率", total?.returnPct],
                ] as const
              ).map(([label, v]) => (
                <div key={label}>
                  <p className={s.muted}>{label}</p>
                  <strong style={{ color: book.hidden ? undefined : tone(v) }}>{amount(v, true)}{(label === "涨跌幅" || label === "持有收益率") && !book.hidden && v != null ? "%" : ""}</strong>
                </div>
              ))}
            </div>
            {list.length > 0 && total?.returnPct == null && !book.hidden && (
              <p className={s.muted}>同币种持仓的成本和报价齐全时显示累计收益。</p>
            )}
            {list.length > 1 && !total?.date && !loading && (
              <p className={s.muted}>行情缺失或交易日期不一致，暂不合计涨跌。</p>
            )}
            <div className={s.actions}>
              <button type="button" className={s.primary} onClick={() => setEditor({})}>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M12 5v14M5 12h14" />
                </svg>
                手动添加
              </button>
              <button
                type="button"
                className={s.secondary}
                onClick={() => setEditor({ screenshot: true })}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect width="18" height="18" x="3" y="3" rx="3" />
                  <circle cx="9" cy="9" r="2" />
                  <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
                </svg>
                截图导入
              </button>
            </div>
          </section>
          <section className={s.card}>
            <div className={s.line}>
              <h2>
                我的持仓 <span className={s.muted}>{list.length} 只</span>
              </h2>
              {!!list.length && (
                <button
                  type="button"
                  className={s.link}
                  disabled={loading}
                  onClick={refresh}
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={loading ? "anim-spin" : undefined}
                    aria-hidden="true"
                  >
                    <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                    <path d="M21 3v6h-6" />
                  </svg>
                  {loading ? "更新中…" : "刷新行情"}
                </button>
              )}
            </div>
            {!list.length ? (
              <div className="text-center py-9">
                <strong className="block mb-2">添加第一笔持仓</strong>
                <p className={s.muted}>搜索基金、ETF 或股票，填写持有份额或股数。</p>
                <button type="button" className={s.link} onClick={() => setEditor({})}>
                  <span>搜索并添加</span>
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                </button>
              </div>
            ) : (
              <>
                <div className={s.row + " " + s.muted}>
                  <span>标的 / 份额</span>
                  <span>市值 / 仓位</span>
                  <span>涨跌幅 / 盈亏</span>
                </div>
                {list.map(h => (
                  <div key={h.symbol} className={s.positionRow}>
                    <Link href={instrumentPath(h.symbol) + "?back=%2Fledger"} className={s.row}>
                      <span>
                        <strong>{h.name}</strong>
                        <small>{h.symbol} · {book.hidden ? "••" : h.units}</small>
                      </span>
                      <span>
                        {amount(h.value)}
                        <small>仓位 {amount(h.weightPct)}{!book.hidden && h.weightPct != null ? "%" : ""}</small>
                      </span>
                      <span style={{ color: book.hidden ? undefined : tone(h.percent) }}>
                        {amount(h.percent, true)}{!book.hidden && h.percent != null ? "%" : ""}
                        <small>当日 {amount(h.latest, true)}</small>
                      </span>
                    </Link>
                    <dl className={s.positionMetrics}>
                      <div><dt>单位成本</dt><dd>{book.hidden ? "••••" : h.costPrice?.toLocaleString("zh-CN", { maximumFractionDigits: 6 }) ?? "—"}</dd></div>
                      <div><dt>累计盈亏</dt><dd style={{ color: book.hidden ? undefined : tone(h.profit) }}>{amount(h.profit, true)}</dd></div>
                      <div><dt>持有收益率</dt><dd style={{ color: book.hidden ? undefined : tone(h.returnPct) }}>{amount(h.returnPct, true)}{!book.hidden && h.returnPct != null ? "%" : ""}</dd></div>
                    </dl>
                    {(holdingAlerts[h.symbol]?.length ?? 0) > 0 && (
                      <div className={s.holdingAlerts} aria-label={`${h.name} 相关动态`}>
                        {holdingAlerts[h.symbol]!.slice(0, 2).map((alert) => {
                          const isConstituent = alert.reason.level === "constituent";
                          const tagLabel = isConstituent && alert.reason.level === "constituent"
                            ? `重仓 ${alert.reason.constituentName}`
                            : "直击";
                          return (
                            <button
                              key={alert.id}
                              type="button"
                              className={s.holdingAlertBtn}
                              onClick={() => openArticle(alert.id)}
                            >
                              <span
                                className={`${s.alertTag} ${isConstituent ? s.alertTagConstituent : ""}`}
                              >
                                {tagLabel}
                              </span>
                              {alert.sentiment && (
                                <span
                                  className={s.alertSentimentDot}
                                  style={{
                                    backgroundColor:
                                      alert.sentiment === "bullish" ? "var(--bull-fg)" : "var(--bear-fg)",
                                  }}
                                  aria-hidden="true"
                                />
                              )}
                              <span className={s.alertTitle}>{alert.title}</span>
                              <span className={s.alertTime}>{alert.publishedLabel}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <div className={s.positionFooter}>
                      <small>{h.quote ? [`现价 ${formatQuotePrice(h.quote.price, h.symbol)}`, h.quote.source, h.quote.zone, h.quote.updatedAt].filter(Boolean).join(" · ") : "暂未取得报价"}</small>
                      <button type="button" className={s.link} onClick={() => setEditor({ target: h, locked: true })}>编辑持仓</button>
                    </div>
                  </div>
                ))}
                <p className={s.muted}>
                  每分钟刷新。涨跌幅与盈亏按所示交易日对比昨收或前次净值，日期不一致时不合计。重仓股估算仅计披露的前十大持仓贡献，其余持仓和汇率按不变处理。数据不足时使用已披露净值，实际净值以基金公告为准。
                </p>
              </>
            )}
          </section>
        </div>
        <div className={s.column}>
          <PortfolioDiagnosisCard
            diagnosis={diagnosis}
            currency={unit}
            hidden={book.hidden}
            loading={intelLoading}
            hasHoldings={holdings.length > 0}
          />
          <StockBasicsMicroTip context="ledger" />
          <Calendar
            book={book}
            day={day}
            currency={unit}
            backfilled={backfilledDays}
            backfillLoading={backfillLoading}
          />
          <section className={s.card}>
            <div className={s.line}>
              <h2>账本与隐私</h2>
              {holdings.length > 0 && (
                <Link href="/?view=portfolio" className={s.link}>
                  全部持仓动态 ›
                </Link>
              )}
            </div>
            <div className="mt-2">
              <p className={s.muted}>
                {owner ? "持仓、份额和收益日历保存在当前账号，登录同一账号即可同步。" : "访客记录保存在当前浏览器。登录后可将本机记录导入账号，跨设备同步。"}截图只在本机识别。
              </p>
            </div>
          </section>
        </div>
      </div>
      {editor && (
        <Entry
          editor={editor}
          holdings={holdings}
          price={displayPrices.find(quote => quote.symbol === editor.target?.symbol)}
          close={close}
          save={(next) => {
            const active = next.find((h) => !holdings.includes(h));
            if (active) setCurrency(currencyFor(active.symbol));
            const days = { ...book.days };
            const removed = holdings.find((h) => !next.includes(h));
            const updated = active ?? removed;
            if (updated) delete days[currencyFor(updated.symbol) + day];
            return persist({ ...book, holdings: next, days });
          }}
        />
      )}
    </main>
  );
}
