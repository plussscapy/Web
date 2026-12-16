import raw from "./index-valuations.json";
import type { IndexValuationItem, ValuationHistoryPoint } from "./phase3-types";

export type { IndexValuationItem, LiveValuationsResponse } from "./phase3-types";

export type DailyValuation = { date: string; pe: number; close: number };
type Baseline = IndexValuationItem & { peSamples: number[] };
export type ValuationSnapshot = IndexValuationItem & { additions?: DailyValuation[] };
export type ValuationDelta = { code: string; additions: DailyValuation[] };

const baseline = raw as Baseline[];
export const STATIC_INDEX_VALUATIONS: IndexValuationItem[] = baseline.map(({ peSamples, ...item }) => item);
const DAY = 86_400_000;
export const shanghaiDay = (now = Date.now()) => new Date(now + 8 * 3600_000).toISOString().slice(0, 10);
export const offsetDay = (day: string, days: number) => new Date(Date.parse(day) + DAY * days).toISOString().slice(0, 10);

export function computeValuationTemperature(item: Pick<IndexValuationItem, "basis" | "pe" | "pb" | "dividendYield">) {
  const pe = item.pe.percentile;
  if (item.basis === "pe_div" && item.dividendYield) return Math.round((pe + 100 - item.dividendYield.percentile) / 2);
  if (item.basis === "pe_pb" && item.pb) return Math.round((pe + item.pb.percentile) / 2);
  return Math.round(pe);
}

export function csiUrl(code: string, start: string, end: string) {
  // CSI can repeat the next close under a non-trading start date. Discard a buffer before the window.
  const query = new URLSearchParams({
    indexCode: code, startDate: offsetDay(start, -7).replaceAll("-", ""), endDate: end.replaceAll("-", ""),
  });
  return "https://www.csindex.com.cn/csindex-home/perf/index-perf?" + query;
}

function validPoint(point: DailyValuation) {
  if (!point || typeof point.date !== "string" || !/^\d{4}-\d\d-\d\d$/.test(point.date)) return false;
  const date = new Date(point.date);
  return date.getUTCDay() >= 1 && date.getUTCDay() <= 5 && date.toISOString().slice(0, 10) === point.date &&
    Number.isFinite(point.pe) && point.pe > 0 && Number.isFinite(point.close) && point.close > 0;
}

export async function fetchCsiSeries(code: string, start: string, end: string, timeoutMs = 8000) {
  const response = await fetch(csiUrl(code, start, end), {
    cache: "no-store", signal: AbortSignal.timeout(timeoutMs),
    headers: { Referer: "https://www.csindex.com.cn/" },
  });
  if (!response.ok) throw new Error(`CSI ${code} HTTP ${response.status}`);
  const json = await response.json();
  if (String(json?.code) !== "200" || !Array.isArray(json.data)) throw new Error(`CSI ${code}: invalid response`);
  const byDate = new Map<string, DailyValuation>();
  for (const row of json.data) {
    if (row?.indexCode !== code) throw new Error(`CSI ${code}: unexpected index`);
    const date = String(row.tradeDate).replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3");
    // index-perf calls the published index P/E "peg". Do not mix it with P/E1 from indicator.xls.
    const point = { date, pe: row.peg, close: row.close };
    // Some holidays (e.g. 2018-06-18) have a carried close and PE but zero trading volume.
    if (date < start || date > end || row.tradingVol === 0 || !validPoint(point)) continue;
    const previous = byDate.get(date);
    if (previous && (previous.pe !== point.pe || previous.close !== point.close)) {
      throw new Error(`CSI ${code}: conflicting rows for ${date}`);
    }
    byDate.set(date, point);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

// Rank against every positive daily observation in the same window, including ties.
function percentile(sorted: number[], value: number) {
  let lo = 0, hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sorted[mid] <= value) lo = mid + 1;
    else hi = mid;
  }
  return Math.round(1000 * lo / sorted.length) / 10;
}

type Metadata = Pick<IndexValuationItem, "code" | "name" | "category" | "market" | "representatives" | "boardId" | "boardCode">;

export function summarizePe(meta: Metadata, peSamples: number[], points: DailyValuation[]): IndexValuationItem {
  const sorted = [...peSamples].sort((a, b) => a - b);
  const start = points[0].date;
  const last = points[points.length - 1];
  const end = last.date;
  const metric = (value: number) => ({ value, percentile: percentile(sorted, value) });
  const history: ValuationHistoryPoint[] = [];
  // Keep the first observation and the last session in each fortnight, including the current one.
  const bucket = (date: string) => Math.floor((Date.parse(date) / DAY + 3) / 14);
  for (const point of points) {
    if (history.length > 1 && bucket(history[history.length - 1].date) === bucket(point.date)) history.pop();
    history.push({ ...point, temperature: computeValuationTemperature({ basis: "pe_only", pe: metric(point.pe) }) });
  }
  return {
    code: meta.code, name: meta.name, market: meta.market, category: meta.category,
    boardId: meta.boardId, boardCode: meta.boardCode, representatives: meta.representatives,
    source: csiUrl(meta.code, start, end), basis: "pe_only", basisLabel: "中证指数市盈率（PE）历史分位",
    start, end, samples: sorted.length,
    yearsSpan: Math.round((Date.parse(end) - Date.parse(start)) / DAY / 365.2425 * 10) / 10,
    pe: metric(last.pe), temperature: history[history.length - 1].temperature, history,
  };
}

// D1 holds only daily observations after the immutable baseline. Rebuild both the gauge and
// historical ranks even when only one new close arrives. Never count sampled chart points as days.
export function mergeValuationSnapshots(
  primary: (ValuationDelta | ValuationSnapshot)[],
  fallback: ValuationSnapshot[] = STATIC_INDEX_VALUATIONS,
): ValuationSnapshot[] {
  const today = shanghaiDay();
  return baseline.map((base, index) => {
    const byDate = new Map<string, DailyValuation>();
    for (const snapshot of [...fallback, ...primary]) {
      if (snapshot?.code !== base.code) continue;
      if ("basis" in snapshot && snapshot.basis !== base.basis) continue;
      // A public summary can supply its latest observed session, never its downsampled series.
      const last = "history" in snapshot ? snapshot.history?.at(-1) : undefined;
      const observations = snapshot.additions ?? (
        last && "end" in snapshot && last.date === snapshot.end && last.pe === snapshot.pe.value && last.close
          ? [{ date: last.date, pe: last.pe, close: last.close }] : []
      );
      for (const point of observations) {
        if (validPoint(point) && point.date > base.end && point.date <= today) {
          byDate.set(point.date, { date: point.date, pe: point.pe, close: point.close });
        }
      }
    }
    if (byDate.size === 0) return STATIC_INDEX_VALUATIONS[index];
    const additions = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
    const chart = base.history!.map(({ date, pe, close }) => ({ date, pe: pe!, close: close! }));
    const samples = base.peSamples.concat(additions.map(point => point.pe));
    return { ...summarizePe(base, samples, chart.concat(additions)), additions };
  });
}

export async function fetchAllLiveValuations(
  previous: ValuationSnapshot[] = STATIC_INDEX_VALUATIONS, timeoutMs = 8000,
): Promise<ValuationSnapshot[]> {
  const today = shanghaiDay();
  // Only include today's A-share data after close. Re-fetch an overlap to catch late publication.
  const end = (Date.now() + 8 * 3600_000) % DAY >= 16 * 3600_000 ? today : offsetDay(today, -1);
  const results = await Promise.allSettled(previous.map(async ({ code, end: since }) => {
    const additions = await fetchCsiSeries(code, offsetDay(since, -7), end, timeoutMs);
    if (!additions.length) throw new Error(`CSI ${code}: empty response`);
    return { code, additions };
  }));
  const deltas = results.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
  return deltas.length ? mergeValuationSnapshots(deltas, previous) : [];
}
