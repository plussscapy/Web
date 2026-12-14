"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAppState } from "@/components/AppProviders";
import { FloatingMastheadShell } from "@/components/FloatingMastheadShell";
import { GlassToast } from "@/components/GlassToast";
import type { TrendPoint } from "@/lib/market-data";
import { ThermometerGauge } from "./ThermometerGauge";
import {
  ThermometerHistoryChart,
  type ChartRangeKey,
} from "./ThermometerHistoryChart";
import {
  INDEX_VALUATIONS,
  THERMOMETER_ZONES,
  buildTrackedIndices,
  computeHistoryTemperatureSeries,
  getZoneForTemperature,
  type IndexValuationItem,
} from "./thermometer-utils";
import styles from "./thermometer.module.css";

type DividendBoardChoice = "sec-div" | "csidiv";

export function ThermometerClient() {
  const router = useRouter();
  const { resolvedTheme } = useAppState();
  const isDark = resolvedTheme === "dark";

  const [valuationItems, setValuationItems] = useState<IndexValuationItem[]>(INDEX_VALUATIONS);
  const [loadingValuations, setLoadingValuations] = useState(false);
  const trackedIndices = useMemo(() => buildTrackedIndices(valuationItems), [valuationItems]);

  const [selectedCode, setSelectedCode] = useState<string>(INDEX_VALUATIONS[0]?.code ?? "000922");
  const [dividendBoard, setDividendBoard] = useState<DividendBoardChoice>("sec-div");
  const [chartRange, setChartRange] = useState<ChartRangeKey>("1y");
  const [rawPoints, setRawPoints] = useState<TrendPoint[]>([]);
  const [loadingSeries, setLoadingSeries] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const etagRef = useRef<string | null>(null);

  const activeIndex = useMemo(
    () => trackedIndices.find((item) => item.code === selectedCode) ?? trackedIndices[0],
    [trackedIndices, selectedCode],
  );
  const activeIdxPos = Math.max(
    0,
    trackedIndices.findIndex((item) => item.code === activeIndex.code),
  );

  const activeBoardId =
    activeIndex.code === "000922" ? dividendBoard : activeIndex.boardId;
  const activeBoardLabel =
    activeIndex.code === "000922"
      ? dividendBoard === "sec-div"
        ? "红利低波指数"
        : "中证红利指数"
      : activeIndex.boardName;
  const activeBoardCode =
    activeIndex.code === "000922"
      ? dividendBoard === "sec-div"
        ? "H30269"
        : "000922.CSI"
      : activeIndex.boardCode;

  const apiRange = chartRange === "3m" || chartRange === "6m" ? "1m" : "1y";

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingValuations(true);
    const url =
      refreshTick > 0 ? "/api/market/valuations?refresh=1" : "/api/market/valuations";

    const loadValuations = async () => {
      try {
        const res = await fetch(url, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { items?: IndexValuationItem[] };
        if (!controller.signal.aborted && Array.isArray(data.items) && data.items.length > 0) {
          setValuationItems(data.items);
        }
      } catch {
        // Keep bundled / previous snapshot on network failure.
      } finally {
        if (!controller.signal.aborted) setLoadingValuations(false);
      }
    };

    void loadValuations();
    return () => controller.abort();
  }, [refreshTick]);

  useEffect(() => {
    const controller = new AbortController();
    etagRef.current = null;
    setLoadingSeries(true);

    const load = async () => {
      try {
        const res = await fetch(
          `/api/market/series?board=${encodeURIComponent(activeBoardId)}&range=${encodeURIComponent(apiRange)}`,
          {
            cache: "no-store",
            signal: controller.signal,
          },
        );
        if (!res.ok) {
          if (!controller.signal.aborted) setRawPoints([]);
          return;
        }
        const data = (await res.json()) as { points?: TrendPoint[] };
        if (!controller.signal.aborted) {
          setRawPoints(Array.isArray(data.points) ? data.points : []);
          etagRef.current = res.headers.get("ETag");
        }
      } catch {
        if (!controller.signal.aborted) setRawPoints([]);
      } finally {
        if (!controller.signal.aborted) setLoadingSeries(false);
      }
    };

    void load();
    return () => controller.abort();
  }, [activeBoardId, apiRange, refreshTick]);

  const historySeries = useMemo(() => {
    const full = computeHistoryTemperatureSeries(rawPoints);
    if (chartRange === "3m") return full.slice(-63);
    if (chartRange === "1y") return full.slice(-52);
    return full;
  }, [rawPoints, chartRange]);

  const valuation = activeIndex.valuation;
  const temperature = activeIndex.valuationTemperature;
  const zone = getZoneForTemperature(temperature);
  const accentColor = isDark ? zone.colorDark : zone.colorLight;

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/me");
    }
  };

  const handleRefresh = () => {
    setRefreshTick((n) => n + 1);
    showToast("正在同步最新估值与走势数据");
  };

  const scrollToGuide = () => {
    document.getElementById("zone-guide")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className={styles.page}>
      {/* Unified Soft-Glass Floating Subpage Masthead */}
      <FloatingMastheadShell
        shellClassName="[--masthead-shell-max-width:760px]"
        frameClassName="grid grid-cols-[minmax(44px,1fr)_auto_minmax(44px,1fr)] items-center gap-2"
      >
        <button
          type="button"
          onClick={handleBack}
          aria-label="返回上一页"
          className="justify-self-start w-11 h-11 rounded-full grid place-items-center cursor-pointer floating-masthead-btn"
        >
          <svg
            width="20"
            height="20"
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

        <h1 className="floating-masthead-title m-0 text-[16px] font-bold tracking-[-0.015em] truncate">
          红利温度计
        </h1>

        <button
          type="button"
          onClick={handleRefresh}
          aria-label="刷新走势数据"
          className="justify-self-end w-11 h-11 rounded-full grid place-items-center cursor-pointer floating-masthead-btn"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={loadingSeries || loadingValuations ? "anim-spin" : undefined}
            aria-hidden="true"
          >
            <path d="M21 12a9 9 0 1 1-2.64-6.36" />
            <path d="M21 3v6h-6" />
          </svg>
        </button>
      </FloatingMastheadShell>

      <GlassToast message={toastMessage} />

      <main className={`app-shell ${styles.main}`}>
        {/* Compact Hero Tagline & Index Segmented Switcher */}
        <div className={`${styles.heroBanner} anim-rise`}>
          <div className={styles.taglinePill}>
            <span
              aria-hidden="true"
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: accentColor }}
            />
            <span>感受红利赛道行情变化 · 把握估值温度信号</span>
          </div>

          <div
            role="tablist"
            aria-label="选择估值指数"
            className="relative grid w-full max-w-[360px] h-[40px] p-[3px] rounded-full"
            style={{
              gridTemplateColumns: `repeat(${trackedIndices.length}, minmax(0, 1fr))`,
              backgroundColor: "var(--subtle)",
            }}
          >
            <div
              aria-hidden="true"
              className="absolute top-[3px] left-[3px] bottom-[3px] rounded-full pointer-events-none shadow-sm"
              style={{
                width: `calc((100% - 6px) / ${trackedIndices.length})`,
                backgroundColor: "var(--surface)",
                transform: `translate3d(${activeIdxPos * 100}%, 0, 0)`,
                transition: "transform 420ms var(--ease-apple-spring)",
              }}
            />
            {trackedIndices.map((item) => {
              const selected = item.code === activeIndex.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setSelectedCode(item.code)}
                  className="relative z-10 h-[34px] rounded-full text-[13px] leading-none flex items-center justify-center cursor-pointer transition-colors duration-200"
                  style={{
                    color: selected ? "var(--text)" : "var(--muted)",
                    fontWeight: selected ? 650 : 500,
                  }}
                >
                  {item.shortName}
                </button>
              );
            })}
          </div>
        </div>

        {/* Card 1: Semicircular Pointer Gauge & Valuation Breakdown */}
        <section
          aria-label="当前市场温度"
          className={`${styles.glassCard} anim-rise`}
          style={{ animationDelay: "40ms" }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[180px]"
            style={{
              background: `radial-gradient(ellipse 80% 70% at 50% 0%, ${zone.color}${isDark ? "22" : "14"}, transparent 72%)`,
              transition: "background 400ms var(--ease-apple)",
            }}
          />

          <div className="relative z-10 space-y-4">
            {/* Top Meta Row */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="m-0 text-[16px] font-bold tracking-[-0.015em] text-[var(--text)]">
                    当前市场温度
                  </h2>
                  <span
                    className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums"
                    style={{
                      backgroundColor: `${zone.color}${isDark ? "28" : "18"}`,
                      color: accentColor,
                    }}
                  >
                    {zone.name} · {zone.action}
                  </span>
                </div>
                <p className="m-0 mt-1 text-[12px] text-[var(--muted)] tabular-nums">
                  {valuation.name}（{valuation.code}）· 近 {valuation.samples} 个交易日估值综合分位
                </p>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[12px] font-medium text-[var(--muted)] tabular-nums">
                  {valuation.end} 更新
                </div>
                <a
                  href={valuation.source}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 mt-0.5 text-[11.5px] font-medium text-[var(--brand)] transition-opacity hover:opacity-80"
                >
                  <span>中证指数</span>
                  <svg
                    width="11"
                    height="11"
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
              </div>
            </div>

            {/* Semicircular Pointer Gauge */}
            <div className="pt-1 pb-0.5">
              <ThermometerGauge
                temperature={temperature}
                theme={resolvedTheme}
                subtitle={`${valuation.name}估值温度`}
              />
            </div>

            {/* Signal Strip Banner */}
            <button
              type="button"
              onClick={scrollToGuide}
              className={styles.signalButton}
              style={{
                backgroundColor: `${zone.color}${isDark ? "1f" : "12"}`,
                border: `1px solid ${zone.color}${isDark ? "3a" : "2b"}`,
                color: accentColor,
              }}
            >
              <span className="text-[13.5px] font-semibold leading-snug">
                {zone.signal(valuation.name)}
              </span>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="shrink-0 opacity-85"
                aria-hidden="true"
              >
                <path d="m9 18 6-6-6-6" />
              </svg>
            </button>

            {/* PE & Dividend Yield Breakdown */}
            <div className="grid grid-cols-2 gap-3 tabular-nums">
              {(
                [
                  {
                    label: "市盈率 PE",
                    value: `${valuation.pe.value} 倍`,
                    percentile: valuation.pe.percentile,
                    hint: "越低越偏冷",
                    tempContribution: valuation.pe.percentile,
                  },
                  {
                    label: "股息率",
                    value: `${valuation.dividendYield.value}%`,
                    percentile: valuation.dividendYield.percentile,
                    hint: "越高越具防御性",
                    tempContribution: 100 - valuation.dividendYield.percentile,
                  },
                ] as const
              ).map((metric) => {
                const metricZone = getZoneForTemperature(metric.tempContribution);
                const barColor = isDark ? metricZone.colorDark : metricZone.colorLight;
                return (
                  <div key={metric.label} className={styles.metricTile}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-[var(--muted)]">
                        {metric.label}
                      </span>
                      <span className="text-[11px] text-[var(--muted)]">{metric.hint}</span>
                    </div>
                    <div className="mt-1.5 text-[18px] font-bold tracking-[-0.02em] text-[var(--text)]">
                      {metric.value}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11.5px] text-[var(--muted)]">
                      <span>{valuation.samples} 日分位</span>
                      <span className="font-semibold text-[var(--text-2)]">
                        {metric.percentile.toFixed(1)}%
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 rounded-full bg-[var(--border)] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${metric.percentile}%`,
                          backgroundColor: barColor,
                          transition: "width 520ms var(--ease-apple)",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Card 2: Historical Temperature & Index Dual-Axis Chart */}
        <section
          aria-label="历史温度与指数走势"
          className={`${styles.glassCard} anim-rise`}
          style={{ animationDelay: "90ms" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="m-0 text-[15.5px] font-bold tracking-[-0.015em] text-[var(--text)]">
                历史温度与指数走势
              </h2>
              <p className="m-0 mt-0.5 text-[12px] text-[var(--muted)] tabular-nums">
                {activeBoardLabel}（{activeBoardCode}）· 拖动图表可查看每日温度与点位
              </p>
            </div>

            {activeIndex.code === "000922" && (
              <div
                role="radiogroup"
                aria-label="切换红利指数标的"
                className="inline-flex items-center rounded-full p-[2px]"
                style={{ backgroundColor: "var(--subtle)" }}
              >
                {(
                  [
                    { id: "sec-div", label: "红利低波" },
                    { id: "csidiv", label: "中证红利" },
                  ] as const
                ).map((opt) => {
                  const active = dividendBoard === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setDividendBoard(opt.id)}
                      className="h-7 px-3 rounded-full text-[12px] cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active ? "var(--surface)" : "transparent",
                        color: active ? "var(--text)" : "var(--muted)",
                        fontWeight: active ? 600 : 500,
                        boxShadow: active ? "var(--shadow-card)" : "none",
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <ThermometerHistoryChart
            points={historySeries}
            indexLabel={activeBoardLabel}
            range={chartRange}
            onRangeChange={setChartRange}
            loading={loadingSeries}
            theme={resolvedTheme}
          />
        </section>

        {/* Card 3: Temperature Zone Legend & Methodology */}
        <section
          id="zone-guide"
          aria-label="温度区间说明"
          className={`${styles.glassCard} masthead-scroll-anchor anim-rise`}
          style={{ animationDelay: "130ms" }}
        >
          <div className="mb-3">
            <h2 className="m-0 text-[15.5px] font-bold tracking-[-0.015em] text-[var(--text)]">
              温度区间参考
            </h2>
            <p className="m-0 mt-0.5 text-[12px] text-[var(--muted)]">
              以 0°C–100°C 刻画估值冷热，辅助判断当前所处赔率位置
            </p>
          </div>

          <div className="space-y-1.5">
            {THERMOMETER_ZONES.map((z) => {
              const isCurrent = z.id === zone.id;
              const zColor = isDark ? z.colorDark : z.colorLight;
              return (
                <div
                  key={z.id}
                  className={styles.zoneRow}
                  style={{
                    backgroundColor: isCurrent
                      ? `${z.color}${isDark ? "1f" : "12"}`
                      : "var(--bg)",
                    borderColor: isCurrent
                      ? `${z.color}${isDark ? "44" : "30"}`
                      : "var(--border)",
                  }}
                >
                  <div className="flex items-center gap-2 tabular-nums">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: zColor }}
                    />
                    <span className="text-[12.5px] font-bold min-w-[62px]" style={{ color: zColor }}>
                      {z.min}–{z.max}°C
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[13px] font-semibold text-[var(--text)]">
                        {z.name}
                      </span>
                      <span className="text-[12px] font-medium" style={{ color: zColor }}>
                        {z.action}
                      </span>
                    </div>
                    <p className="m-0 mt-0.5 text-[11.5px] leading-[1.45] text-[var(--muted)]">
                      {z.guidance}
                    </p>
                  </div>
                  {isCurrent && (
                    <span
                      className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                      style={{
                        backgroundColor: `${z.color}${isDark ? "30" : "1c"}`,
                        color: zColor,
                      }}
                    >
                      当前
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Honest Data Source & Methodology Disclaimer */}
        <footer className="px-1 pt-1 text-[11.5px] leading-[1.65] text-[var(--muted)] space-y-1">
          <p className="m-0">
            数据来源：中证指数（总股本口径，每个交易日自动同步最新收盘估值）与实时行情接口。当前估值温度取自近{" "}
            {valuation.samples} 个交易日市盈率分位与股息率反向分位的均值（样本区间{" "}
            {valuation.start} 至 {valuation.end}），暂无经核实的 5 年或 10 年长期估值分位。
          </p>
          <p className="m-0">
            历史走势图中的温度曲线反映所选周期内指数收盘点位的相对分位位置；以上数据仅供参考，不构成任何投资建议。
          </p>
        </footer>
      </main>
    </div>
  );
}
