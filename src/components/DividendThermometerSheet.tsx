"use client";

import React, { useEffect, useMemo, useState } from "react";

interface DividendThermometerSheetProps {
  open: boolean;
  onClose: () => void;
}

type TimeRange = "1y" | "3y" | "5y" | "all";

interface DataPoint {
  date: string;
  temp: number; // 0 - 100
  index: number; // ~2400 - 4400
}

const TIME_RANGES: { key: TimeRange; label: string }[] = [
  { key: "1y", label: "近1年" },
  { key: "3y", label: "近3年" },
  { key: "5y", label: "近5年" },
  { key: "all", label: "全部" },
];

// Realistic multi-year synthetic dataset reflecting dividend low-volatility index cycles (2019–2026)
const FULL_SERIES: DataPoint[] = [
  { date: "2019-06", temp: 34, index: 2680 },
  { date: "2019-10", temp: 29, index: 2610 },
  { date: "2020-02", temp: 18, index: 2490 },
  { date: "2020-06", temp: 24, index: 2580 },
  { date: "2020-10", temp: 31, index: 2710 },
  { date: "2021-02", temp: 42, index: 2860 },
  { date: "2021-06", temp: 38, index: 2790 },
  { date: "2021-10", temp: 51, index: 2980 },
  { date: "2021-12", temp: 46, index: 2920 },
  { date: "2022-03", temp: 58, index: 3090 },
  { date: "2022-06", temp: 44, index: 2940 },
  { date: "2022-09", temp: 22, index: 2670 },
  { date: "2022-12", temp: 36, index: 2880 },
  { date: "2023-03", temp: 62, index: 3260 },
  { date: "2023-06", temp: 54, index: 3180 },
  { date: "2023-09", temp: 48, index: 3120 },
  { date: "2023-12", temp: 56, index: 3250 },
  { date: "2024-03", temp: 74, index: 3560 },
  { date: "2024-05", temp: 86, index: 3790 },
  { date: "2024-08", temp: 68, index: 3520 },
  { date: "2024-11", temp: 76, index: 3690 },
  { date: "2025-02", temp: 61, index: 3510 },
  { date: "2025-05", temp: 72, index: 3680 },
  { date: "2025-08", temp: 58, index: 3540 },
  { date: "2025-11", temp: 66, index: 3660 },
  { date: "2026-01", temp: 52, index: 3490 },
  { date: "2026-03", temp: 64, index: 3640 },
  { date: "2026-05", temp: 73, index: 3770 },
  { date: "2026-07", temp: 79, index: 3845 },
  { date: "2026-09", temp: 84, index: 3910 },
  { date: "2026-10", temp: 88, index: 3960 },
  { date: "2026-12", temp: 90, index: 3996.48 },
];

function getSignalInfo(temp: number) {
  if (temp < 20) {
    return {
      zone: "低温",
      advice: "红利赛道低温，估值性价比突出，宜强烈进攻",
      color: "#3B82F6",
    };
  }
  if (temp < 40) {
    return {
      zone: "偏冷",
      advice: "红利赛道偏冷，处于低估区间，宜适度进攻",
      color: "#F59E0B",
    };
  }
  if (temp < 60) {
    return {
      zone: "中性",
      advice: "红利赛道中性，均衡配置，宜保持中性",
      color: "#F97316",
    };
  }
  if (temp < 80) {
    return {
      zone: "偏热",
      advice: "红利赛道偏热，注意波动节奏，宜适度防御",
      color: "#EC4899",
    };
  }
  return {
    zone: "高温",
    advice: "红利赛道高温，保持观察，谨慎追高",
    color: "#DC2626",
  };
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number) {
  const start = polarToCartesian(cx, cy, r, startDeg);
  const end = polarToCartesian(cx, cy, r, endDeg);
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function ThermometerGauge({ temp }: { temp: number }) {
  const cx = 160;
  const cy = 154;
  const outerR = 114;
  const innerR = 76;
  // Angle spans from 180deg (left, 0°C) clockwise to 360deg (right, 100°C)
  const clamped = Math.max(0, Math.min(100, temp));
  const valueAngle = 180 + (clamped / 100) * 180;
  const marker = polarToCartesian(cx, cy, outerR, valueAngle);
  const needleStart = polarToCartesian(cx, cy, 42, valueAngle);
  const needleEnd = polarToCartesian(cx, cy, 66, valueAngle);
  const signal = getSignalInfo(clamped);

  const zones = [
    { start: 180, end: 216, color: "#3B82F6", label1: "宜强烈", label2: "进攻" },
    { start: 216, end: 252, color: "#EAB308", label1: "宜适度", label2: "进攻" },
    { start: 252, end: 288, color: "#F97316", label1: "宜保持", label2: "中性" },
    { start: 288, end: 324, color: "#EC4899", label1: "宜适度", label2: "防御" },
    { start: 324, end: 360, color: "#DC2626", label1: "宜强烈", label2: "防御" },
  ];

  return (
    <div className="w-full max-w-[330px] mx-auto select-none">
      <svg viewBox="0 0 320 176" className="w-full h-auto overflow-visible" aria-label={`当前红利温度 ${clamped}°C`}>
        {/* Outer fine scale track */}
        <path
          d={describeArc(cx, cy, outerR + 14, 180, 360)}
          fill="none"
          stroke="var(--border)"
          strokeWidth="1"
        />

        {/* Tick labels 0, 20, 40, 60, 80, 100 */}
        {[0, 20, 40, 60, 80, 100].map((val) => {
          const ang = 180 + (val / 100) * 180;
          const pt = polarToCartesian(cx, cy, outerR + 24, ang);
          return (
            <text
              key={val}
              x={pt.x}
              y={pt.y + 3}
              textAnchor="middle"
              fontSize="10"
              fill="var(--muted)"
              style={{ fontVariantNumeric: "tabular-nums" }}
            >
              {val}
            </text>
          );
        })}

        {/* Inner tinted 5 sectors */}
        {zones.map((z) => {
          const mid = (z.start + z.end) / 2;
          const labelPt = polarToCartesian(cx, cy, innerR, mid);
          return (
            <g key={z.start}>
              <path
                d={describeArc(cx, cy, innerR, z.start + 1.5, z.end - 1.5)}
                fill="none"
                stroke={z.color}
                strokeOpacity="0.14"
                strokeWidth="36"
              />
              <text
                x={labelPt.x}
                y={labelPt.y - 3}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="600"
                fill={z.color}
                opacity="0.92"
              >
                {z.label1}
              </text>
              <text
                x={labelPt.x}
                y={labelPt.y + 9}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="600"
                fill={z.color}
                opacity="0.92"
              >
                {z.label2}
              </text>
            </g>
          );
        })}

        {/* Main 5-color thick arc */}
        {zones.map((z) => (
          <path
            key={`arc-${z.start}`}
            d={describeArc(cx, cy, outerR, z.start + 0.8, z.end - 0.8)}
            fill="none"
            stroke={z.color}
            strokeWidth="14"
            strokeLinecap="round"
          />
        ))}

        {/* Needle indicator */}
        <line
          x1={needleStart.x}
          y1={needleStart.y}
          x2={needleEnd.x}
          y2={needleEnd.y}
          stroke={signal.color}
          strokeWidth="4.5"
          strokeLinecap="round"
          style={{ transition: "all 480ms var(--ease-apple-spring)" }}
        />

        {/* Glowing outer arc marker dot */}
        <circle
          cx={marker.x}
          cy={marker.y}
          r="9"
          fill="var(--surface)"
          stroke={signal.color}
          strokeWidth="3.5"
          style={{ transition: "all 480ms var(--ease-apple-spring)" }}
        />

        {/* Large numeric reading */}
        <text
          x={cx}
          y={cy - 2}
          textAnchor="middle"
          fontSize="36"
          fontWeight="800"
          fill={signal.color}
          style={{ fontVariantNumeric: "tabular-nums" }}
        >
          {Math.round(clamped)}
        </text>
      </svg>
    </div>
  );
}

export function DividendThermometerSheet({ open, onClose }: DividendThermometerSheetProps) {
  const [rendered, setRendered] = useState(false);
  const [visible, setVisible] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [range, setRange] = useState<TimeRange>("5y");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setScrolled(false);
      setHoverIdx(null);
      const frame = requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
      return () => cancelAnimationFrame(frame);
    }
    setVisible(false);
    const timer = window.setTimeout(() => setRendered(false), 400);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!rendered) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [rendered, onClose]);

  const series = useMemo(() => {
    if (range === "1y") return FULL_SERIES.slice(-8);
    if (range === "3y") return FULL_SERIES.slice(-17);
    if (range === "5y") return FULL_SERIES.slice(-24);
    return FULL_SERIES;
  }, [range]);

  useEffect(() => {
    setHoverIdx(null);
  }, [range]);

  if (!rendered) return null;

  const activePoint = hoverIdx !== null && series[hoverIdx] ? series[hoverIdx] : series[series.length - 1];
  const signal = getSignalInfo(activePoint.temp);

  // Dual-axis SVG chart geometry
  const W = 340;
  const H = 178;
  const padL = 34;
  const padR = 38;
  const padT = 10;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xOf = (i: number) =>
    series.length <= 1 ? padL : padL + (i / (series.length - 1)) * plotW;
  const yTemp = (t: number) => padT + ((100 - t) / 100) * plotH;
  const minIdx = 2400;
  const maxIdx = 4400;
  const yIndex = (v: number) => padT + ((maxIdx - v) / (maxIdx - minIdx)) * plotH;

  const tempPath = series
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xOf(i).toFixed(1)} ${yTemp(p.temp).toFixed(1)}`)
    .join(" ");
  const indexPath = series
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xOf(i).toFixed(1)} ${yIndex(p.index).toFixed(1)}`)
    .join(" ");

  const activeX = xOf(hoverIdx !== null ? hoverIdx : series.length - 1);

  const handleChartPointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const norm = Math.max(0, Math.min(1, (relX - padL) / plotW));
    const idx = Math.round(norm * (series.length - 1));
    setHoverIdx(idx);
  };

  const rangeIdx = TIME_RANGES.findIndex((r) => r.key === range);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="红利温度计"
      className="fixed inset-0 z-50 flex items-end justify-center"
    >
      <div
        onClick={onClose}
        aria-hidden="true"
        className="absolute inset-0 bg-black/35 backdrop-blur-[5px]"
        style={{
          opacity: visible ? 1 : 0,
          transition: "opacity 420ms var(--ease-apple-sheet)",
        }}
      />

      <div
        className="relative z-10 w-full md:max-w-[680px] h-[90dvh] rounded-t-[24px] overflow-hidden flex flex-col border-t md:border-x shadow-2xl"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          transform: visible ? "translate3d(0, 0, 0)" : "translate3d(0, 100%, 0)",
          transition: visible
            ? "transform 520ms var(--ease-apple-sheet)"
            : "transform 380ms var(--ease-apple-sheet)",
          willChange: "transform",
        }}
      >
        {/* Top grab handle + seamless scroll veil */}
        <div className="relative z-20 shrink-0 flex justify-center pt-2.5 pb-1.5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0"
            style={{
              backgroundColor: "var(--surface)",
              opacity: scrolled ? 0 : 1,
              transition: "opacity 420ms var(--ease-apple)",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-0 right-0 top-0 z-0 h-[68px]"
            style={{
              background: "var(--sheet-veil)",
              opacity: scrolled ? 1 : 0,
              transition: "opacity 440ms var(--ease-apple)",
            }}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭红利温度计"
            className="relative z-10 px-6 py-1.5 rounded-full cursor-pointer"
          >
            <span
              className="block w-10 h-1 rounded-full"
              style={{ backgroundColor: "var(--border-strong)" }}
            />
          </button>
        </div>

        <div
          onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 8)}
          className="flex-1 overflow-y-auto overscroll-contain px-4 md:px-6 pt-1 pb-[calc(36px+var(--safe-b))] space-y-5"
        >
          {/* Header */}
          <div className="text-center space-y-1.5">
            <h2
              className="m-0 text-[24px] font-bold tracking-[-0.02em]"
              style={{ color: "var(--text)" }}
            >
              红利温度计
            </h2>
            <p className="m-0 text-[13px]" style={{ color: "var(--muted)" }}>
              感受红利赛道行情变化，把握红利投资信号
            </p>
          </div>

          {/* Gauge Card */}
          <section
            className="rounded-[16px] border p-4 space-y-3"
            style={{
              backgroundColor: "var(--bg)",
              borderColor: "var(--border)",
            }}
          >
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-semibold" style={{ color: "var(--text)" }}>
                当前市场温度
              </span>
              <span className="tabular-nums" style={{ color: "var(--muted)" }}>
                {activePoint.date} 更新
              </span>
            </div>

            <ThermometerGauge temp={activePoint.temp} />

            {/* Signal Callout Banner */}
            <div
              className="rounded-[10px] px-3 py-2 text-center text-[13px] font-semibold"
              style={{
                backgroundColor: "var(--surface)",
                color: signal.color,
                border: "1px solid var(--border)",
              }}
            >
              {signal.advice}
            </div>

            {/* Live Scrub Readout Row */}
            <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-[12px] tabular-nums">
              <span style={{ color: "var(--muted)" }}>{activePoint.date}</span>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1 font-semibold" style={{ color: "var(--text)" }}>
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: signal.color }} />
                  红利温度：{activePoint.temp}°C
                </span>
                <span className="inline-flex items-center gap-1 font-semibold" style={{ color: "var(--text-2)" }}>
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: "var(--brand)" }} />
                  红利指数：{activePoint.index.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Interactive Dual-Axis Historical Chart */}
            <div className="w-full pt-1">
              <svg
                viewBox={`0 0 ${W} ${H}`}
                className="w-full h-auto touch-pan-y select-none cursor-crosshair"
                onPointerMove={handleChartPointer}
                onPointerDown={handleChartPointer}
                onPointerLeave={() => setHoverIdx(null)}
                aria-label="红利温度与红利指数历史走势图"
              >
                <defs>
                  <linearGradient id="tempLineGrad" x1="0" y1="1" x2="0" y2="0">
                    <stop offset="0%" stopColor="#3B82F6" />
                    <stop offset="40%" stopColor="#F59E0B" />
                    <stop offset="75%" stopColor="#EC4899" />
                    <stop offset="100%" stopColor="#DC2626" />
                  </linearGradient>
                </defs>

                {/* 5 horizontal temperature zone bands */}
                {[
                  { from: 80, to: 100, color: "#DC2626", label: "高温" },
                  { from: 60, to: 80, color: "#EC4899", label: "偏热" },
                  { from: 40, to: 60, color: "#F97316", label: "中性" },
                  { from: 20, to: 40, color: "#EAB308", label: "偏冷" },
                  { from: 0, to: 20, color: "#3B82F6", label: "低温" },
                ].map((band) => {
                  const yTop = yTemp(band.to);
                  const yBot = yTemp(band.from);
                  return (
                    <g key={band.label}>
                      <rect
                        x={padL}
                        y={yTop}
                        width={plotW}
                        height={yBot - yTop}
                        fill={band.color}
                        fillOpacity="0.09"
                      />
                      <text
                        x={padL + 4}
                        y={yTop + (yBot - yTop) / 2 + 3}
                        fontSize="8.5"
                        fontWeight="600"
                        fill={band.color}
                        opacity="0.78"
                      >
                        {band.label}
                      </text>
                    </g>
                  );
                })}

                {/* Left & right axis tick labels */}
                {[0, 20, 40, 60, 80, 100].map((t) => {
                  const y = yTemp(t);
                  const idxVal = Math.round(minIdx + (t / 100) * (maxIdx - minIdx));
                  return (
                    <g key={t}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={W - padR}
                        y2={y}
                        stroke="var(--border)"
                        strokeOpacity="0.55"
                        strokeWidth="0.7"
                      />
                      <text x={padL - 4} y={y + 3} textAnchor="end" fontSize="8.5" fill="var(--muted)">
                        {t}°C
                      </text>
                      <text x={W - padR + 4} y={y + 3} textAnchor="start" fontSize="8.5" fill="var(--muted)">
                        {idxVal}
                      </text>
                    </g>
                  );
                })}

                {/* Dividend Index reference line */}
                <path
                  d={indexPath}
                  fill="none"
                  stroke="var(--brand)"
                  strokeOpacity="0.65"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Dividend Temperature colored curve */}
                <path
                  d={tempPath}
                  fill="none"
                  stroke="url(#tempLineGrad)"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Active crosshair & dots */}
                <line
                  x1={activeX}
                  y1={padT}
                  x2={activeX}
                  y2={padT + plotH}
                  stroke="var(--muted)"
                  strokeDasharray="2.5 2.5"
                  strokeWidth="1"
                />
                <circle
                  cx={activeX}
                  cy={yTemp(activePoint.temp)}
                  r="4"
                  fill={signal.color}
                  stroke="var(--surface)"
                  strokeWidth="1.8"
                />
                <circle
                  cx={activeX}
                  cy={yIndex(activePoint.index)}
                  r="3.2"
                  fill="var(--brand)"
                  stroke="var(--surface)"
                  strokeWidth="1.5"
                />

                {/* X-axis start & end dates */}
                <text x={padL} y={H - 5} textAnchor="start" fontSize="8.5" fill="var(--muted)">
                  {series[0]?.date}
                </text>
                <text x={W - padR} y={H - 5} textAnchor="end" fontSize="8.5" fill="var(--muted)">
                  {series[series.length - 1]?.date}
                </text>
              </svg>
            </div>

            {/* Timeframe Segmented Switcher */}
            <div
              role="tablist"
              aria-label="时间区间"
              className="relative grid grid-cols-4 p-[3px] h-[34px] rounded-full"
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
              {TIME_RANGES.map((item) => {
                const selected = item.key === range;
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setRange(item.key)}
                    className="relative z-10 h-[28px] rounded-full text-[12px] cursor-pointer transition-colors duration-200"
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
          </section>

          <p className="m-0 text-[11.5px] leading-[18px] text-center" style={{ color: "var(--muted)" }}>
            红利温度参考红利低波指数估值与历史分位口径（当前为演示数据），仅供参考，不构成投资建议。
          </p>
        </div>
      </div>
    </div>
  );
}
