import valuationsRaw from "@/lib/index-valuations.json";
import type { TrendPoint } from "@/lib/market-data";

export interface IndexValuationItem {
  code: string;
  name: string;
  source: string;
  start: string;
  end: string;
  samples: number;
  pe: { value: number; percentile: number };
  dividendYield: { value: number; percentile: number };
}

export interface ThermometerZone {
  id: "cold" | "cool" | "neutral" | "warm" | "hot";
  min: number;
  max: number;
  name: string;
  action: string;
  line1: string;
  line2: string;
  color: string;
  colorLight: string;
  colorDark: string;
  arcStart: string;
  arcEnd: string;
  signal: (indexName: string) => string;
  guidance: string;
}

export const THERMOMETER_ZONES: readonly ThermometerZone[] = [
  {
    id: "cold",
    min: 0,
    max: 20,
    name: "低温",
    action: "宜强烈进攻",
    line1: "宜强烈",
    line2: "进攻",
    color: "#3b82f6",
    colorLight: "#2563eb",
    colorDark: "#60a5fa",
    arcStart: "#2563eb",
    arcEnd: "#60a5fa",
    signal: (name) => `${name}处于低温区间，估值偏低，可分批布局关注`,
    guidance: "估值处于区间低位且股息率较高，长期赔率占优。",
  },
  {
    id: "cool",
    min: 20,
    max: 40,
    name: "偏冷",
    action: "宜适度进攻",
    line1: "宜适度",
    line2: "进攻",
    color: "#eab308",
    colorLight: "#ca8a04",
    colorDark: "#facc15",
    arcStart: "#d97706",
    arcEnd: "#facc15",
    signal: (name) => `${name}处于偏冷区间，性价比较优，宜适度进攻`,
    guidance: "估值略低于中枢，适合结合定投节奏逢低配置。",
  },
  {
    id: "neutral",
    min: 40,
    max: 60,
    name: "中温",
    action: "宜保持中性",
    line1: "宜保持",
    line2: "中性",
    color: "#f97316",
    colorLight: "#ea580c",
    colorDark: "#fb923c",
    arcStart: "#ea580c",
    arcEnd: "#fb923c",
    signal: (name) => `${name}处于中温区间，估值趋近均衡，宜保持中性`,
    guidance: "风险收益相对均衡，建议维持既有仓位耐心持有。",
  },
  {
    id: "warm",
    min: 60,
    max: 80,
    name: "偏热",
    action: "宜适度防御",
    line1: "宜适度",
    line2: "防御",
    color: "#ec4899",
    colorLight: "#db2777",
    colorDark: "#f472b6",
    arcStart: "#f43f5e",
    arcEnd: "#ec4899",
    signal: (name) => `${name}处于偏热区间，注意控制仓位，宜适度防御`,
    guidance: "估值已处较高分位，追高容错率降低，可适当止盈。",
  },
  {
    id: "hot",
    min: 80,
    max: 100,
    name: "高温",
    action: "宜强烈防御",
    line1: "宜强烈",
    line2: "防御",
    color: "#ef4444",
    colorLight: "#dc2626",
    colorDark: "#f87171",
    arcStart: "#e11d48",
    arcEnd: "#dc2626",
    signal: (name) => `${name}处于高温区间，保持观察，谨慎追高`,
    guidance: "短期情绪或估值偏高，建议严控回撤、静待回归。",
  },
] as const;

export const INDEX_VALUATIONS = valuationsRaw as IndexValuationItem[];

export interface TrackedIndexConfig {
  code: string;
  shortName: string;
  boardId: string;
  boardName: string;
  boardCode: string;
  valuation: IndexValuationItem;
  valuationTemperature: number;
}

export function clampTemperature(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(0, Math.min(100, value));
}

/**
 * Composite valuation temperature (0°C - 100°C):
 * - Low PE percentile = cold (undervalued)
 * - High Dividend Yield percentile = cold (higher yield -> inverted as 100 - percentile)
 */
export function computeValuationTemperature(item: IndexValuationItem): number {
  const peScore = clampTemperature(item.pe.percentile);
  const yieldScore = clampTemperature(100 - item.dividendYield.percentile);
  return Math.round((peScore + yieldScore) / 2);
}

export function getZoneForTemperature(temp: number): ThermometerZone {
  const t = clampTemperature(temp);
  if (t < 20) return THERMOMETER_ZONES[0];
  if (t < 40) return THERMOMETER_ZONES[1];
  if (t < 60) return THERMOMETER_ZONES[2];
  if (t < 80) return THERMOMETER_ZONES[3];
  return THERMOMETER_ZONES[4];
}

export function buildTrackedIndices(items: IndexValuationItem[]): TrackedIndexConfig[] {
  return items.map((valuation) => {
    const meta =
      valuation.code === "000922"
        ? {
            shortName: "中证红利",
            boardId: "sec-div",
            boardName: "红利低波指数",
            boardCode: "H30269",
          }
        : valuation.code === "000300"
          ? {
              shortName: "沪深300",
              boardId: "csi300",
              boardName: "沪深300指数",
              boardCode: "000300.SH",
            }
          : {
              shortName: valuation.name,
              boardId: "csidiv",
              boardName: "中证红利指数",
              boardCode: "000922.CSI",
            };

    return {
      code: valuation.code,
      shortName: meta.shortName,
      boardId: meta.boardId,
      boardName: meta.boardName,
      boardCode: meta.boardCode,
      valuation,
      valuationTemperature: computeValuationTemperature(valuation),
    };
  });
}

export const TRACKED_INDICES: TrackedIndexConfig[] = buildTrackedIndices(INDEX_VALUATIONS);

export interface HistoryTemperaturePoint {
  date: string;
  price: number;
  temperature: number;
}

/**
 * Compute empirical percentile-rank temperature (0°C - 100°C) across the available
 * historical series so each point truthfully reflects its relative position in the window.
 */
export function computeHistoryTemperatureSeries(
  points: TrendPoint[],
): HistoryTemperaturePoint[] {
  const valid = points.filter(
    (p): p is TrendPoint & { time: string } =>
      Boolean(p.time) && typeof p.value === "number" && Number.isFinite(p.value) && p.value > 0,
  );
  if (valid.length === 0) return [];

  const values = valid.map((p) => p.value);
  const n = values.length;

  return valid.map((p) => {
    let below = 0;
    let equal = 0;
    for (let i = 0; i < n; i++) {
      if (values[i] < p.value) below += 1;
      else if (values[i] === p.value) equal += 1;
    }
    const rank = n === 1 ? 50 : ((below + (equal - 1) * 0.5) / (n - 1)) * 100;
    return {
      date: p.time.slice(0, 10),
      price: p.value,
      temperature: Math.round(clampTemperature(rank)),
    };
  });
}
