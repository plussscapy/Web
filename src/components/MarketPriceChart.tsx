"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineStyle,
  LineType,
  createChart,
  type AutoscaleInfoProvider,
  type IChartApi,
  type ISeriesApi,
  type LogicalRange,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import type { MarketRange, TrendPoint } from "@/lib/market-data";
import { trendWindow } from "@/lib/market-trend-labels";

type ChartPoint = { time: Time; point: TrendPoint };
type PriceSeries = ISeriesApi<"Candlestick"> | ISeriesApi<"Area">;

function chartTime(point: TrendPoint): Time | null {
  if (!point.time) return null;
  // Keep the provider's wall-clock labels on the axis.
  const iso = point.time.length === 10 ? point.time : point.time.replace(" ", "T") + ":00Z";
  const seconds = Date.parse(iso) / 1000;
  return Number.isFinite(seconds) ? (seconds as UTCTimestamp) : null;
}

function samePoint(a: ChartPoint, b: ChartPoint): boolean {
  return a.time === b.time && a.point.value === b.point.value &&
    a.point.open === b.point.open && a.point.high === b.point.high &&
    a.point.low === b.point.low && a.point.volume === b.point.volume;
}

function providerLabel(provider: TrendPoint["provider"]): string {
  if (provider === "ths") return "同花顺";
  if (provider === "tencent") return "腾讯财经";
  if (provider === "yahoo") return "Yahoo Finance";
  if (provider === "eastmoney") return "东方财富";
  return provider === "mixed" ? "多来源合成" : "来源未标注";
}

const priceFormat = new Intl.NumberFormat("zh-CN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const volumeFormat = new Intl.NumberFormat("zh-CN", {
  maximumFractionDigits: 2,
});

type TrendLabels = NonNullable<ReturnType<typeof trendWindow>> & {
  height: number;
  ticks: { y: number; price: number }[];
};

function TrendExtreme({ value, base, high, format }: { value: number; base: number; high: boolean; format: Intl.NumberFormat }) {
  const pct = base > 0 ? (value - base) / base * 100 : null;
  return (
    <span className={`absolute left-1 rounded px-1 ${high ? "top-1" : "bottom-1"}`}
      style={{ background: "var(--label-bg)" }}>
      <span className="sr-only">{high ? "可见最高价" : "可见最低价"}</span>
      {format.format(value)}
      {pct !== null && (
        <span className="ml-1" style={{ color: pct > 0 ? "var(--bull-fg)" : pct < 0 ? "var(--bear-fg)" : "var(--muted)" }}>
          {pct > 0 ? "+" : ""}{pct.toFixed(2)}%
        </span>
      )}
    </span>
  );
}

interface ChartGestureState {
  pointers: Map<number, { lx: number; ly: number }>;
  primaryId: number | null;
  mode: "idle" | "pan" | "scrub" | "pinch";
  startLx: number;
  startLy: number;
  moved: boolean;
  startRange: LogicalRange | null;
  pinchStartDist: number;
  pinchAnchorLogical: number;
  pinchStartRange: LogicalRange | null;
  holdTimer?: number;
  inspectFrame?: number;
}

export function MarketPriceChart({
  name,
  range,
  points,
  prevClose,
  upColor,
  downColor,
  theme,
  timeZoneLabel,
  sessionKey = "all",
  closeSummary,
  quoteSource,
  emptyMessage,
  emptyActionLabel,
  onEmptyAction,
  isFullscreen = false,
  simulatedLandscape = false,
  onToggleFullscreen,
  fullscreenButtonRef,
  valueLabel,
  precision = 2,
}: {
  name: string;
  range: MarketRange | "day" | "week" | "3m";
  points: TrendPoint[];
  prevClose: number;
  upColor: string;
  downColor: string;
  theme: string;
  timeZoneLabel: string;
  sessionKey?: string;
  closeSummary?: ReactNode;
  quoteSource?: string;
  emptyMessage?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  isFullscreen?: boolean;
  simulatedLandscape?: boolean;
  onToggleFullscreen?: () => void;
  fullscreenButtonRef?: RefObject<HTMLButtonElement | null>;
  valueLabel?: "单位净值";
  precision?: 2 | 3 | 4;
}) {
  const host = useRef<HTMLDivElement>(null);
  const model = useRef<{
    chart: IChartApi;
    price: PriceSeries;
    volume?: ISeriesApi<"Histogram">;
    rows: ChartPoint[];
    lastSessionKey: string;
  } | null>(null);
  const gestureRef = useRef<ChartGestureState>({
    pointers: new Map(),
    primaryId: null,
    mode: "idle",
    startLx: 0,
    startLy: 0,
    moved: false,
    startRange: null,
    pinchStartDist: 0,
    pinchAnchorLogical: 0,
    pinchStartRange: null,
  });

  const [selectedTime, setSelectedTime] = useState<Time | null>(null);
  const [labels, setLabels] = useState<TrendLabels | null>(null);
  const intraday = range === "1d" || range === "5d";
  const candleMode = !intraday && valueLabel !== "单位净值";
  const format = useMemo(() => precision === 2 ? priceFormat : new Intl.NumberFormat("zh-CN", {
    minimumFractionDigits: precision, maximumFractionDigits: precision,
  }), [precision]);
  const compactTime = closeSummary != null;
  const rows = useMemo(() => points.flatMap((point) => {
    const time = chartTime(point);
    return time === null ? [] : [{ time, point }];
  }), [points]);
  const hasData = rows.length > 0;
  const singlePoint = !candleMode && rows.length === 1;
  const hasVolume = points.some((point) => point.volume != null);
  const dark = theme === "dark";
  const referenceColor = dark ? "#64748b" : "#94a3b8";
  const validClose = Number.isFinite(prevClose) && prevClose > 0 ? prevClose : 0;
  const reference = range === "5d" ? rows.at(-1)?.point.value : validClose;
  const changeBase = range === "5d" ? rows[0]?.point.value : validClose;

  useEffect(() => {
    const container = host.current;
    if (!container || !hasData) return;

    const css = getComputedStyle(container);
    const surface = css.getPropertyValue("--surface").trim();
    const muted = css.getPropertyValue("--muted").trim();
    const border = css.getPropertyValue("--border").trim();
    const trendBlue = dark ? "#4b8bff" : "#2563eb";
    const autoSize = typeof ResizeObserver !== "undefined";
    const chart = createChart(container, {
      autoSize,
      width: container.clientWidth,
      height: container.clientHeight,
      layout: {
        background: { type: ColorType.Solid, color: surface },
        textColor: muted,
        fontFamily: 'system-ui, "PingFang SC", sans-serif',
        attributionLogo: false,
        panes: { separatorColor: border, separatorHoverColor: border },
      },
      grid: {
        vertLines: { color: border, style: LineStyle.Dotted, visible: candleMode },
        horzLines: { color: border, visible: candleMode },
      },
      crosshair: {
        mode: candleMode ? CrosshairMode.Normal : CrosshairMode.Magnet,
        vertLine: { labelVisible: !compactTime, color: muted, width: 1, style: LineStyle.LargeDashed },
        horzLine: { color: muted, width: 1, style: LineStyle.LargeDashed },
      },
      rightPriceScale: intraday
        ? { visible: false, scaleMargins: { top: 0.13, bottom: 0.13 } }
        : { borderColor: border, minimumWidth: 66 },
      timeScale: {
        visible: !intraday,
        fixLeftEdge: intraday && !singlePoint,
        fixRightEdge: intraday && !singlePoint,
        lockVisibleTimeRangeOnResize: intraday,
        secondsVisible: false,
        borderColor: border,
        rightOffset: singlePoint ? 0.5 : intraday || valueLabel ? 0 : 3,
        minBarSpacing: 0.5,
        shiftVisibleRangeOnNewBar: true,
        tickMarkFormatter: (time: Time) => {
          if (typeof time === "number") {
            const date = new Date(time * 1000).toISOString();
            if (range === "1M") return date.slice(0, 7);
            return date.slice(5, 10);
          }
          return null;
        },
      },
      localization: {
        priceFormatter: format.format,
        timeFormatter: (time: Time) => model.current?.rows.find((row) => row.time === time)?.point.time
          ?? model.current?.rows.find((row) => row.time === time)?.point.label ?? "",
      },
      handleScroll: { mouseWheel: false, vertTouchDrag: false },
      handleScale: { mouseWheel: false, pinch: true },
    });
    const price = candleMode
      ? chart.addSeries(CandlestickSeries, {
          upColor,
          downColor,
          borderUpColor: upColor,
          borderDownColor: downColor,
          wickUpColor: upColor,
          wickDownColor: downColor,
          priceLineStyle: LineStyle.Dotted,
        })
      : chart.addSeries(AreaSeries, {
          lineColor: trendBlue,
          lineWidth: 1,
          lineType: LineType.Simple,
          // One observation is a point, never a flat interval.
          lineVisible: !singlePoint,
          pointMarkersVisible: singlePoint,
          pointMarkersRadius: 3,
          topColor: singlePoint ? `${trendBlue}00` : dark ? "rgba(75,139,255,0.22)" : "rgba(37,99,235,0.16)",
          bottomColor: `${trendBlue}00`,
          crosshairMarkerRadius: 3,
          lastValueVisible: false,
          // One guide per chart: last price on 5d, verified previous close on 1d.
          priceLineVisible: range === "5d",
          priceLineColor: referenceColor,
          priceLineStyle: LineStyle.LargeDashed,
        });
    const volume = hasVolume
      ? chart.addSeries(HistogramSeries, {
          priceFormat: { type: "volume" },
          priceLineVisible: false,
          lastValueVisible: false,
        }, 1)
      : undefined;
    if (volume) {
      chart.panes()[0].setStretchFactor(intraday ? 78 : 4);
      chart.panes()[1].setStretchFactor(intraday ? 22 : 1);
      volume.priceScale().applyOptions({ entireTextOnly: true, scaleMargins: { top: 0.1, bottom: 0 } });
    }

    model.current = { chart, price, volume, rows: [], lastSessionKey: sessionKey };
    chart.subscribeCrosshairMove(({ time }) => setSelectedTime(time ?? null));
    const resize = () => chart.resize(container.clientWidth, container.clientHeight);
    if (!autoSize) window.addEventListener("resize", resize);
    return () => {
      if (!autoSize) window.removeEventListener("resize", resize);
      model.current = null;
      chart.remove();
    };
  }, [candleMode, compactTime, dark, downColor, format, hasData, hasVolume, intraday, range, referenceColor, singlePoint, upColor, valueLabel]);

  useEffect(() => {
    const state = model.current;
    if (!state) return;
    const chartScale = state.chart.timeScale();
    const sessionChanged = state.lastSessionKey !== sessionKey;
    state.lastSessionKey = sessionKey;

    const previousRange = chartScale.getVisibleRange();
    const wasAtLatest = chartScale.scrollPosition() >= -1;
    const firstRender = state.rows.length === 0;
    const keepFullTrend = intraday && rows.length > state.rows.length &&
      previousRange?.from === state.rows[0]?.time && previousRange?.to === state.rows.at(-1)?.time;
    const incremental = !firstRender && !sessionChanged && rows.length >= state.rows.length &&
      state.rows.slice(0, -1).every((row, index) => samePoint(row, rows[index])) &&
      state.rows[state.rows.length - 1]?.time === rows[state.rows.length - 1]?.time;
    const start = incremental ? state.rows.length - 1 : 0;
    state.rows = rows;

    if (sessionChanged) {
      state.chart.clearCrosshairPosition();
      setSelectedTime(null);
    }

    if (state.price.seriesType() === "Candlestick") {
      const series = state.price as ISeriesApi<"Candlestick">;
      const data = rows.slice(start).map(({ time, point }) => ({
        time, open: point.open!, high: point.high!, low: point.low!, close: point.value,
      }));
      if (incremental) data.forEach((bar) => series.update(bar));
      else series.setData(data);
    } else {
      const series = state.price as ISeriesApi<"Area">;
      const data = rows.slice(start).map(({ time, point }) => ({ time, value: point.value }));
      if (incremental) data.forEach((bar) => series.update(bar));
      else series.setData(data);
    }

    if (state.volume) {
      const opacity = candleMode ? "66" : dark ? "ad" : "8c";
      const data = rows.slice(start).map(({ time, point }, index) => {
        if (point.volume == null) return { time };
        const reference = candleMode ? point.open! : rows[start + index - 1]?.point.value ?? prevClose;
        const color = point.value >= reference ? upColor : downColor;
        return { time, value: point.volume, color: `${color}${opacity}` };
      });
      if (incremental) data.forEach((bar) => state.volume!.update(bar));
      else state.volume.setData(data);
    }

    if (firstRender || sessionChanged || keepFullTrend || (!incremental && wasAtLatest)) {
      const visibleBars = Math.max(35, Math.floor((host.current?.clientWidth ?? 400) / 8));
      if (intraday || rows.length <= visibleBars) chartScale.fitContent();
      else chartScale.setVisibleLogicalRange({ from: rows.length - visibleBars, to: rows.length + 2 });
    } else if (!incremental && previousRange) {
      chartScale.setVisibleRange(previousRange);
    }
  }, [candleMode, compactTime, dark, downColor, hasData, hasVolume, intraday, prevClose, range, rows, sessionKey, upColor]);

  useEffect(() => {
    const state = model.current;
    if (!state || range !== "1d" || !validClose) return;
    const closeLine = state.price.createPriceLine({
      price: prevClose,
      color: referenceColor,
      lineWidth: 1,
      lineStyle: LineStyle.LargeDashed,
      axisLabelVisible: false,
      title: "昨收",
    });
    state.price.applyOptions({
      autoscaleInfoProvider: (base: Parameters<AutoscaleInfoProvider>[0]) => {
        const scale = base();
        if (!scale?.priceRange) return scale;
        const { minValue, maxValue } = scale.priceRange;
        const spread = Math.max(Math.abs(minValue - prevClose), Math.abs(maxValue - prevClose), prevClose * 0.0005);
        return { ...scale, priceRange: { minValue: prevClose - spread, maxValue: prevClose + spread } };
      },
    });
    return () => {
      if (model.current === state) {
        state.price.removePriceLine(closeLine);
        state.price.applyOptions({ autoscaleInfoProvider: null });
      }
    };
  }, [downColor, hasData, hasVolume, prevClose, range, referenceColor, singlePoint, validClose, upColor]);

  useEffect(() => {
    const state = model.current;
    if (!state || !intraday) return;
    const scale = state.chart.timeScale();
    let frame = 0;
    // Read coordinates after the chart has applied a zoom, new data or pane resize.
    const refresh = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const visible = scale.getVisibleLogicalRange();
        const windowData = visible && trendWindow(state.rows, visible.from, visible.to);
        const height = state.chart.paneSize(0).height;
        const fractions = height < 175 ? [0.1, 0.5, 0.9] : [0.08, 0.29, 0.5, 0.71, 0.92];
        const ticks = fractions.flatMap(fraction => {
          if (fraction === 0.5 && validClose && range === "1d") {
            const closeY = state.price.priceToCoordinate(validClose);
            if (closeY != null) return [{ y: Number(closeY), price: validClose }];
          }
          const y = Math.round((height - 1) * fraction);
          const price = state.price.coordinateToPrice(y);
          return price == null || !Number.isFinite(price) ? [] : [{ y, price: Number(price) }];
        });
        setLabels(windowData && { ...windowData, height, ticks });
      });
    };
    const pane = state.chart.panes()[0].getHTMLElement();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(refresh) : null;
    if (pane) observer?.observe(pane);
    scale.subscribeVisibleLogicalRangeChange(refresh);
    refresh();
    return () => {
      observer?.disconnect();
      scale.unsubscribeVisibleLogicalRangeChange(refresh);
      cancelAnimationFrame(frame);
    };
  }, [dark, downColor, hasData, hasVolume, intraday, range, rows, upColor, validClose, compactTime, singlePoint]);

  // Keep Lightweight Charts synced with container geometry on fullscreen / rotation changes
  useEffect(() => {
    const syncSize = () => {
      const container = host.current;
      const state = model.current;
      if (!container || !state) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        state.chart.resize(w, h);
      }
    };

    const raf1 = requestAnimationFrame(() => {
      syncSize();
      requestAnimationFrame(syncSize);
    });
    const timer = window.setTimeout(syncSize, 160);
    window.addEventListener("resize", syncSize);
    window.addEventListener("orientationchange", syncSize);
    window.visualViewport?.addEventListener("resize", syncSize);
    return () => {
      cancelAnimationFrame(raf1);
      window.clearTimeout(timer);
      window.removeEventListener("resize", syncSize);
      window.removeEventListener("orientationchange", syncSize);
      window.visualViewport?.removeEventListener("resize", syncSize);
    };
  }, [isFullscreen, simulatedLandscape, hasData]);

  // Clear pending hold timers on unmount
  useEffect(() => {
    const gesture = gestureRef.current;
    return () => {
      if (gesture.holdTimer) window.clearTimeout(gesture.holdTimer);
      if (gesture.inspectFrame) cancelAnimationFrame(gesture.inspectFrame);
      gesture.pointers.clear();
      gesture.mode = "idle";
      gesture.primaryId = null;
    };
  }, [sessionKey, range, simulatedLandscape, hasData]);

  const zoomBy = useCallback((factor: number) => {
    const state = model.current;
    if (!state) return;
    const scale = state.chart.timeScale();
    const visible = scale.getVisibleLogicalRange();
    if (!visible) return;
    const minBars = Math.min(10, Math.max(4, state.rows.length));
    const maxBars = Math.max(state.rows.length + 12, 40);
    const width = Math.min(maxBars, Math.max(minBars, (visible.to - visible.from) * factor));
    scale.setVisibleLogicalRange({ from: visible.to - width, to: visible.to });
  }, []);

  const resetView = useCallback(() => {
    const state = model.current;
    if (!state) return;
    const scale = state.chart.timeScale();
    if (intraday) {
      scale.fitContent();
    } else {
      scale.scrollToRealTime();
    }
    state.chart.clearCrosshairPosition();
    setSelectedTime(null);
  }, [intraday]);

  // Helper: map viewport pointer coordinates into unrotated logical chart coordinates
  // when the fullscreen stage is CSS-rotated 90deg clockwise.
  const toChartLogical = (clientX: number, clientY: number, el: HTMLDivElement) => {
    const rect = el.getBoundingClientRect();
    if (!simulatedLandscape) return { lx: clientX - rect.left, ly: clientY - rect.top };
    return {
      lx: clientY - rect.top,
      ly: rect.right - clientX,
    };
  };

  const inspectAtLogicalX = useCallback((lx: number) => {
    const state = model.current;
    if (!state || state.rows.length === 0) return;
    const scale = state.chart.timeScale();
    const logical = scale.coordinateToLogical(lx);
    if (logical === null || !Number.isFinite(logical)) return;
    const index = Math.min(state.rows.length - 1, Math.max(0, Math.round(logical)));
    const row = state.rows[index];
    if (!row) return;
    state.chart.setCrosshairPosition(row.point.value, row.time, state.price);
    setSelectedTime(row.time);
  }, []);

  const handleChartPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = model.current;
    if (!state) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);

    const g = gestureRef.current;
    const pos = toChartLogical(e.clientX, e.clientY, e.currentTarget);
    if (g.inspectFrame) cancelAnimationFrame(g.inspectFrame);
    g.pointers.set(e.pointerId, pos);

    if (g.holdTimer) {
      window.clearTimeout(g.holdTimer);
      g.holdTimer = undefined;
    }

    if (g.pointers.size === 2) {
      const [p1, p2] = Array.from(g.pointers.values());
      const dist = Math.max(24, Math.hypot(p1.lx - p2.lx, p1.ly - p2.ly));
      const midLx = (p1.lx + p2.lx) / 2;
      const scale = state.chart.timeScale();
      const visible = scale.getVisibleLogicalRange();
      const anchor = scale.coordinateToLogical(midLx);
      g.mode = "pinch";
      g.moved = true;
      g.startLx = midLx;
      g.pinchStartDist = dist;
      g.pinchStartRange = visible;
      g.pinchAnchorLogical =
        anchor !== null && Number.isFinite(anchor)
          ? anchor
          : visible
            ? (visible.from + visible.to) / 2
            : state.rows.length / 2;
      return;
    }

    if (g.pointers.size === 1) {
      const scale = state.chart.timeScale();
      const visible = scale.getVisibleLogicalRange();
      g.primaryId = e.pointerId;
      g.startLx = pos.lx;
      g.startLy = pos.ly;
      g.moved = false;
      g.startRange = visible;

      // In intraday mode when showing all bars (not zoomed in), dragging directly scrubs crosshair.
      // When zoomed in or in K-line mode, immediate drag pans, while holding 180ms activates crosshair scrub.
      const isFullyVisible =
        visible != null && visible.to - visible.from >= Math.max(1, state.rows.length - 1);
      g.mode = intraday && isFullyVisible ? "scrub" : "idle";

      if (g.mode === "scrub") {
        inspectAtLogicalX(pos.lx);
      } else {
        g.holdTimer = window.setTimeout(() => {
          if (g.primaryId === e.pointerId && !g.moved && g.pointers.size === 1) {
            g.mode = "scrub";
            inspectAtLogicalX(g.startLx);
          }
        }, 180);
      }
    }
  };

  const handleChartPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = model.current;
    const g = gestureRef.current;
    if (!state || !g.pointers.has(e.pointerId)) return;
    e.preventDefault();

    const pos = toChartLogical(e.clientX, e.clientY, e.currentTarget);
    g.pointers.set(e.pointerId, pos);

    if (g.mode === "pinch" && g.pointers.size >= 2 && g.pinchStartRange) {
      const [p1, p2] = Array.from(g.pointers.values());
      const dist = Math.max(24, Math.hypot(p1.lx - p2.lx, p1.ly - p2.ly));
      const ratio = g.pinchStartDist / dist;
      const startWidth = g.pinchStartRange.to - g.pinchStartRange.from;
      const minBars = Math.min(10, Math.max(4, state.rows.length));
      const maxBars = Math.max(state.rows.length + 12, 40);
      const nextWidth = Math.min(maxBars, Math.max(minBars, startWidth * ratio));
      const anchorRatio =
        startWidth > 0 ? (g.pinchAnchorLogical - g.pinchStartRange.from) / startWidth : 0.5;
      const nextFrom = g.pinchAnchorLogical - nextWidth * anchorRatio;
      const nextTo = nextFrom + nextWidth;
      state.chart.timeScale().setVisibleLogicalRange({ from: nextFrom, to: nextTo });
      return;
    }

    if (g.primaryId !== e.pointerId) return;
    const deltaX = pos.lx - g.startLx;
    const deltaY = pos.ly - g.startLy;
    if (!g.moved && Math.hypot(deltaX, deltaY) >= 6) {
      g.moved = true;
      if (g.holdTimer) {
        window.clearTimeout(g.holdTimer);
        g.holdTimer = undefined;
      }
      if (g.mode === "idle") {
        g.mode = "pan";
      }
    }

    if (g.mode === "scrub") {
      inspectAtLogicalX(pos.lx);
      return;
    }

    if (g.mode === "pan" && g.startRange) {
      const scale = state.chart.timeScale();
      const plotWidth = Math.max(1, scale.width());
      const visibleWidth = g.startRange.to - g.startRange.from;
      const deltaBars = (deltaX / plotWidth) * visibleWidth;
      const minFrom = -visibleWidth * 0.35;
      const maxTo = state.rows.length + Math.max(4, visibleWidth * 0.35);
      let nextFrom = g.startRange.from - deltaBars;
      let nextTo = g.startRange.to - deltaBars;
      if (nextFrom < minFrom) {
        nextFrom = minFrom;
        nextTo = minFrom + visibleWidth;
      }
      if (nextTo > maxTo) {
        nextTo = maxTo;
        nextFrom = maxTo - visibleWidth;
      }
      scale.setVisibleLogicalRange({ from: nextFrom, to: nextTo });
    }
  };

  const handleChartPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    const pos = g.pointers.get(e.pointerId);
    if (!pos) return;
    g.pointers.delete(e.pointerId);

    if (g.holdTimer) {
      window.clearTimeout(g.holdTimer);
      g.holdTimer = undefined;
    }

    if (g.mode === "pinch") {
      // Consume both releases, in either order. The scale settles on the next draw.
      if (g.pointers.size) return;
      const anchorX = g.startLx;
      g.inspectFrame = requestAnimationFrame(() => {
        g.inspectFrame = undefined;
        inspectAtLogicalX(anchorX);
      });
    } else if (e.type === "pointerup" && !g.moved && g.primaryId === e.pointerId) {
      inspectAtLogicalX(pos.lx);
    }
    g.primaryId = null;
    g.mode = "idle";
    g.startRange = null;
    g.pinchStartRange = null;
  };

  const activePoint = (rows.find((row) => row.time === selectedTime) ?? rows[rows.length - 1])?.point;

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    const state = model.current;
    if (!state) return;
    const scale = state.chart.timeScale();
    if (event.key === "Home") {
      event.preventDefault();
      resetView();
      return;
    }
    if (event.key === "+" || event.key === "=" || event.key === "-") {
      event.preventDefault();
      zoomBy(event.key === "-" ? 1.25 : 0.8);
      return;
    }
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const current = state.rows.findIndex((row) => row.time === selectedTime);
    const index = Math.min(state.rows.length - 1, Math.max(0, (current < 0 ? state.rows.length - 1 : current)
      + (event.key === "ArrowLeft" ? -1 : 1)));
    const focus = state.rows[index];
    if (!focus) return;
    const visible = scale.getVisibleLogicalRange();
    if (visible && index < visible.from) scale.scrollToPosition(scale.scrollPosition() + index - visible.from - 1, false);
    if (visible && index > visible.to) scale.scrollToPosition(scale.scrollPosition() + index - visible.to + 1, false);
    state.chart.setCrosshairPosition(focus.point.value, focus.time, state.price);
    setSelectedTime(focus.time);
  }

  if (!activePoint) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-3 rounded-xl border px-4 text-center ${
          isFullscreen ? "flex-1 min-h-[180px]" : "min-h-[265px]"
        }`}
        style={{
          borderColor: "var(--border)",
          backgroundColor: "var(--bg)",
        }}
      >
        <p className="m-0 max-w-[360px] text-[13px] leading-relaxed" style={{ color: "var(--muted)" }}>
          {emptyMessage ?? "该周期暂无行情数据"}
        </p>
        {compactTime && (
          <div className="flex flex-wrap justify-center gap-2 text-xs text-[var(--muted)]">
            {quoteSource} {closeSummary}
          </div>
        )}
        {emptyActionLabel && onEmptyAction && (
          <button
            type="button"
            onClick={onEmptyAction}
            className="h-9 px-4 rounded-full text-[12.5px] font-semibold cursor-pointer border transition-transform active:scale-95"
            style={{
              backgroundColor: "var(--brand-soft)",
              borderColor: "var(--brand-ring)",
              color: "var(--brand)",
            }}
          >
            {emptyActionLabel}
          </button>
        )}
      </div>
    );
  }

  const breaks = candleMode
    ? [["开", activePoint.open], ["高", activePoint.high], ["低", activePoint.low], ["收", activePoint.value]] as const
    : [[valueLabel ?? "价格", activePoint.value]] as const;
  const sourceName = valueLabel === "单位净值" ? quoteSource ?? "天天基金单位净值" : providerLabel(activePoint.provider);
  const volumeConflict = intraday && points.some(p => p.volumeCheck === "conflict" &&
    p.time?.slice(0, 10) === activePoint.time?.slice(0, 10));

  return (
    <div className={isFullscreen ? "flex-1 min-h-min min-w-0 flex flex-col" : "min-w-0"}>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs tabular-nums text-[var(--muted)]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {!compactTime && <span>{activePoint.time ?? activePoint.label}</span>}
          {compactTime && intraday && activePoint.time && <span>{activePoint.time.slice(11,16)}</span>}
          {breaks.map(([label, value]) => (
            <span key={label}>
              {label}{" "}
              <b className="font-semibold text-[var(--text)]">
                {value == null ? "—" : format.format(value)}
              </b>
            </span>
          ))}
          {volumeConflict && <span>分时量与其他数据不符，暂不显示</span>}
          {hasVolume && !volumeConflict && (
            <span>
              {activePoint.provider === "ths" ? "成交量（股）" : timeZoneLabel === "北京时间" ? "成交量（手）" : "成交量（源单位）"}{" "}
              <b className="font-semibold text-[var(--text)]">
                {activePoint.volume == null ? "—" : volumeFormat.format(activePoint.volume)}
              </b>
            </span>
          )}
        </div>
        {simulatedLandscape && (
          <span className="text-[11px]" style={{ color: "var(--muted)" }}>
            点按/长按查价 · 滑动平移 · 双指缩放
          </span>
        )}
      </div>

      <div
        className={`relative w-full min-w-0 ${
          isFullscreen ? "flex-1 min-h-[160px]" : "market-plot h-[288px] sm:h-[375px] lg:h-[460px] xl:h-[510px]"
        }`}
      >
        <div
          ref={host}
          role="region"
          aria-label={`${name}${candleMode ? " K 线" : "走势"}。用左右方向键查看数据，加减键缩放，Home 返回最新。`}
          tabIndex={0}
          onKeyDown={handleKey}
          onBlur={() => {
            if (!simulatedLandscape) setSelectedTime(null);
          }}
          className="relative z-0 w-full min-w-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand)]"
          style={{ height: intraday ? "calc(100% - 24px)" : "100%" }}
        />

        {intraday && labels && (
          <div
            className="pointer-events-none absolute inset-0 z-[1] select-none font-mono text-[11px] leading-4 tabular-nums text-[var(--muted)]"
            style={{ "--label-bg": dark ? "rgba(38,38,40,0.92)" : "rgba(255,255,255,0.88)" } as CSSProperties}
          >
            <div className="relative w-full" style={{ height: labels.height }}>
              {[25, 50, 75].map((left) => (
                <span key={left} className="absolute inset-y-0 w-px" style={{
                  left: `${left}%`, background: dark ? "rgba(148,163,184,0.08)" : "rgba(15,23,42,0.06)",
                }} />
              ))}
              {range === "1d" && validClose && labels.ticks.length ? labels.ticks.map(({ y, price }) => {
                const pct = (price / validClose - 1) * 100;
                const neutral = Math.abs(pct) < 0.005;
                return (
                  <div key={y} className="absolute inset-x-0 flex items-center justify-between -translate-y-1/2"
                    style={{ top: y, color: neutral ? "var(--muted)" : pct > 0 ? "var(--bull-fg)" : "var(--bear-fg)" }}>
                    <span className="px-1 bg-[var(--label-bg)]">{format.format(price)}</span>
                    <span className="grow border-t border-dashed border-[var(--border)] opacity-60" />
                    <span className="px-1 bg-[var(--label-bg)]">{neutral ? "0.00" : (pct > 0 ? "+" : "") + pct.toFixed(2)}%</span>
                  </div>
                );
              }) : (
                <>
                  <TrendExtreme high value={labels.high} base={changeBase} format={format} />
                  {labels.low !== labels.high && <TrendExtreme high={false} value={labels.low} base={changeBase} format={format} />}
                  {!!reference && (
                    <span className="absolute bottom-1 right-1 rounded px-1" style={{ background: "var(--label-bg)" }}>
                      {range === "5d" ? "最新" : "昨收"} {format.format(reference)}
                    </span>
                  )}
                </>
              )}
              {range === "5d" && changeBase > 0 && !(compactTime && selectedTime != null) && (
                <span className="absolute right-1 top-1 rounded px-1" style={{ background: "var(--label-bg)" }}>
                  涨跌幅较首点
                </span>
              )}
            </div>
            <div className="absolute inset-x-0 bottom-0 grid h-6 grid-cols-3 items-center px-2">
              <span>{labels.times[0]}</span>
              <span className="text-center">{labels.times[1]}</span>
              <span className="text-right">{labels.times[2]}</span>
            </div>
          </div>
        )}

        {compactTime && selectedTime != null && (
          <span className="pointer-events-none absolute right-2 top-1 z-[2] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs tabular-nums text-[var(--text)] shadow-sm">
            {activePoint.time ?? activePoint.label}
          </span>
        )}

        {/* Share pinch and inspection handling across touch K-lines and rotated fullscreen */}
        {(simulatedLandscape || candleMode) && (
          <div
            role="application"
            aria-label={`${name}触控交互层：点按或长按拖动查看点位，左右滑动平移，双指缩放`}
            onPointerDown={handleChartPointerDown}
            onPointerMove={handleChartPointerMove}
            onPointerUp={handleChartPointerEnd}
            onPointerCancel={handleChartPointerEnd}
            onLostPointerCapture={handleChartPointerEnd}
            className={`absolute inset-0 z-10 touch-none select-none cursor-crosshair ${simulatedLandscape ? "" : "hidden [@media(pointer:coarse)]:block"}`}
          />
        )}
      </div>

      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-[var(--muted)]">
        <span className="min-w-0">
          {compactTime
            ? [...new Set([quoteSource, activePoint.provider ? sourceName : undefined].filter(Boolean))].join(" · ") || sourceName
            : intraday ? `${sourceName} · ${timeZoneLabel}` : sourceName}
        </span>
        {closeSummary}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <a
            href="https://www.tradingview.com/"
            target="_blank"
            rel="noreferrer"
            className="hover:underline"
          >
            TradingView
          </a>
          {isFullscreen && (
            <div className="inline-flex items-center gap-1" role="group" aria-label="图表缩放">
              <button
                type="button"
                onClick={() => zoomBy(1.25)}
                aria-label="缩小图表"
                className="h-8 w-8 rounded-lg border grid place-items-center text-[14px] font-bold cursor-pointer transition-opacity active:opacity-70"
                style={{
                  backgroundColor: "var(--subtle)",
                  borderColor: "var(--border)",
                  color: "var(--text)",
                }}
              >
                −
              </button>
              <button
                type="button"
                onClick={() => zoomBy(0.8)}
                aria-label="放大图表"
                className="h-8 w-8 rounded-lg border grid place-items-center text-[14px] font-bold cursor-pointer transition-opacity active:opacity-70"
                style={{
                  backgroundColor: "var(--subtle)",
                  borderColor: "var(--border)",
                  color: "var(--text)",
                }}
              >
                +
              </button>
            </div>
          )}
          <button
            type="button"
            className="min-h-9 px-2 font-medium text-[var(--brand)] cursor-pointer"
            onClick={resetView}
          >
            回到最新
          </button>
          {onToggleFullscreen && !isFullscreen && (
            <button
              ref={fullscreenButtonRef}
              type="button"
              onClick={onToggleFullscreen}
              aria-label="全屏查看走势图"
              className="h-8 px-2.5 rounded-lg border inline-flex items-center gap-1 text-[11.5px] font-semibold cursor-pointer transition-colors hover:opacity-85 active:scale-95"
              style={{
                backgroundColor: "var(--subtle)",
                borderColor: "var(--border)",
                color: "var(--text-2)",
              }}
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
                aria-hidden="true"
              >
                <path d="M8 3H5a2 2 0 0 0-2 2v3" />
                <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
                <path d="M3 16v3a2 2 0 0 0 2 2h3" />
                <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
              </svg>
              <span>全屏</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
