"use client";

import { useId, useMemo, useRef, useState } from "react";
import {
  THERMOMETER_ZONES,
  getZoneForTemperature,
  type ThermometerRangeKey,
  type ValuationHistoryPoint,
} from "./thermometer-utils";

export type ChartRangeKey = ThermometerRangeKey;

export const CHART_RANGES: readonly { key: ChartRangeKey; label: string }[] = [
  { key: "1y", label: "近1年" },
  { key: "3y", label: "近3年" },
  { key: "5y", label: "近5年" },
  { key: "all", label: "全部" },
] as const;

interface ThermometerHistoryChartProps {
  points: ValuationHistoryPoint[];
  indexLabel: string;
  basisLabel: string;
  range: ChartRangeKey;
  onRangeChange: (next: ChartRangeKey) => void;
  loading: boolean;
  theme: "light" | "dark";
}

const W = 560;
const H = 250;
const PAD_L = 44;
const PAD_R = 54;
const PAD_T = 14;
const PAD_B = 26;
const PLOT_W = W - PAD_L - PAD_R;
const PLOT_H = H - PAD_T - PAD_B;

const TEMP_TICKS = [100, 80, 60, 40, 20, 0] as const;

function formatRefValue(val: number, isPe: boolean): string {
  if (isPe) return `${val.toFixed(1)}x`;
  return val >= 1000
    ? val.toLocaleString("zh-CN", { maximumFractionDigits: 0 })
    : val.toFixed(1);
}

export function ThermometerHistoryChart({
  points,
  indexLabel,
  basisLabel,
  range,
  onRangeChange,
  loading,
  theme,
}: ThermometerHistoryChartProps) {
  const uid = useId().replace(/:/g, "");
  const svgRef = useRef<SVGSVGElement>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const isDark = theme === "dark";

  const chartModel = useMemo(() => {
    if (points.length === 0) return null;

    const hasPe = points.some((pt) => typeof pt.pe === "number" && Number.isFinite(pt.pe) && pt.pe > 0);
    const hasClose = points.some((pt) => typeof pt.close === "number" && Number.isFinite(pt.close) && pt.close > 0);
    const refMode: "pe" | "close" | "none" = hasPe ? "pe" : hasClose ? "close" : "none";

    const getRef = (pt: ValuationHistoryPoint): number | undefined => {
      if (refMode === "pe") return pt.pe;
      if (refMode === "close") return pt.close;
      return undefined;
    };

    let minRef = Infinity;
    let maxRef = -Infinity;
    for (const pt of points) {
      const v = getRef(pt);
      if (v !== undefined && Number.isFinite(v) && v > 0) {
        if (v < minRef) minRef = v;
        if (v > maxRef) maxRef = v;
      }
    }

    const hasValidRef = refMode !== "none" && Number.isFinite(minRef) && Number.isFinite(maxRef);
    const span = hasValidRef ? maxRef - minRef : 1;
    const pad = span > 0 ? span * 0.08 : Math.max(minRef * 0.05, 1);
    const yMin = hasValidRef ? Math.max(0, minRef - pad) : 0;
    const yMax = hasValidRef ? maxRef + pad : 100;

    const xAt = (i: number) =>
      points.length === 1 ? PAD_L + PLOT_W / 2 : PAD_L + (i / (points.length - 1)) * PLOT_W;
    const yTemp = (t: number) => PAD_T + ((100 - t) / 100) * PLOT_H;
    const yRef = (v: number) => PAD_T + ((yMax - v) / Math.max(yMax - yMin, 0.0001)) * PLOT_H;

    const tempPath = points
      .map((pt, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)},${yTemp(pt.temperature).toFixed(1)}`)
      .join(" ");

    let refPath = "";
    if (hasValidRef) {
      let started = false;
      const parts: string[] = [];
      for (let i = 0; i < points.length; i++) {
        const v = getRef(points[i]);
        if (v !== undefined && Number.isFinite(v) && v > 0) {
          parts.push(`${started ? "L" : "M"}${xAt(i).toFixed(1)},${yRef(v).toFixed(1)}`);
          started = true;
        }
      }
      refPath = parts.join(" ");
    }

    const refTicks = hasValidRef
      ? [0, 0.2, 0.4, 0.6, 0.8, 1].map((ratio) => ({
          y: PAD_T + ratio * PLOT_H,
          value: yMax - ratio * (yMax - yMin),
        }))
      : [];

    return { xAt, yTemp, yRef, tempPath, refPath, refTicks, refMode, hasValidRef, getRef };
  }, [points]);

  const activeIndex =
    hoverIdx !== null && hoverIdx >= 0 && hoverIdx < points.length
      ? hoverIdx
      : Math.max(0, points.length - 1);
  const activePoint = points[activeIndex] ?? null;
  const activeZone = activePoint ? getZoneForTemperature(activePoint.temperature) : null;
  const activeZoneColor = activeZone
    ? isDark
      ? activeZone.colorDark
      : activeZone.colorLight
    : "var(--brand)";

  const handlePointer = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg || points.length === 0) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * W;
    const ratio = Math.max(0, Math.min(1, (svgX - PAD_L) / PLOT_W));
    const idx = Math.round(ratio * (points.length - 1));
    setHoverIdx(idx);
  };

  const activeRangeIdx = Math.max(
    0,
    CHART_RANGES.findIndex((r) => r.key === range),
  );

  const axisColor = isDark ? "rgba(148, 163, 184, 0.78)" : "rgba(82, 96, 113, 0.85)";
  const gridColor = isDark ? "rgba(148, 163, 184, 0.14)" : "rgba(15, 23, 42, 0.08)";
  const refLineColor = isDark ? "rgba(226, 232, 240, 0.72)" : "rgba(51, 65, 85, 0.62)";
  const crosshairColor = isDark ? "rgba(226, 232, 240, 0.35)" : "rgba(15, 23, 42, 0.25)";

  const activeRefVal = activePoint && chartModel ? chartModel.getRef(activePoint) : undefined;

  return (
    <div className="space-y-3">
      {/* Live Scrub / Latest Readout Header */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[12.5px] tabular-nums">
        <span className="font-medium text-[var(--muted)]">
          {activePoint ? activePoint.date : loading ? "加载历史估值曲线…" : "暂无历史估值曲线"}
        </span>
        {activePoint && (
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text)]">
              <span
                aria-hidden="true"
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: activeZoneColor }}
              />
              <span>估值温度</span>
              <span style={{ color: activeZoneColor }}>{activePoint.temperature}°C</span>
            </span>
            {activePoint.pe !== undefined && Number.isFinite(activePoint.pe) && activePoint.pe > 0 && (
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-2)]">
                <span
                  aria-hidden="true"
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: refLineColor }}
                />
                <span>PE</span>
                <span className="font-semibold text-[var(--text)]">
                  {activePoint.pe.toFixed(2)}倍
                </span>
              </span>
            )}
            {activePoint.dividendYield !== undefined && Number.isFinite(activePoint.dividendYield) && (
              <span className="inline-flex items-center gap-1 font-medium text-[var(--text-2)]">
                <span>股息率</span>
                <span className="font-semibold text-[var(--text)]">
                  {activePoint.dividendYield.toFixed(2)}%
                </span>
              </span>
            )}
            {activePoint.pe === undefined && activePoint.close !== undefined && (
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-2)]">
                <span
                  aria-hidden="true"
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: refLineColor }}
                />
                <span>点位</span>
                <span className="font-semibold text-[var(--text)]">
                  {activePoint.close.toLocaleString("zh-CN", { maximumFractionDigits: 2 })}
                </span>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Dual-Axis Interactive Chart Canvas */}
      <div className="relative rounded-[14px] border border-[var(--border)] bg-[var(--bg)]/60 p-2 sm:p-3">
        {loading && points.length === 0 ? (
          <div
            role="status"
            aria-busy="true"
            className="h-[210px] sm:h-[235px] w-full rounded-[10px] skeleton-shimmer"
          >
            <span className="sr-only">正在获取历史估值温度曲线…</span>
          </div>
        ) : !chartModel || points.length < 2 ? (
          <div className="h-[200px] grid place-items-center text-[13px] text-[var(--muted)]">
            当前指数暂无足够的历史估值序列
          </div>
        ) : (
          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${H}`}
            className="block w-full h-auto touch-pan-y select-none"
            role="img"
            aria-label={`${indexLabel}历史估值温度走势图（${basisLabel}）`}
            onPointerDown={(e) => handlePointer(e.clientX)}
            onPointerMove={(e) => {
              if (e.pointerType === "mouse" || e.buttons > 0) handlePointer(e.clientX);
            }}
            onPointerLeave={() => setHoverIdx(null)}
            onPointerCancel={() => setHoverIdx(null)}
          >
            <defs>
              <linearGradient
                id={`${uid}-temp-stroke`}
                gradientUnits="userSpaceOnUse"
                x1="0"
                y1={PAD_T + PLOT_H}
                x2="0"
                y2={PAD_T}
              >
                <stop offset="0%" stopColor="#3b82f6" />
                <stop offset="19%" stopColor="#60a5fa" />
                <stop offset="23%" stopColor="#eab308" />
                <stop offset="39%" stopColor="#f59e0b" />
                <stop offset="43%" stopColor="#f97316" />
                <stop offset="59%" stopColor="#fb923c" />
                <stop offset="63%" stopColor="#ec4899" />
                <stop offset="79%" stopColor="#f43f5e" />
                <stop offset="83%" stopColor="#ef4444" />
                <stop offset="100%" stopColor="#dc2626" />
              </linearGradient>
            </defs>

            {/* 5 horizontal temperature zone bands */}
            {[...THERMOMETER_ZONES].reverse().map((zone) => {
              const yTop = chartModel.yTemp(zone.max);
              const bandH = chartModel.yTemp(zone.min) - yTop;
              return (
                <g key={zone.id}>
                  <rect
                    x={PAD_L}
                    y={yTop}
                    width={PLOT_W}
                    height={bandH}
                    fill={zone.color}
                    fillOpacity={isDark ? 0.11 : 0.07}
                  />
                  <text
                    x={PAD_L + 7}
                    y={yTop + bandH / 2 + 3.5}
                    fill={isDark ? zone.colorDark : zone.colorLight}
                    fillOpacity={isDark ? 0.78 : 0.75}
                    fontSize="10.5"
                    fontWeight="600"
                  >
                    {zone.name}
                  </text>
                </g>
              );
            })}

            {/* Horizontal grid lines + Left temperature ticks + Right PE/level ticks */}
            {TEMP_TICKS.map((temp, i) => {
              const y = chartModel.yTemp(temp);
              const refTick = chartModel.refTicks[i];
              return (
                <g key={temp}>
                  <line
                    x1={PAD_L}
                    y1={y}
                    x2={PAD_L + PLOT_W}
                    y2={y}
                    stroke={gridColor}
                    strokeWidth="1"
                  />
                  <text
                    x={PAD_L - 6}
                    y={y + 3.5}
                    textAnchor="end"
                    fill={axisColor}
                    fontSize="10"
                    style={{ fontVariantNumeric: "tabular-nums" }}
                  >
                    {temp}°C
                  </text>
                  {refTick && (
                    <text
                      x={PAD_L + PLOT_W + 6}
                      y={y + 3.5}
                      textAnchor="start"
                      fill={axisColor}
                      fontSize="10"
                      style={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {formatRefValue(refTick.value, chartModel.refMode === "pe")}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Secondary PE / Index reference line */}
            {chartModel.refPath && (
              <path
                d={chartModel.refPath}
                fill="none"
                stroke={refLineColor}
                strokeWidth="1.35"
                strokeDasharray="4 3"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}

            {/* Primary unified valuation temperature curve */}
            <path
              d={chartModel.tempPath}
              fill="none"
              stroke={`url(#${uid}-temp-stroke)`}
              strokeWidth="2.1"
              strokeLinejoin="round"
              strokeLinecap="round"
            />

            {/* Interactive scrub crosshair & point markers */}
            {activePoint && (
              <g>
                <line
                  x1={chartModel.xAt(activeIndex)}
                  y1={PAD_T}
                  x2={chartModel.xAt(activeIndex)}
                  y2={PAD_T + PLOT_H}
                  stroke={crosshairColor}
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                {activeRefVal !== undefined && chartModel.hasValidRef && (
                  <circle
                    cx={chartModel.xAt(activeIndex)}
                    cy={chartModel.yRef(activeRefVal)}
                    r="3.2"
                    fill={isDark ? "#262628" : "#ffffff"}
                    stroke={refLineColor}
                    strokeWidth="1.8"
                  />
                )}
                <circle
                  cx={chartModel.xAt(activeIndex)}
                  cy={chartModel.yTemp(activePoint.temperature)}
                  r="4.5"
                  fill={isDark ? "#262628" : "#ffffff"}
                  stroke={activeZoneColor}
                  strokeWidth="2.4"
                />
              </g>
            )}

            {/* X-axis start / mid / end dates */}
            <text
              x={PAD_L}
              y={H - 6}
              textAnchor="start"
              fill={axisColor}
              fontSize="10.5"
              style={{ fontVariantNumeric: "tabular-nums" }}
            >
              {points[0]?.date}
            </text>
            {points.length > 4 && (
              <text
                x={PAD_L + PLOT_W / 2}
                y={H - 6}
                textAnchor="middle"
                fill={axisColor}
                fontSize="10.5"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {points[Math.floor(points.length / 2)]?.date}
              </text>
            )}
            <text
              x={PAD_L + PLOT_W}
              y={H - 6}
              textAnchor="end"
              fill={axisColor}
              fontSize="10.5"
              style={{ fontVariantNumeric: "tabular-nums" }}
            >
              {points[points.length - 1]?.date}
            </text>
          </svg>
        )}
      </div>

      {/* Soft-Glass Apple-Spring Range Selector */}
      <div
        role="tablist"
        aria-label="历史估值周期"
        className="relative grid grid-cols-4 h-[38px] p-[3px] rounded-full"
        style={{ backgroundColor: "var(--subtle)" }}
      >
        <div
          aria-hidden="true"
          className="absolute top-[3px] left-[3px] bottom-[3px] rounded-full pointer-events-none shadow-sm"
          style={{
            width: "calc((100% - 6px) / 4)",
            backgroundColor: "var(--surface)",
            transform: `translate3d(${activeRangeIdx * 100}%, 0, 0)`,
            transition: "transform 420ms var(--ease-apple-spring)",
          }}
        />
        {CHART_RANGES.map((item) => {
          const selected = item.key === range;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                setHoverIdx(null);
                onRangeChange(item.key);
              }}
              className="relative z-10 h-[32px] rounded-full text-[12.5px] leading-none flex items-center justify-center cursor-pointer transition-colors duration-200"
              style={{
                color: selected ? "var(--text)" : "var(--muted)",
                fontWeight: selected ? 650 : 500,
              }}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
