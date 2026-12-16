import {
  fetchEastmoneyDailyCandles, fetchTencentDailyCandles, fetchTencentUnadjustedDailyCandles,
  fetchYahooDailyCandles, marketTimeFormatter,
} from "../../crawler/src/market-sources";
import { fundNavHistory } from "./instrument-prices";
import { currencyFor, lookupInstrument, validSymbol } from "./instruments";
import type { TrendPoint } from "./market-data";
import type { CalendarBackfillRequest, CalendarBackfillResponse } from "./phase3-types";

const DAY = 86_400_000;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const newYork = marketTimeFormatter("America/New_York");

function validDay(day: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) && isoDay(Date.parse(day)) === day;
}

export function isBackfillRequest(input: unknown): input is CalendarBackfillRequest {
  if (!input || typeof input !== "object" || Array.isArray(input)) return false;
  const { holdings, existingDays, days = 30 } = input as CalendarBackfillRequest;
  return Number.isInteger(days) && days >= 1 && days <= 35 &&
    Array.isArray(holdings) && holdings.length > 0 && holdings.length <= 60 &&
    holdings.every(h => h && typeof h.symbol === "string" && validSymbol.test(h.symbol) &&
      Number.isFinite(h.units) && h.units > 0) &&
    new Set(holdings.map(h => h.symbol)).size === holdings.length &&
    (existingDays === undefined || (Array.isArray(existingDays) && existingDays.length <= 5000 &&
      existingDays.every(key => typeof key === "string" && /^(CNY|HKD|USD)/.test(key) && validDay(key.slice(3)))));
}

async function prices(symbol: string, now: Date): Promise<TrendPoint[]> {
  if (symbol.startsWith("fund")) return fundNavHistory(symbol, "3m", now);
  const venue = symbol.startsWith("us") ? "us" : symbol.startsWith("hk") ? "hk" : "cn";
  const code = symbol.slice(2);
  // Request unadjusted closes first. Tencent can return "qfqday" (adjusted for dividends)
  // or sparse U.S. rows separated by years, neither of which is a valid daily comparison.
  if (venue === "us") {
    const yahoo = await fetchYahooDailyCandles(code.replace(".", "-")).catch(() => []);
    if (yahoo.length >= 2) return yahoo;
  } else {
    const tencentRaw = await fetchTencentUnadjustedDailyCandles(symbol, venue, 60, 4000).catch(() => []);
    if (tencentRaw.length >= 2) return tencentRaw;
  }
  const market = venue === "hk" ? 116 : symbol.startsWith("sh") ? 1 : 0;
  const secid = venue === "us" ? (await lookupInstrument(symbol))?.secid : `${market}.${code}`;
  if (secid) {
    const raw = await fetchEastmoneyDailyCandles(secid, 50).catch(() => []);
    if (raw.length >= 2) return raw;
  }
  const tencent = await fetchTencentDailyCandles(symbol, venue, 3500);
  return tencent.adjustment === "不复权" ? tencent.points : [];
}

export async function backfillCalendar(
  { holdings, existingDays, days = 30 }: CalendarBackfillRequest, now = new Date(),
): Promise<CalendarBackfillResponse> {
  const today = Date.parse(isoDay(now.getTime() + 8 * 3600_000));
  const start = isoDay(today - days * DAY);
  const end = isoDay(today - DAY);
  const earliest = isoDay(today - (days + 15) * DAY);
  const ny = newYork(now.getTime());
  const existing = new Set(existingDays);
  const changes = new Map<string, Map<string, number>>();
  const currencies = [...new Set(holdings.map(h => currencyFor(h.symbol)))];
  const result: CalendarBackfillResponse = { days: {}, coverage: [], range: { start, end } };

  let cursor = 0;
  async function worker() {
    while (cursor < holdings.length) {
      const { symbol, units } = holdings[cursor++];
      const points = await prices(symbol, now).catch(() => []);
      const daily = new Map<string, number>();
      let previous: number | undefined;
      // Providers return sorted, deduplicated exchange dates. Never carry a price onto a missing date.
      for (const { time, value } of points) {
        if (!time || time < earliest || time > end || !Number.isFinite(value) || value <= 0) continue;
        if (symbol.startsWith("us") && time === ny.slice(0, 10) && ny.slice(11, 16) < "16:00") continue;
        if (previous !== undefined && time >= start) {
          const change = (value - previous) * units;
          if (Number.isFinite(change)) daily.set(time, change);
        }
        previous = value;
      }
      changes.set(symbol, daily);
    }
  }
  await Promise.all(Array.from({ length: Math.min(5, holdings.length) }, worker));

  for (const currency of currencies) {
    const symbols = holdings.filter(h => currencyFor(h.symbol) === currency).map(h => h.symbol);
    const missingSymbols = symbols.filter(s => !changes.get(s)?.size);
    const navCount = symbols.filter(s => s.startsWith("fund")).length;
    const basis = !navCount ? "close" : navCount === symbols.length ? "nav" : "mixed";
    let backfilledDays = 0;
    if (!missingSymbols.length) {
      for (const date of changes.get(symbols[0])!.keys()) {
        const key = currency + date;
        if (existing.has(key)) continue;
        let value = 0;
        for (const symbol of symbols) {
          const change = changes.get(symbol)?.get(date);
          if (change === undefined) { value = NaN; break; }
          value += change;
        }
        if (!Number.isFinite(value)) continue;
        result.days[key] = { value, basis };
        backfilledDays++;
      }
    }
    result.coverage.push({
      currency, totalHoldings: symbols.length, coveredHoldings: symbols.length - missingSymbols.length,
      missingSymbols, backfilledDays,
    });
  }
  return result;
}
