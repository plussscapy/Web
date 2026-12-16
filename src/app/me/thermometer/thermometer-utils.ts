import valuationsRaw from "@/lib/index-valuations.json";
import type {
  IndexValuationItem,
  ValuationHistoryPoint,
  ValuationRepresentativeFund,
} from "@/lib/phase3-types";

export type {
  IndexValuationItem,
  ValuationHistoryPoint,
  ValuationRepresentativeFund,
};

export type ThermometerRangeKey = "1y" | "3y" | "5y" | "all";
export type ThermometerCategoryFilter = "全部" | "宽基" | "成长" | "红利" | "海外";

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
  shortWindowGuidance: string;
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
    signal: (name) => `${name}处于低温区间，历史估值分位偏低，可分批关注`,
    guidance: "处于多年历史估值低位，安全边际与长期赔率相对占优。",
    shortWindowGuidance: "当前样本窗口内处于低位，建议结合更长周期谨慎评估。",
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
    signal: (name) => `${name}处于偏冷区间，估值低于历史中枢，宜适度关注`,
    guidance: "估值低于历史中枢，适合结合定投节奏分批配置。",
    shortWindowGuidance: "估值略低于统计区间中枢，可继续观察基本面配合。",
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
    signal: (name) => `${name}处于中温区间，估值趋近历史均值，宜保持中性`,
    guidance: "风险收益相对均衡，建议维持既有仓位耐心持有。",
    shortWindowGuidance: "估值位于当前样本区间中部，保持平常心观察。",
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
    signal: (name) => `${name}处于偏热区间，历史分位偏高，宜适度防御`,
    guidance: "估值已处较高分位，追高容错率降低，可注意仓位控制。",
    shortWindowGuidance: "估值位于当前样本区间上沿，追高需注意回撤风险。",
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
    signal: (name) => `${name}处于高温区间，估值高企，谨慎追高`,
    guidance: "估值处于历史高位区间，建议严控回撤、分批止盈观望。",
    shortWindowGuidance: "处于当前样本高位，建议严控仓位与回撤风险。",
  },
] as const;

export function clampTemperature(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(0, Math.min(100, value));
}

export function computeValuationTemperature(item: Pick<IndexValuationItem, "pe" | "pb" | "dividendYield" | "temperature">): number {
  if (typeof item.temperature === "number" && Number.isFinite(item.temperature)) {
    return Math.round(clampTemperature(item.temperature));
  }
  const components: number[] = [];
  if (Number.isFinite(item.pe?.percentile)) components.push(clampTemperature(item.pe.percentile));
  if (item.pb && Number.isFinite(item.pb.percentile)) components.push(clampTemperature(item.pb.percentile));
  if (item.dividendYield && Number.isFinite(item.dividendYield.percentile)) {
    components.push(clampTemperature(100 - item.dividendYield.percentile));
  }
  if (components.length === 0) return 50;
  return Math.round(components.reduce((sum, n) => sum + n, 0) / components.length);
}

export function getZoneForTemperature(temp: number): ThermometerZone {
  const t = clampTemperature(temp);
  if (t < 20) return THERMOMETER_ZONES[0];
  if (t < 40) return THERMOMETER_ZONES[1];
  if (t < 60) return THERMOMETER_ZONES[2];
  if (t < 80) return THERMOMETER_ZONES[3];
  return THERMOMETER_ZONES[4];
}

export function getZoneGuidance(zone: ThermometerZone, yearsSpan: number): string {
  return yearsSpan >= 3 ? zone.guidance : zone.shortWindowGuidance;
}

const DEFAULT_REPS: Readonly<Record<string, ValuationRepresentativeFund[]>> = {
  "000300": [
    { symbol: "sh510300", name: "沪深300ETF", kind: "ETF" },
    { symbol: "fund110020", name: "易方达沪深300ETF联接A", kind: "基金" },
  ],
  "000905": [
    { symbol: "sh510500", name: "中证500ETF", kind: "ETF" },
    { symbol: "fund160119", name: "南方中证500ETF联接A", kind: "基金" },
  ],
  "000852": [{ symbol: "sh512100", name: "中证1000ETF", kind: "ETF" }],
  "399006": [{ symbol: "sz159915", name: "创业板ETF", kind: "ETF" }],
  "000688": [{ symbol: "sh588000", name: "科创50ETF", kind: "ETF" }],
  "000922": [{ symbol: "sh515080", name: "中证红利ETF", kind: "ETF" }],
  H30269: [{ symbol: "sh512890", name: "红利低波ETF华泰柏瑞", kind: "ETF" }],
  HSI: [{ symbol: "sz159920", name: "恒生ETF", kind: "ETF" }],
  HSTECH: [{ symbol: "sh513180", name: "恒生科技指数ETF", kind: "ETF" }],
  SPX: [{ symbol: "sh513500", name: "标普500ETF", kind: "ETF" }],
  NDX: [{ symbol: "sh513100", name: "纳指ETF", kind: "ETF" }],
};

function calcYearsSpan(start: string, end: string): number {
  const s = Date.parse(start);
  const e = Date.parse(end);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return 0;
  return Math.round(((e - s) / (365.25 * 86400000)) * 10) / 10;
}

export function normalizeValuationItem(raw: Partial<IndexValuationItem> & { code: string; name: string }): IndexValuationItem {
  const start = raw.start ?? "";
  const end = raw.end ?? "";
  const yearsSpan = typeof raw.yearsSpan === "number" && Number.isFinite(raw.yearsSpan)
    ? raw.yearsSpan
    : calcYearsSpan(start, end);
  const market = raw.market ?? (raw.code === "HSI" || raw.code === "HSTECH" ? "港股" : raw.code === "SPX" || raw.code === "NDX" ? "美股" : "A股");
  const category = raw.category ?? (
    market !== "A股"
      ? "海外"
      : raw.code === "000922" || raw.code === "H30269"
        ? "红利"
        : raw.code === "399006" || raw.code === "000688"
          ? "成长"
          : "宽基"
  );
  const pe = raw.pe ?? { value: 0, percentile: 50 };
  const basis = raw.basis ?? (raw.dividendYield ? "pe_div" : raw.pb ? "pe_pb" : "pe_only");
  const basisLabel = raw.basisLabel ?? (
    basis === "pe_div"
      ? "PE-TTM + 股息率综合分位"
      : basis === "pe_pb"
        ? "PE-TTM + PB 综合分位"
        : basis === "price_only"
          ? "指数点位历史分位"
          : "PE-TTM 历史分位"
  );
  const temperature = computeValuationTemperature({
    pe,
    pb: raw.pb,
    dividendYield: raw.dividendYield,
    temperature: raw.temperature as number,
  });

  return {
    code: raw.code,
    name: raw.name,
    market,
    category,
    source: raw.source ?? "",
    basis,
    basisLabel,
    start,
    end,
    samples: typeof raw.samples === "number" ? raw.samples : 0,
    yearsSpan,
    pe,
    pb: raw.pb,
    dividendYield: raw.dividendYield,
    temperature,
    boardId: raw.boardId,
    boardCode: raw.boardCode,
    representatives:
      Array.isArray(raw.representatives) && raw.representatives.length > 0
        ? raw.representatives
        : DEFAULT_REPS[raw.code] ?? [],
    history: Array.isArray(raw.history) ? raw.history : undefined,
  };
}

export const INDEX_VALUATIONS: IndexValuationItem[] = (
  valuationsRaw as Array<Partial<IndexValuationItem> & { code: string; name: string }>
).map(normalizeValuationItem);

export function formatSpanLabel(item: Pick<IndexValuationItem, "yearsSpan" | "samples">): string {
  if (item.yearsSpan >= 1) return `近 ${item.yearsSpan.toFixed(1)} 年`;
  return `${item.samples} 个交易日`;
}

export function filterHistoryByRange(
  points: ValuationHistoryPoint[],
  range: ThermometerRangeKey,
): ValuationHistoryPoint[] {
  if (points.length === 0 || range === "all") return points;
  const lastDate = points[points.length - 1]?.date;
  const lastMs = Date.parse(lastDate);
  if (!Number.isFinite(lastMs)) return points;
  const years = range === "1y" ? 1 : range === "3y" ? 3 : 5;
  const cutoff = new Date(lastMs);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - years);
  const cutoffIso = cutoff.toISOString().slice(0, 10);
  const sliced = points.filter((p) => p.date >= cutoffIso);
  return sliced.length >= 2 ? sliced : points;
}
