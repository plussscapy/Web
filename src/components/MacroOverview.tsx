"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  INDEX_VALUATIONS,
  computeValuationTemperature,
  formatSpanLabel,
  getZoneForTemperature,
  normalizeValuationItem,
  type IndexValuationItem,
} from "@/app/me/thermometer/thermometer-utils";

type Reading = { name: string; unit: string; value: number; asOf: string; source: string };

export function ValuationRows({ dividendOnly = false }) {
  const [items, setItems] = useState<IndexValuationItem[]>(INDEX_VALUATIONS);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/market/valuations", { cache: "no-store", signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            items?: Array<Partial<IndexValuationItem> & { code: string; name: string }>;
          } | null,
        ) => {
          if (!controller.signal.aborted && Array.isArray(data?.items) && data.items.length > 0) {
            setItems(data.items.map(normalizeValuationItem));
          }
        },
      )
      .catch(() => {
        // Keep fallback snapshot on transient error.
      });
    return () => controller.abort();
  }, []);

  const visible = dividendOnly
    ? items.filter((v) => v.category === "红利" || v.code === "000922" || v.code === "H30269").slice(0, 2)
    : items.slice(0, 6);

  return (
    <div className="space-y-2 text-sm">
      {(visible.length ? visible : items.slice(0, 1)).map((v) => {
        const temp = computeValuationTemperature(v);
        const zone = getZoneForTemperature(temp);
        const span = formatSpanLabel(v);
        const metrics: Array<{ label: string; value: string; percentile: number }> = [
          {
            label: "市盈率",
            value: v.pe.value > 0 ? `${v.pe.value.toFixed(2)}倍` : "—",
            percentile: v.pe.percentile,
          },
        ];
        if (v.dividendYield) {
          metrics.push({
            label: "股息率",
            value: `${v.dividendYield.value.toFixed(2)}%`,
            percentile: v.dividendYield.percentile,
          });
        } else if (v.pb) {
          metrics.push({
            label: "市净率",
            value: `${v.pb.value.toFixed(2)}倍`,
            percentile: v.pb.percentile,
          });
        }

        return (
          <div key={v.code} className="py-3 border-t border-[var(--border)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <strong className="truncate">{v.name}</strong>
                <span
                  className="inline-flex items-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums shrink-0"
                  style={{
                    backgroundColor: `${zone.color}20`,
                    color: zone.colorLight,
                  }}
                >
                  {temp}°C {zone.name}
                </span>
              </div>
              {v.source && v.source.startsWith("http") ? (
                <a
                  href={v.source}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 text-xs font-medium text-[var(--brand)] transition-opacity hover:opacity-80 shrink-0"
                >
                  <span>{v.end}</span>
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M7 17 17 7" />
                    <path d="M7 7h10v10" />
                  </svg>
                </a>
              ) : (
                <span className="text-xs text-[var(--muted)] tabular-nums shrink-0">{v.end}</span>
              )}
            </div>
            <div className={`grid ${metrics.length > 1 ? "grid-cols-2" : "grid-cols-1"} gap-3 mt-2 tabular-nums`}>
              {metrics.map((metric) => (
                <div key={metric.label}>
                  {metric.label} {metric.value}
                  <div className="text-xs text-[var(--muted)] mt-1">
                    {span}分位 {metric.percentile.toFixed(1)}%
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-[var(--border)] overflow-hidden">
                    <div
                      className="rounded-full h-full bg-[var(--brand)]"
                      style={{
                        width: `${Math.max(0, Math.min(100, metric.percentile))}%`,
                        transition: "width 500ms var(--ease-apple)",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
      <p className="text-xs leading-5 text-[var(--muted)]">
        分位按各指数实际可用长期历史区间计算（起止日期与口径详见估值温度计），仅供参考。
      </p>
    </div>
  );
}

function useDisclosure(key: string) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try { setOpen(localStorage.getItem(key) === "1" || (key.endsWith("macro") && location.hash === "#macro")); }
    catch { /* Optional preference */ }
  }, [key]);
  return [open, () => {
    setOpen(!open);
    try { localStorage.setItem(key, open ? "0" : "1"); } catch { /* Optional preference */ }
  }] as const;
}

export function MacroOverview() {
  const [readings, setReadings] = useState<Reading[]>();
  const [attempt, setAttempt] = useState(0);
  const [valuationOpen, toggleValuation] = useDisclosure("trendlens.market.valuation");
  const [open, toggle] = useDisclosure("trendlens.market.macro");
  const [missing, setMissing] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const refresh = () =>
      fetch("/api/market/macro", { signal: controller.signal })
        .then((r) => r.json())
        .then((data) => {
          if (controller.signal.aborted) return;
          setReadings(data.readings ?? []);
          setMissing(data.missing ?? []);
        })
        .catch(() => {
          if (!controller.signal.aborted) { setMissing([]); setReadings([]); }
        });
    void refresh();
    const timer = setInterval(refresh, 300000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [attempt, open]);

  return (
    <section
      id="macro"
      className="masthead-scroll-anchor anim-rise rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-1"
      style={{ boxShadow: "var(--shadow-card)" }}
    >
      <button type="button" aria-expanded={open} onClick={toggle} className="market-heading">
        <strong>跨资产行情</strong>
        <span>{missing.length ? missing.length + " 项未更新" : "黄金 · 汇率 · 国债 · 资金"}　{open ? "收起" : "展开"}</span>
      </button>
      {open && <div className="pb-3">
      {!readings ? (
        <div
          role="status"
          aria-busy="true"
          className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3"
        >
          <span className="sr-only">正在获取跨资产行情…</span>
          {[0, 1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              aria-hidden="true"
              className={`space-y-1.5 ${idx === 4 ? "col-span-2 lg:col-span-1" : ""}`}
            >
              <div className="skeleton-shimmer h-3 w-16 rounded" />
              <div className="skeleton-shimmer h-5 w-24 rounded-md" />
              <div className="skeleton-shimmer h-3 w-20 rounded" />
            </div>
          ))}
        </div>
      ) : (
        <div className="anim-fade-soft mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {readings.map((r) => (
            <div
              key={r.name}
              className={`text-xs text-[var(--muted)] ${r.unit === "亿元" ? "col-span-2 lg:col-span-1" : ""}`}
            >
              {r.name}
              <strong
                className="block my-1 text-base text-[var(--text)] tabular-nums"
                style={{
                  color:
                    r.unit !== "亿元" || !r.value
                      ? undefined
                      : r.value > 0
                        ? "var(--bull-fg)"
                        : "var(--bear-fg)",
                }}
              >
                {r.value.toLocaleString("zh-CN", { maximumFractionDigits: r.unit === "亿元" ? 2 : 4 })}{" "}
                <small className="font-normal text-xs">{r.unit}</small>
              </strong>
              {r.source} · {r.asOf.includes("T") ? "北京 " : "数据日 "}
              <span className="whitespace-nowrap">
                {r.asOf.includes("T")
                  ? new Date(r.asOf).toLocaleString("zh-CN", {
                      timeZone: "Asia/Shanghai",
                      month: "numeric",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : r.asOf}
              </span>
            </div>
          ))}
        </div>
      )}

      {readings && (missing.length > 0 || !readings.length) && (
        <div className="anim-fade-soft flex items-center justify-between text-sm text-[var(--muted)] min-h-11 mt-1">
          <span role="status">{missing.length ? missing.join("、") + " 暂未更新" : "跨资产行情请求失败"}</span>
          <button
            type="button"
            className="min-h-11 px-3 rounded-full font-semibold text-[var(--brand)] cursor-pointer transition-transform active:scale-95"
            onClick={() => {
              setReadings(undefined);
              setAttempt((n) => n + 1);
            }}
          >
            重试
          </button>
        </div>
      )}

      </div>}
      <div className="border-t border-[var(--border)]">
        <button
          type="button"
          aria-expanded={valuationOpen}
          onClick={toggleValuation}
          className="w-full min-h-[44px] pt-2 pb-0.5 flex items-center justify-between gap-2 text-left text-sm font-semibold text-[var(--brand)] cursor-pointer transition-opacity active:opacity-75"
        >
          <span>指数估值温度计</span>
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            style={{
              color: "var(--muted)",
              transform: valuationOpen ? "rotate(90deg)" : "rotate(0deg)",
              transition: "transform 260ms var(--ease-apple)",
            }}
          >
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>
        <div
          className="collapsible-grid"
          data-open={valuationOpen ? "true" : "false"}
          aria-hidden={!valuationOpen}
          inert={!valuationOpen ? true : undefined}
        >
          <div className="collapsible-inner">
            <div className="pt-2.5 space-y-2.5">
              {valuationOpen && <ValuationRows />}
              <div className="flex justify-end">
                <Link
                  href="/market?tab=thermometer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand)] transition-opacity hover:opacity-80"
                >
                  <span>打开完整估值温度计</span>
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
