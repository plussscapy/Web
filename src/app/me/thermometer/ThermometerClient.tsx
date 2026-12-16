"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAppState } from "@/components/AppProviders";
import { FloatingMastheadShell } from "@/components/FloatingMastheadShell";
import { GlassToast } from "@/components/GlassToast";
import { StockBasicsMicroTip } from "@/components/StockBasicsMicroTip";
import { instrumentPath } from "@/lib/instruments";
import { ThermometerGauge } from "./ThermometerGauge";
import {
  ThermometerHistoryChart,
  type ChartRangeKey,
} from "./ThermometerHistoryChart";
import {
  INDEX_VALUATIONS,
  THERMOMETER_ZONES,
  computeValuationTemperature,
  filterHistoryByRange,
  formatSpanLabel,
  getZoneForTemperature,
  getZoneGuidance,
  normalizeValuationItem,
  type IndexValuationItem,
  type ThermometerCategoryFilter,
} from "./thermometer-utils";
import styles from "./thermometer.module.css";

const CATEGORY_FILTERS: readonly ThermometerCategoryFilter[] = [
  "全部",
  "宽基",
  "成长",
  "红利",
  "海外",
];

interface ThermometerClientProps {
  /** When true, renders cleanly inside `/market?tab=thermometer` without subpage masthead */
  embedded?: boolean;
}

export function ThermometerClient({ embedded = false }: ThermometerClientProps) {
  const router = useRouter();
  const { resolvedTheme } = useAppState();
  const isDark = resolvedTheme === "dark";

  const [valuationItems, setValuationItems] = useState<IndexValuationItem[]>(INDEX_VALUATIONS);
  const [loadingValuations, setLoadingValuations] = useState(false);
  const [category, setCategory] = useState<ThermometerCategoryFilter>("全部");
  const [selectedCode, setSelectedCode] = useState<string>(INDEX_VALUATIONS[0]?.code ?? "000300");
  const [chartRange, setChartRange] = useState<ChartRangeKey>("5y");
  const [refreshTick, setRefreshTick] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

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
        const data = (await res.json()) as {
          items?: Array<Partial<IndexValuationItem> & { code: string; name: string }>;
        };
        if (!controller.signal.aborted && Array.isArray(data.items) && data.items.length > 0) {
          setValuationItems(data.items.map(normalizeValuationItem));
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

  const availableCategories = useMemo(() => {
    const present = new Set(valuationItems.map((item) => item.category));
    return CATEGORY_FILTERS.filter((cat) => cat === "全部" || present.has(cat));
  }, [valuationItems]);

  const filteredItems = useMemo(() => {
    if (category === "全部") return valuationItems;
    return valuationItems.filter((item) => item.category === category);
  }, [valuationItems, category]);

  const activeItem = useMemo(
    () =>
      valuationItems.find((item) => item.code === selectedCode) ??
      filteredItems[0] ??
      valuationItems[0],
    [valuationItems, filteredItems, selectedCode],
  );

  const historySeries = useMemo(
    () => filterHistoryByRange(activeItem?.history ?? [], chartRange),
    [activeItem?.history, chartRange],
  );

  if (!activeItem) return null;

  const temperature = computeValuationTemperature(activeItem);
  const zone = getZoneForTemperature(temperature);
  const accentColor = isDark ? zone.colorDark : zone.colorLight;
  const spanLabel = formatSpanLabel(activeItem);

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/me");
    }
  };

  const handleRefresh = () => {
    setRefreshTick((n) => n + 1);
    showToast("正在同步最新指数估值数据");
  };

  const scrollToGuide = () => {
    document.getElementById("zone-guide")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const metricTiles = [
    {
      label: "市盈率 PE",
      value: activeItem.pe.value > 0 ? `${activeItem.pe.value.toFixed(2)} 倍` : "—",
      percentile: activeItem.pe.percentile,
      hint: "越低越偏冷",
      tempContribution: activeItem.pe.percentile,
    },
    ...(activeItem.pb
      ? [
          {
            label: "市净率 PB",
            value: `${activeItem.pb.value.toFixed(2)} 倍`,
            percentile: activeItem.pb.percentile,
            hint: "越低越具安全边际",
            tempContribution: activeItem.pb.percentile,
          },
        ]
      : []),
    ...(activeItem.dividendYield
      ? [
          {
            label: "股息率",
            value: `${activeItem.dividendYield.value.toFixed(2)}%`,
            percentile: activeItem.dividendYield.percentile,
            hint: "越高越具防御性",
            tempContribution: 100 - activeItem.dividendYield.percentile,
          },
        ]
      : []),
  ];

  const backHrefParam = embedded ? "%2Fmarket%3Ftab%3Dthermometer" : "%2Fme%2Fthermometer";

  const content = (
    <>
      <GlassToast message={toastMessage} />

      {/* Category Filter + Refresh Header */}
      <div className={styles.embeddedHeader}>
        <div className={styles.categoryRow} role="group" aria-label="指数分类筛选">
          {availableCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              className={styles.categoryChip}
              aria-pressed={category === cat}
              onClick={() => setCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
        {embedded && (
          <button
            type="button"
            className={styles.refreshInline}
            onClick={handleRefresh}
            disabled={loadingValuations}
            aria-label="刷新估值数据"
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={loadingValuations ? "anim-spin" : undefined}
              aria-hidden="true"
            >
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <path d="M21 3v6h-6" />
            </svg>
            <span>{loadingValuations ? "同步中" : "同步估值"}</span>
          </button>
        )}
      </div>

      {/* Multi-Index Valuation Overview Grid */}
      <section aria-label="主流指数估值温度总览" className={styles.overviewGrid}>
        {filteredItems.map((item) => {
          const itemTemp = computeValuationTemperature(item);
          const itemZone = getZoneForTemperature(itemTemp);
          const itemColor = isDark ? itemZone.colorDark : itemZone.colorLight;
          const isSelected = item.code === activeItem.code;
          const primaryRep = item.representatives[0];

          return (
            <div
              key={item.code}
              role="button"
              tabIndex={0}
              data-active={isSelected ? "true" : undefined}
              className={styles.indexCard}
              onClick={() => setSelectedCode(item.code)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSelectedCode(item.code);
                }
              }}
            >
              <div>
                <div className={styles.indexCardTop}>
                  <div className="min-w-0">
                    <div className={styles.indexName}>{item.name}</div>
                    <div className={styles.indexCode}>
                      {item.market} · {item.code}
                    </div>
                  </div>
                  <span
                    className={styles.tempPill}
                    style={{
                      backgroundColor: `${itemZone.color}${isDark ? "2a" : "18"}`,
                      color: itemColor,
                    }}
                  >
                    {itemTemp}°C {itemZone.name}
                  </span>
                </div>

                <div className={`${styles.tempMeter} mt-2.5`} aria-hidden="true">
                  <div
                    className={styles.tempMeterFill}
                    style={{
                      width: `${Math.max(itemTemp, 4)}%`,
                      backgroundColor: itemColor,
                    }}
                  />
                </div>

                <div className={`${styles.indexCardMeta} mt-2`}>
                  <span>PE {item.pe.value > 0 ? item.pe.value.toFixed(1) : "—"}</span>
                  <span>{formatSpanLabel(item)}</span>
                </div>
              </div>

              {primaryRep && (
                <Link
                  href={`${instrumentPath(primaryRep.symbol)}?back=${backHrefParam}`}
                  className={styles.repLink}
                  onClick={(e) => e.stopPropagation()}
                  title={`查看 ${primaryRep.name} 详情`}
                >
                  <span className="truncate">{primaryRep.name}</span>
                  <span aria-hidden="true">›</span>
                </Link>
              )}
            </div>
          );
        })}
      </section>

      {/* Lightweight Micro-Learning Strip */}
      <StockBasicsMicroTip context="thermometer" />

      {/* Card 1: Active Index Semicircular Pointer Gauge & Valuation Breakdown */}
      <section
        aria-label="当前选中指数估值温度"
        className={`${styles.glassCard} anim-rise`}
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
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="m-0 text-[16px] font-bold tracking-[-0.015em] text-[var(--text)]">
                  {activeItem.name}估值温度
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
                {activeItem.basisLabel} · {spanLabel}历史分位（{activeItem.start} 至 {activeItem.end}，共 {activeItem.samples} 个样本）
              </p>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[12px] font-medium text-[var(--muted)] tabular-nums">
                {activeItem.end} 更新
              </div>
              {activeItem.source && activeItem.source.startsWith("http") ? (
                <a
                  href={activeItem.source}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 mt-0.5 text-[11.5px] font-medium text-[var(--brand)] transition-opacity hover:opacity-80"
                >
                  <span>数据源</span>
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
              ) : (
                <span className="text-[11.5px] text-[var(--muted)]">{activeItem.source}</span>
              )}
            </div>
          </div>

          {/* Semicircular Pointer Gauge */}
          <div className="pt-1 pb-0.5">
            <ThermometerGauge
              temperature={temperature}
              theme={resolvedTheme}
              subtitle={`${activeItem.name} · ${spanLabel}估值温度`}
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
              {zone.signal(activeItem.name)}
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

          {/* Representative ETFs / Index Funds Action Strip */}
          {activeItem.representatives.length > 0 && (
            <div className={styles.repStrip}>
              <span className="text-[12.5px] font-semibold text-[var(--text-2)]">
                查看代表 ETF / 指数基金
              </span>
              <div className={styles.repChipRow}>
                {activeItem.representatives.map((rep) => (
                  <Link
                    key={rep.symbol}
                    href={`${instrumentPath(rep.symbol)}?back=${backHrefParam}`}
                    className={styles.repChip}
                  >
                    <span>{rep.name}</span>
                    <span className="opacity-75 text-[11px]">{rep.symbol.replace(/^(sh|sz|fund)/, "")}</span>
                    <span aria-hidden="true">›</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* PE / PB / Dividend Yield Breakdown */}
          <div className={`${styles.metricGrid} tabular-nums`}>
            {metricTiles.map((metric) => {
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
                    <span>{spanLabel}分位</span>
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

      {/* Card 2: Unified Historical Valuation Temperature Chart */}
      <section
        aria-label="历史估值温度走势"
        className={`${styles.glassCard} anim-rise`}
      >
        <div className="mb-3">
          <h2 className="m-0 text-[15.5px] font-bold tracking-[-0.015em] text-[var(--text)]">
            历史估值温度曲线
          </h2>
          <p className="m-0 mt-0.5 text-[12px] text-[var(--muted)] tabular-nums">
            与上方仪表盘同口径（{activeItem.basisLabel}）· 拖动图表可查看各时点温度与估值
          </p>
        </div>

        <ThermometerHistoryChart
          points={historySeries}
          indexLabel={activeItem.name}
          basisLabel={activeItem.basisLabel}
          range={chartRange}
          onRangeChange={setChartRange}
          loading={loadingValuations && historySeries.length === 0}
          theme={resolvedTheme}
        />
      </section>

      {/* Card 3: Temperature Zone Legend & Methodology */}
      <section
        id="zone-guide"
        aria-label="温度区间说明"
        className={`${styles.glassCard} masthead-scroll-anchor anim-rise`}
      >
        <div className="mb-3">
          <h2 className="m-0 text-[15.5px] font-bold tracking-[-0.015em] text-[var(--text)]">
            温度区间参考
          </h2>
          <p className="m-0 mt-0.5 text-[12px] text-[var(--muted)]">
            以 0°C–100°C 刻画历史估值冷热位置，辅助判断配置节奏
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
                    {getZoneGuidance(z, activeItem.yearsSpan)}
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
          当前指数（{activeItem.name}）口径：{activeItem.basisLabel}，样本区间{" "}
          {activeItem.start} 至 {activeItem.end}（{spanLabel}，共 {activeItem.samples} 个真实交易日/样本）。仪表盘温度与下方历史曲线采用完全一致的估值分位口径。
        </p>
        <p className="m-0">
          历史分位仅反映统计窗口内的相对位置，不代表未来表现，以上数据仅供参考，不构成投资建议。
        </p>
      </footer>
    </>
  );

  if (embedded) {
    return <div className={styles.embeddedWrap}>{content}</div>;
  }

  return (
    <div className={styles.page}>
      <FloatingMastheadShell
        shellClassName="[--masthead-shell-max-width:820px]"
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
          估值温度计
        </h1>

        <button
          type="button"
          onClick={handleRefresh}
          aria-label="刷新估值数据"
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
            className={loadingValuations ? "anim-spin" : undefined}
            aria-hidden="true"
          >
            <path d="M21 12a9 9 0 1 1-2.64-6.36" />
            <path d="M21 3v6h-6" />
          </svg>
        </button>
      </FloatingMastheadShell>

      <main className={`app-shell ${styles.main}`}>{content}</main>
    </div>
  );
}
