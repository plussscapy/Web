"use client";

import { useEffect, useMemo, useState } from "react";
import { LedgerContentSkeleton } from "@/components/PageSkeletons";
import { RollingPrice } from "@/components/RollingPrice";
import { isHolding, ledgerSummary, type Holding } from "@/lib/ledger";
import type { InstrumentPrice } from "@/lib/instrument-prices";
import { currencyFor } from "@/lib/instruments";
import { Entry, type Editor, type EntryTarget } from "./Entry";
import s from "./ledger.module.css";

const storageKey = "trendlens.ledger.v1";
type Book = { holdings: Holding[]; hidden: boolean; days: Record<string, number> };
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

function Calendar({ book, day, currency }: { book: Book; day: string; currency: string }) {
  const [offset, setOffset] = useState(0);
  const base = new Date(day + "T00:00:00Z");
  const first = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + offset, 1));
  const month = first.toISOString().slice(0, 7);
  const count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const [selected, setSelected] = useState(day);
  const daily = book.days[currency + selected];
  return (
    <section className={`${s.card} anim-rise`} style={{ animationDelay: "70ms" }}>
      <div className={s.line}>
        <h2>收益日历</h2>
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
          const n = book.days[currency + date];
          const visible = !book.hidden && n != null;
          const isSelected = selected === date && date !== day;
          return (
            <button
              key={date}
              type="button"
              className={s.day}
              data-selected={isSelected ? "true" : undefined}
              aria-current={date === day ? "date" : undefined}
              aria-pressed={selected === date}
              aria-label={date + (visible ? " " + money(n, true) : "")}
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
          <span className="tabular-nums">{selected}</span>
          <strong style={{ color: book.hidden ? undefined : tone(daily) }}>
            {book.hidden ? "••••" : daily == null ? "暂无记录" : money(daily, true) + " " + currency}
          </strong>
        </div>
      )}
      <p className={s.muted}>仅记录打开账本时取得的当日完整估算，按北京时间更新。空白日期没有可用记录。</p>
    </section>
  );
}

export function Ledger({ initial }: { initial?: EntryTarget }) {
  const [book, setBook] = useState<Book>();
  const [issue, setIssue] = useState("");
  const [editor, setEditor] = useState<Editor | null>(initial ? { target: initial } : null);
  const [currency, setCurrency] = useState(initial ? currencyFor(initial.symbol) : "CNY");
  const [prices, setPrices] = useState<InstrumentPrice[]>([]);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);
  const [day, setDay] = useState(today);
  useEffect(() => {
    function load() {
      try {
        const raw = localStorage.getItem(storageKey);
        const data: Book = raw ? JSON.parse(raw) : empty;
        if (
          !Array.isArray(data.holdings) ||
          !data.holdings.every(isHolding) ||
          !data.days ||
          typeof data.days !== "object" ||
          typeof data.hidden !== "boolean"
        )
          throw new Error();
        setBook(data);
        setIssue("");
      } catch {
        setIssue("无法读取本机账本，请检查浏览器存储权限。原数据未被覆盖。");
      }
    }
    load();
    const sync = (e: StorageEvent) => {
      if (e.key === storageKey) load();
    };
    window.addEventListener("storage", sync);
    const timer = setInterval(() => {
      setDay(today());
      if (!document.hidden) setTick((t) => t + 1);
    }, 60000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const holdings = book?.holdings ?? empty.holdings;
  useEffect(() => {
    if (!holdings.length) {
      setLoading(false);
      setPrices([]);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    void (async () => {
      const next: InstrumentPrice[] = [];
      for (let i = 0; i < holdings.length; i += 12) {
        const params = new URLSearchParams();
        holdings.slice(i, i + 12).forEach((h) => params.append("symbol", h.symbol));
        try {
          const res = await fetch("/api/market/prices?" + params, { signal: controller.signal });
          if (res.ok) next.push(...(await res.json()).items);
        } catch {
          /* Unavailable quotes are shown as missing, never zero. */
        }
        if (controller.signal.aborted) return;
      }
      setPrices(next);
      setLoading(false);
    })();
    return () => controller.abort();
  }, [holdings, tick]);
  const { rows, totals } = useMemo(() => ledgerSummary(holdings, prices, day), [holdings, prices, day]);
  function persist(next: Book) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setBook(next);
      setIssue("");
      return true;
    } catch {
      setIssue("本机存储不可用，本次修改未保存。");
      return false;
    }
  }
  useEffect(() => {
    if (!book || loading) return;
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
  }, [book, totals, day, loading]);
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
            <span>{issue}</span>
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
      <div className={`${s.header} anim-rise`}>
        <h1>我的账本</h1>
        <span className={s.muted}>仅存本机 · 无需绑定账户</span>
      </div>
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
          <span>{issue}</span>
        </div>
      )}
      <div className={s.grid}>
        <div className={s.column}>
          <section className={`${s.card} ${s.hero} anim-rise`} style={{ animationDelay: "40ms" }}>
            <div className={s.line}>
              <div className={s.line}>
                <span className="text-sm font-medium" style={{ color: "var(--text-2)" }}>
                  总资产 · {unit}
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
                  ["今日估算盈亏", total?.daily],
                  ["持有收益", total?.profit],
                ] as const
              ).map(([label, v]) => (
                <div key={label}>
                  <p className={s.muted}>{label}</p>
                  <strong style={{ color: book.hidden ? undefined : tone(v) }}>{amount(v, true)}</strong>
                </div>
              ))}
            </div>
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
          <section className={`${s.card} anim-rise`} style={{ animationDelay: "90ms" }}>
            <div className={s.line}>
              <h2>
                我的持仓 <span className={s.muted}>{list.length} 只</span>
              </h2>
              {!!list.length && (
                <button
                  type="button"
                  className={s.link}
                  disabled={loading}
                  onClick={() => setTick((t) => t + 1)}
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
                <p className={s.muted}>搜索基金、ETF 或股票，填写份额与单位成本。</p>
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
                  <span>市值 / 现价</span>
                  <span>持有 / 今日</span>
                </div>
                {list.map((h) => (
                  <button
                    type="button"
                    className={s.row}
                    key={h.symbol}
                    onClick={() => setEditor({ target: h })}
                  >
                    <span>
                      <strong>{h.name}</strong>
                      <small>
                        {h.symbol} · {book.hidden ? "••" : h.units}
                      </small>
                    </span>
                    <span>
                      {amount(h.value)}
                      <small>{h.quote?.price ?? "待更新"}</small>
                    </span>
                    <span style={{ color: book.hidden ? undefined : tone(h.profit) }}>
                      {amount(h.profit, true)}
                      <small style={{ color: book.hidden ? undefined : tone(h.daily) }}>
                        {amount(h.daily, true)}
                      </small>
                    </span>
                    <small style={{ gridColumn: "1 / -1", textAlign: "left" }}>
                      {h.quote ? h.quote.source + " · " + h.quote.updatedAt : "暂未取得报价"} · 点击编辑
                    </small>
                  </button>
                ))}
                <p className={s.muted}>
                  分币种汇总。当天估算按当前份额与昨收差额计算，未计交易、分红及手续费。净值或行情缺失、跨日时，对应收益显示为
                  —。
                </p>
              </>
            )}
          </section>
        </div>
        <div className={s.column}>
          <Calendar book={book} day={day} currency={unit} />
          <section className={`${s.card} anim-rise`} style={{ animationDelay: "120ms" }}>
            <h2>本机存储</h2>
            <div className="mt-2">
              <p className={s.muted}>
                账本由此浏览器的所有使用者共享，退出账号后保留，清除网站数据会丢失。仅发送检索词和标的代码查询行情，截图、份额与成本不会上传。
              </p>
            </div>
          </section>
        </div>
      </div>
      {editor && (
        <Entry
          editor={editor}
          holdings={holdings}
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
