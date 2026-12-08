"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useAppState } from "@/components/AppProviders";
import { JapanKoreaTabView } from "@/components/JapanKoreaTabView";
import { MarketBoardEditorSheet } from "@/components/MarketBoardEditorSheet";
import { SectorBoardTabView } from "@/components/SectorBoardTabView";
import { WatchlistTabView } from "@/components/WatchlistTabView";
import {
  ALL_MARKET_BOARDS,
  DEFAULT_BOARD_IDS,
  MARKET_RANGES,
  MARKET_TREND_SUMMARY,
  MAX_MARKET_BOARDS,
  type MarketIndexData,
  type MarketRange,
  type TrendPoint,
} from "@/lib/market-data";

export { MARKET_TREND_SUMMARY };

type MarketSubTab = "overview" | "watchlist" | "jk" | "sectors";

const MARKET_SUB_TABS: {
  key: MarketSubTab;
  label: string;
  title: string;
  subtitle: string;
}[] = [
  {
    key: "overview",
    label: "大盘",
    title: "大盘走势",
    subtitle: "追踪 A 股、港股与美股核心宽基指数及板块走势",
  },
  {
    key: "watchlist",
    label: "自选",
    title: "我的自选",
    subtitle: "一站式追踪关注标的、ETF 与全球指数涨跌表现",
  },
  {
    key: "jk",
    label: "日韩",
    title: "日韩市场",
    subtitle: "追踪韩国 KOSPI / KOSDAQ 与日本日经225 / TOPIX 核心板块",
  },
  {
    key: "sectors",
    label: "板块",
    title: "热门板块",
    subtitle: "美股盘前及全球主线赛道实时热度与涨跌速览",
  },
];

function formatPrice(val: number): string {
  return val.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatSigned(val: number, suffix = ""): string {
  const sign = val > 0 ? "+" : "";
  return `${sign}${val.toFixed(2)}${suffix}`;
}

function MiniSparkline({
  points,
  color,
}: {
  points: TrendPoint[];
  color: string;
}) {
  const vals = points.map((p) => p.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = Math.max(max - min, 0.01);
  const w = 54;
  const h = 22;
  const d = points
    .map((p, i) => {
      const x = points.length <= 1 ? 0 : (i / (points.length - 1)) * w;
      const y = h - 2 - ((p.value - min) / span) * (h - 4);
      return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="shrink-0">
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MarketTrendView() {
  const { marketColor, resolvedTheme, marketBoardIds, setMarketBoardIds } = useAppState();
  const [activeTab, setActiveTab] = useState<MarketSubTab>("overview");
  const [editorOpen, setEditorOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string>(DEFAULT_BOARD_IDS[0]);
  const [range, setRange] = useState<MarketRange>("1d");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const boardIds = useMemo(() => {
    const valid = marketBoardIds
      .filter((id) => ALL_MARKET_BOARDS.some((b) => b.id === id))
      .slice(0, MAX_MARKET_BOARDS);
    return valid.length > 0 ? valid : DEFAULT_BOARD_IDS;
  }, [marketBoardIds]);

  useEffect(() => {
    if (!boardIds.includes(selectedId)) {
      setSelectedId(boardIds[0]);
    }
  }, [boardIds, selectedId]);

  const handleChangeBoardIds = (nextIds: string[]) => {
    const cleaned = nextIds.slice(0, MAX_MARKET_BOARDS);
    if (cleaned.length === 0) return;
    setMarketBoardIds(cleaned);
    if (!cleaned.includes(selectedId)) {
      setSelectedId(cleaned[0]);
    }
  };

  useEffect(() => {
    setHoverIdx(null);
  }, [selectedId, range]);

  const visibleBoards = useMemo(
    () =>
      boardIds
        .map((id) => ALL_MARKET_BOARDS.find((item) => item.id === id))
        .filter((item): item is MarketIndexData => Boolean(item)),
    [boardIds]
  );

  const activeIndex = useMemo(
    () =>
      visibleBoards.find((item) => item.id === selectedId) ??
      visibleBoards[0] ??
      ALL_MARKET_BOARDS[0],
    [visibleBoards, selectedId]
  );

  const series = activeIndex.series[range];

  // Resolved concrete hex colors for SVG strokes & gradients, synced with theme + cn/global preference
  const redHex = resolvedTheme === "dark" ? "#f87171" : "#dc2626";
  const greenHex = resolvedTheme === "dark" ? "#4ade80" : "#16a34a";
  const bullHex = marketColor === "global" ? greenHex : redHex;
  const bearHex = marketColor === "global" ? redHex : greenHex;

  const firstPoint = series[0];
  const lastPoint = series[series.length - 1];
  const activePoint =
    hoverIdx !== null && series[hoverIdx] ? series[hoverIdx] : lastPoint;

  const baseline = range === "1d" ? activeIndex.prevClose : firstPoint.value;
  const activeDiff = activePoint.value - baseline;
  const activeDiffPct = baseline > 0 ? (activeDiff / baseline) * 100 : 0;
  const isPeriodUp = activeDiff >= 0;

  const seriesIsUp =
    range === "1d"
      ? activeIndex.change >= 0
      : lastPoint.value >= firstPoint.value;
  const chartHex = seriesIsUp ? bullHex : bearHex;

  // SVG chart layout
  const W = 560;
  const H = 236;
  const padL = 8;
  const padR = 58;
  const padT = 14;
  const priceH = 152;
  const volTop = padT + priceH + 12;
  const volH = 34;
  const plotW = W - padL - padR;

  const values = series.map((p) => p.value);
  const rawMin = Math.min(...values, range === "1d" ? activeIndex.prevClose : Infinity);
  const rawMax = Math.max(...values, range === "1d" ? activeIndex.prevClose : -Infinity);
  const padVal = Math.max((rawMax - rawMin) * 0.14, rawMax * 0.002);
  const minVal = rawMin - padVal;
  const maxVal = rawMax + padVal;

  const xOf = (i: number) =>
    series.length <= 1 ? padL : padL + (i / (series.length - 1)) * plotW;
  const yOf = (v: number) =>
    padT + ((maxVal - v) / Math.max(maxVal - minVal, 0.001)) * priceH;

  const linePath = series
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xOf(i).toFixed(1)} ${yOf(p.value).toFixed(1)}`)
    .join(" ");

  const areaPath = `${linePath} L ${xOf(series.length - 1).toFixed(1)} ${(padT + priceH).toFixed(1)} L ${xOf(0).toFixed(1)} ${(padT + priceH).toFixed(1)} Z`;

  const activeIdx = hoverIdx !== null ? hoverIdx : series.length - 1;
  const activeX = xOf(activeIdx);
  const activeY = yOf(activePoint.value);

  const handleChartPointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const norm = Math.max(0, Math.min(1, (relX - padL) / plotW));
    const idx = Math.round(norm * (series.length - 1));
    setHoverIdx(idx);
  };

  const rangeIdx = MARKET_RANGES.findIndex((r) => r.key === range);
  const yTicks = [maxVal, (maxVal + minVal) / 2, minVal];
  const gradId = `mktPageArea-${activeIndex.id}-${range}`;

  const breadthTotal = Math.max(
    1,
    activeIndex.breadth.up + activeIndex.breadth.flat + activeIndex.breadth.down
  );
  const upWidth = (activeIndex.breadth.up / breadthTotal) * 100;
  const flatWidth = (activeIndex.breadth.flat / breadthTotal) * 100;
  const downWidth = (activeIndex.breadth.down / breadthTotal) * 100;

  const handleJumpFromWatchlist = (boardId?: string) => {
    if (boardId && boardIds.includes(boardId)) {
      setSelectedId(boardId);
    }
    setActiveTab("overview");
  };

  const activeTabMeta =
    MARKET_SUB_TABS.find((t) => t.key === activeTab) ?? MARKET_SUB_TABS[0];
  const activeTabIdx = Math.max(
    0,
    MARKET_SUB_TABS.findIndex((t) => t.key === activeTab)
  );

  return (
    <main className="app-shell pt-4 lg:pt-6 page-bottom-clearance flex flex-col gap-4 max-w-[920px]">
      {/* Page Title & Top Sub-Tab Switcher (大盘 / 自选 / 日韩 / 板块) */}
      <header className="anim-rise flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1
            className="m-0 text-[23px] lg:text-[26px] font-bold tracking-[-0.02em]"
            style={{ color: "var(--text)" }}
          >
            {activeTabMeta.title}
          </h1>
          <p className="m-0 mt-0.5 text-[12.5px]" style={{ color: "var(--muted)" }}>
            {activeTabMeta.subtitle}
          </p>
        </div>

        {/* Apple-Spring 4-Tab Switcher */}
        <div
          role="tablist"
          aria-label="走势子栏目"
          className="relative grid grid-cols-4 p-[3px] h-[38px] w-full sm:w-[296px] rounded-full shrink-0 border"
          style={{
            backgroundColor: "var(--subtle)",
            borderColor: "var(--border)",
          }}
        >
          <div
            aria-hidden="true"
            className="absolute top-[3px] left-[3px] bottom-[3px] rounded-full pointer-events-none shadow-sm"
            style={{
              width: "calc((100% - 6px) / 4)",
              backgroundColor: "var(--surface)",
              transform: `translate3d(${activeTabIdx * 100}%, 0, 0)`,
              transition: "transform 420ms var(--ease-apple-spring)",
            }}
          />
          {MARKET_SUB_TABS.map((tab) => {
            const selected = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.key)}
                className="relative z-10 h-[30px] rounded-full text-[13px] cursor-pointer transition-colors duration-200"
                style={{
                  color: selected ? "var(--text)" : "var(--muted)",
                  fontWeight: selected ? 600 : 500,
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {activeTab === "overview" ? (
        <>
          {/* Core Indices Section Header + Edit Button */}
          <div className="anim-rise flex flex-col gap-2" style={{ animationDelay: "40ms" }}>
            <div className="flex items-center justify-between px-0.5">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-semibold" style={{ color: "var(--text-2)" }}>
                  关注板块
                </span>
                <span
                  className="text-[11.5px] font-medium tabular-nums"
                  style={{ color: "var(--muted)" }}
                >
                  {visibleBoards.length}/{MAX_MARKET_BOARDS}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setEditorOpen(true)}
                className="h-7 px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer border transition-transform active:scale-95"
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)",
                  color: "var(--brand)",
                }}
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                </svg>
                <span>编辑</span>
              </button>
            </div>

            {/* Core Indices Grid (up to 6 customizable boards) */}
            <section
              aria-label="核心宽基指数"
              className="grid grid-cols-2 sm:grid-cols-3 gap-2.5"
            >
              {visibleBoards.map((item) => {
                const selected = item.id === activeIndex.id;
                const up = item.change >= 0;
                const sparkHex = up ? bullHex : bearHex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSelectedId(item.id)}
                    className="rounded-[14px] border p-3 text-left cursor-pointer transition-all duration-200 active:scale-[0.98]"
                    style={{
                      backgroundColor: selected ? "var(--brand-soft)" : "var(--surface)",
                      borderColor: selected ? "var(--brand)" : "var(--border)",
                      boxShadow: selected
                        ? "0 4px 14px rgba(23, 78, 166, 0.08)"
                        : "var(--shadow-card)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className="text-[13.5px] font-semibold truncate"
                        style={{ color: "var(--text)" }}
                      >
                        {item.name}
                      </span>
                      <span
                        className="text-[10.5px] px-1.5 py-0.5 rounded-full font-medium shrink-0"
                        style={{
                          backgroundColor: selected ? "var(--surface)" : "var(--subtle)",
                          color: "var(--muted)",
                        }}
                      >
                        {item.market}
                      </span>
                    </div>

                    <div className="mt-2 flex items-end justify-between gap-1.5">
                      <div className="min-w-0">
                        <div
                          className="text-[16.5px] font-bold leading-tight tabular-nums"
                          style={{ color: "var(--text)" }}
                        >
                          {formatPrice(item.price)}
                        </div>
                        <div
                          className="mt-0.5 text-[12px] font-semibold tabular-nums"
                          style={{ color: up ? "var(--bull-fg)" : "var(--bear-fg)" }}
                        >
                          {formatSigned(item.changePct, "%")}
                        </div>
                      </div>
                      <MiniSparkline points={item.series["1d"]} color={sparkHex} />
                    </div>
                  </button>
                );
              })}

              {/* Quick Add Slot when fewer than 6 boards */}
              {visibleBoards.length < MAX_MARKET_BOARDS && (
                <button
                  type="button"
                  onClick={() => setEditorOpen(true)}
                  className="rounded-[14px] border border-dashed p-3 flex flex-col items-center justify-center gap-1 min-h-[88px] cursor-pointer transition-colors hover:opacity-85 active:scale-[0.98]"
                  style={{
                    backgroundColor: "transparent",
                    borderColor: "var(--border-strong)",
                    color: "var(--muted)",
                  }}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                  <span className="text-[12px] font-medium">添加板块</span>
                </button>
              )}
            </section>
          </div>

          {/* Main Interactive Trend Card */}
          <section
            aria-label="指数走势详情"
            className="anim-rise rounded-[16px] border p-4 md:p-5 space-y-4"
            style={{
              animationDelay: "90ms",
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              boxShadow: "var(--shadow-card)",
            }}
          >
            {/* Selected Index Readout */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[17px] font-bold" style={{ color: "var(--text)" }}>
                    {activeIndex.name}
                  </span>
                  <span
                    className="text-[11.5px] font-medium tabular-nums"
                    style={{ color: "var(--muted)" }}
                  >
                    {activeIndex.code}
                  </span>
                </div>
                <div className="mt-1.5 flex items-baseline gap-2.5 flex-wrap tabular-nums">
                  <span
                    className="text-[30px] leading-none font-extrabold tracking-[-0.02em]"
                    style={{ color: isPeriodUp ? "var(--bull-fg)" : "var(--bear-fg)" }}
                  >
                    {formatPrice(activePoint.value)}
                  </span>
                  <span
                    className="px-2.5 py-0.5 rounded-full text-[12.5px] font-semibold"
                    style={{
                      backgroundColor: isPeriodUp ? "var(--bull-bg)" : "var(--bear-bg)",
                      color: isPeriodUp ? "var(--bull-fg)" : "var(--bear-fg)",
                    }}
                  >
                    {formatSigned(activeDiff)} ({formatSigned(activeDiffPct, "%")})
                  </span>
                </div>
              </div>

              <div
                className="text-right text-[11.5px] tabular-nums shrink-0"
                style={{ color: "var(--muted)" }}
              >
                <div>{hoverIdx !== null ? "定位时间" : "更新时间"}</div>
                <div className="mt-0.5 font-medium" style={{ color: "var(--text-2)" }}>
                  {hoverIdx !== null ? activePoint.label : activeIndex.updatedAt}
                </div>
              </div>
            </div>

            {/* Interactive SVG Trend + Volume Chart */}
            <div className="w-full">
              <svg
                viewBox={`0 0 ${W} ${H}`}
                className="w-full h-auto touch-pan-y select-none cursor-crosshair"
                onPointerMove={handleChartPointer}
                onPointerDown={handleChartPointer}
                onPointerLeave={() => setHoverIdx(null)}
                aria-label={`${activeIndex.name}走势图`}
              >
                <defs>
                  <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={chartHex} stopOpacity="0.22" />
                    <stop offset="100%" stopColor={chartHex} stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {/* Horizontal Gridlines + Price Axis */}
                {yTicks.map((val, idx) => {
                  const y = yOf(val);
                  return (
                    <g key={idx}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={W - padR}
                        y2={y}
                        stroke="var(--border)"
                        strokeOpacity="0.7"
                        strokeWidth="0.8"
                      />
                      <text
                        x={W - padR + 6}
                        y={y + 3.5}
                        textAnchor="start"
                        fontSize="10"
                        fill="var(--muted)"
                        style={{ fontVariantNumeric: "tabular-nums" }}
                      >
                        {val >= 10000 ? val.toFixed(0) : val.toFixed(1)}
                      </text>
                    </g>
                  );
                })}

                {/* Intraday Previous Close Dashed Reference Line */}
                {range === "1d" && (
                  <g>
                    <line
                      x1={padL}
                      y1={yOf(activeIndex.prevClose)}
                      x2={W - padR}
                      y2={yOf(activeIndex.prevClose)}
                      stroke="var(--muted)"
                      strokeOpacity="0.55"
                      strokeDasharray="3.5 3.5"
                      strokeWidth="1"
                    />
                    <text
                      x={padL + 4}
                      y={yOf(activeIndex.prevClose) - 4}
                      fontSize="9.5"
                      fill="var(--muted)"
                    >
                      昨收 {formatPrice(activeIndex.prevClose)}
                    </text>
                  </g>
                )}

                {/* Area Gradient Fill */}
                <path d={areaPath} fill={`url(#${gradId})`} />

                {/* Main Trend Curve */}
                <path
                  d={linePath}
                  fill="none"
                  stroke={chartHex}
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Volume Histogram Bars */}
                {series.map((p, i) => {
                  const barW = Math.max(6, plotW / series.length - 8);
                  const bx = xOf(i) - barW / 2;
                  const bh = Math.max(4, (p.volume / 100) * volH);
                  const by = volTop + (volH - bh);
                  const prevVal = i > 0 ? series[i - 1].value : baseline;
                  const barUp = p.value >= prevVal;
                  const isFocused = i === activeIdx;
                  return (
                    <rect
                      key={`${p.label}-${i}`}
                      x={Math.max(padL, Math.min(W - padR - barW, bx))}
                      y={by}
                      width={barW}
                      height={bh}
                      rx="1.8"
                      fill={barUp ? bullHex : bearHex}
                      fillOpacity={isFocused ? 0.92 : 0.36}
                    />
                  );
                })}

                {/* Active Crosshair & Dot */}
                <line
                  x1={activeX}
                  y1={padT}
                  x2={activeX}
                  y2={volTop + volH}
                  stroke="var(--muted)"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <circle
                  cx={activeX}
                  cy={activeY}
                  r="5"
                  fill={chartHex}
                  stroke="var(--surface)"
                  strokeWidth="2.2"
                />

                {/* X-Axis Labels */}
                <text x={padL} y={H - 5} textAnchor="start" fontSize="10" fill="var(--muted)">
                  {series[0]?.label}
                </text>
                <text
                  x={padL + plotW / 2}
                  y={H - 5}
                  textAnchor="middle"
                  fontSize="10"
                  fill="var(--muted)"
                >
                  {series[Math.floor(series.length / 2)]?.label}
                </text>
                <text x={W - padR} y={H - 5} textAnchor="end" fontSize="10" fill="var(--muted)">
                  {series[series.length - 1]?.label}
                </text>
              </svg>
            </div>

            {/* Timeframe Segmented Switcher */}
            <div
              role="tablist"
              aria-label="走势周期"
              className="relative grid grid-cols-4 p-[3px] h-[36px] rounded-full max-w-[360px]"
              style={{ backgroundColor: "var(--subtle)" }}
            >
              <div
                aria-hidden="true"
                className="absolute top-[3px] left-[3px] bottom-[3px] rounded-full pointer-events-none shadow-sm"
                style={{
                  width: "calc((100% - 6px) / 4)",
                  backgroundColor: "var(--surface)",
                  transform: `translate3d(${rangeIdx * 100}%, 0, 0)`,
                  transition: "transform 420ms var(--ease-apple-spring)",
                }}
              />
              {MARKET_RANGES.map((item) => {
                const selected = item.key === range;
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setRange(item.key)}
                    className="relative z-10 h-[30px] rounded-full text-[12.5px] cursor-pointer transition-colors duration-200"
                    style={{
                      color: selected ? "var(--text)" : "var(--muted)",
                      fontWeight: selected ? 600 : 500,
                    }}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Session Key Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              {[
                { label: "今开", value: formatPrice(activeIndex.open) },
                { label: "昨收", value: formatPrice(activeIndex.prevClose) },
                { label: "最高", value: formatPrice(activeIndex.high) },
                { label: "最低", value: formatPrice(activeIndex.low) },
                { label: "成交额", value: activeIndex.turnover },
                { label: "振幅", value: activeIndex.amplitude },
                { label: "换手率", value: activeIndex.turnoverRate },
                { label: "市盈率 (TTM)", value: activeIndex.peTtm },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-[12px] px-3 py-2.5 border"
                  style={{
                    backgroundColor: "var(--bg)",
                    borderColor: "var(--border)",
                  }}
                >
                  <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                    {stat.label}
                  </div>
                  <div
                    className="mt-0.5 text-[13.5px] font-semibold tabular-nums truncate"
                    style={{ color: "var(--text)" }}
                  >
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Market Breadth & Sector Pulse Card */}
          <section
            aria-label="盘面宽度与热点"
            className="anim-rise rounded-[16px] border p-4 md:p-5 space-y-3"
            style={{
              animationDelay: "140ms",
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[14px] font-semibold" style={{ color: "var(--text)" }}>
                {activeIndex.breadth.title}
              </span>
              <span className="text-[12.5px] tabular-nums" style={{ color: "var(--muted)" }}>
                总成交 {activeIndex.breadth.totalTurnover}
              </span>
            </div>

            {/* Proportional Breadth Bar */}
            <div className="h-2.5 w-full rounded-full overflow-hidden flex gap-0.5">
              <div
                style={{
                  width: `${upWidth}%`,
                  backgroundColor: bullHex,
                  transition: "width 420ms var(--ease-apple)",
                }}
              />
              <div
                style={{
                  width: `${flatWidth}%`,
                  backgroundColor: "var(--border-strong)",
                  transition: "width 420ms var(--ease-apple)",
                }}
              />
              <div
                style={{
                  width: `${downWidth}%`,
                  backgroundColor: bearHex,
                  transition: "width 420ms var(--ease-apple)",
                }}
              />
            </div>

            <div className="flex items-center justify-between text-[12.5px] font-semibold tabular-nums">
              <span style={{ color: "var(--bull-fg)" }}>上涨 {activeIndex.breadth.up}</span>
              <span style={{ color: "var(--muted)" }}>平盘 {activeIndex.breadth.flat}</span>
              <span style={{ color: "var(--bear-fg)" }}>下跌 {activeIndex.breadth.down}</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[12px]" style={{ color: "var(--muted)" }}>
                热点动向：
              </span>
              {activeIndex.breadth.leadingSectors.map((sector) => {
                const neg = sector.includes("-");
                return (
                  <span
                    key={sector}
                    className="px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold tabular-nums"
                    style={{
                      backgroundColor: neg ? "var(--bear-bg)" : "var(--bull-bg)",
                      color: neg ? "var(--bear-fg)" : "var(--bull-fg)",
                    }}
                  >
                    {sector}
                  </span>
                );
              })}
            </div>
          </section>

          <MarketBoardEditorSheet
            open={editorOpen}
            selectedIds={boardIds}
            onChangeIds={handleChangeBoardIds}
            onClose={() => setEditorOpen(false)}
          />
        </>
      ) : activeTab === "watchlist" ? (
        <WatchlistTabView onJumpToBoard={handleJumpFromWatchlist} />
      ) : activeTab === "jk" ? (
        <JapanKoreaTabView />
      ) : (
        <SectorBoardTabView />
      )}

      <p
        className="anim-rise m-0 text-[11.5px] leading-[18px] text-center"
        style={{ animationDelay: "180ms", color: "var(--muted)" }}
      >
        指数走势、盘面宽度与自选行情均为演示参考数据，仅供参考，不构成投资建议。
      </p>
    </main>
  );
}
