import {
  fetchEastmoneyDailyCandles, fetchTencentBatch, fetchTencentDailyCandles, fetchYahooDailyCandles,
} from "../../crawler/src/market-sources";
import { fetchFundDisclosure, type Disclosure, type Holding, type Venue } from "./fund-disclosure";
import { fundNavHistory, fundPrice, loadSecurityPrice, type InstrumentPrice, type NavRange } from "./instrument-prices";
import { lookupInstrument, type Instrument } from "./instruments";
import {
  fetchApacHoldings, fetchInstrumentTrend, fetchYahooHoldingQuote, usInstrument,
} from "./market-holdings";
import { loadInstrumentNews, type RelatedMarketNewsItem } from "./market-related-news";
import type { TrendPoint } from "./market-data";

export type InstrumentRange = "1d" | "day" | "week" | NavRange;
export type InstrumentSection<T> = { status: "ready"; data: T } | { status: "empty" | "unavailable" };
export type InstrumentSeries = {
  points: TrendPoint[];
  timeZoneLabel: string;
  source?: string;
  adjustment?: string;
};
type InstrumentDisclosure = Omit<Disclosure, "holdings"> & {
  holdings: (Holding & { changePct?: number; updatedAt?: string; contribution?: number })[];
};

export interface InstrumentDetail {
  symbol: string;
  range: InstrumentRange;
  instrument: Instrument | null;
  price: InstrumentSection<InstrumentPrice>;
  series: InstrumentSection<InstrumentSeries>;
  disclosure: InstrumentSection<InstrumentDisclosure>;
  news: InstrumentSection<RelatedMarketNewsItem[]>;
}

export function detailRange(symbol: string, input: string | null): InstrumentRange | undefined {
  if (symbol.startsWith("fund")) {
    if (input === null) return "1m";
    if (input === "1m" || input === "3m" || input === "1y") return input;
  } else {
    if (input === null) return "1d";
    if (input === "1d" || input === "day" || input === "week") return input;
  }
}

function exchange(symbol: string): Venue {
  return symbol.startsWith("us") ? "us" : symbol.startsWith("hk") ? "hk" : "cn";
}

function quoteSecid(symbol: string, instrument?: Instrument): string | undefined {
  if (instrument?.secid) return instrument.secid;
  const code = symbol.slice(2);
  if (symbol.startsWith("sh")) return `1.${code}`;
  if (symbol.startsWith("sz")) return `0.${code}`;
  if (symbol.startsWith("hk")) return `116.${code}`;
}

export function weeklyCandles(points: TrendPoint[]): TrendPoint[] {
  const weeks = new Map<string, TrendPoint>();
  for (const point of points) {
    const { time, value, high, low, open, volume } = point;
    if (!time || high === undefined || low === undefined || open === undefined) continue;
    const monday = new Date(time + "T00:00:00Z");
    if (!Number.isFinite(monday.getTime())) continue;
    monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
    const week = monday.toISOString().slice(0, 10);
    const candle = weeks.get(week);
    if (!candle) {
      weeks.set(week, { ...point });
      continue;
    }
    candle.high = Math.max(candle.high!, high);
    candle.low = Math.min(candle.low!, low);
    candle.time = time;
    candle.label = time;
    candle.value = value;
    candle.volume = candle.volume !== undefined && volume !== undefined ? candle.volume + volume : undefined;
  }
  return [...weeks.values()];
}

async function securityCandles(symbol: string, venue: Venue, secid?: string) {
  let failed = false;
  try {
    const { points, adjustment } = await fetchTencentDailyCandles(symbol, venue, 3_500);
    if (points.length) return { points, adjustment, source: "腾讯行情" };
  } catch {
    failed = true;
  }
  if (secid) {
    try {
      const points = await fetchEastmoneyDailyCandles(secid);
      if (points.length) return { points, adjustment: "不复权", source: "东方财富" };
    } catch {
      failed = true;
    }
  }
  if (venue === "us") {
    const points = await fetchYahooDailyCandles(usInstrument(symbol).symbol);
    if (points.length) return { points, source: "Yahoo Finance" };
  }
  if (failed) throw new Error("Daily candles unavailable");
  return { points: [] };
}

export async function loadInstrumentSeries(symbol: string, range: InstrumentRange, instrument?: Instrument): Promise<InstrumentSeries> {
  if (range === "1m" || range === "3m" || range === "1y") {
    return { points: await fundNavHistory(symbol, range), timeZoneLabel: "净值日期", source: "天天基金单位净值" };
  }
  const venue = exchange(symbol);
  const secid = quoteSecid(symbol, instrument);
  if (range === "1d") {
    const yahoo = venue === "us" ? usInstrument(symbol) : undefined;
    const series = await fetchInstrumentTrend(secid, venue, yahoo, symbol);
    const provider = series.points[0]?.provider;
    return { ...series, source: provider === "yahoo" ? "Yahoo Finance" : provider === "tencent" ? "腾讯行情" : "东方财富" };
  }
  const series = await securityCandles(symbol, venue, secid);
  return {
    ...series,
    points: range === "week" ? weeklyCandles(series.points) : series.points,
    timeZoneLabel: venue === "us" ? "美东时间" : venue === "hk" ? "香港时间" : "北京时间",
  };
}

export async function section<T>(promise: Promise<T | undefined>, hasData: (value: T) => boolean = () => true): Promise<InstrumentSection<T>> {
  try {
    const data = await promise;
    return data !== undefined && hasData(data) ? { status: "ready", data } : { status: "empty" };
  } catch {
    return { status: "unavailable" };
  }
}

export async function loadDetailSeries(symbol: string, range: InstrumentRange): Promise<InstrumentSection<InstrumentSeries>> {
  const fund = symbol.startsWith("fund");
  const instrument = fund ? undefined : await lookupInstrument(symbol);
  if (!fund && !instrument) return { status: "empty" };
  return section(loadInstrumentSeries(symbol, range, instrument), series => series.points.length > 0);
}

export async function loadInstrumentDetail(symbol: string, range: InstrumentRange): Promise<InstrumentDetail> {
  const isFund = symbol.startsWith("fund");
  const metadata = lookupInstrument(symbol);
  const disclosure = metadata.then(async instrument => {
    if (!isFund && instrument?.kind !== "ETF" && instrument?.kind !== "基金") return;
    if (!/^\d{6}$/.test(symbol.slice(isFund ? 4 : 2)) || /^(us|hk)/.test(symbol)) return;
    const code = symbol.slice(isFund ? 4 : 2);
    const direct = await fetchFundDisclosure(code);
    if (!direct?.holdings.length && symbol === "sz159687") return fetchApacHoldings();
    return direct;
  });
  const quotes = disclosure.then(data =>
    fetchTencentBatch(data?.holdings.flatMap(holding => holding.symbol ? [holding.symbol] : []) ?? [], 3_000));
  const price = section(isFund ? fundPrice(symbol, { disclosure, quotes }) : metadata.then(instrument =>
    instrument ? loadSecurityPrice(symbol) : undefined));
  const series = section(metadata.then(instrument => isFund || instrument
    ? loadInstrumentSeries(symbol, range, instrument) : undefined), data => data.points.length > 0);
  const holdings = section(disclosure.then(async data => {
    if (!data?.holdings.length) return;
    const current = await quotes.catch(() => ({} as Awaited<typeof quotes>));
    const holdings = await Promise.all(data.holdings.map(async holding => {
      const candidate = holding.symbol ? current[holding.symbol] : undefined;
      const quote = candidate?.updatedAt ? candidate : undefined;
      const foreign = holding.yahoo ? await fetchYahooHoldingQuote(holding.yahoo).catch(() => undefined) : undefined;
      const updatedAt = quote?.updatedAt ?? foreign?.updatedAt;
      const changePct = updatedAt ? quote?.changePct ?? foreign?.changePct : undefined;
      const contribution = holding.weight !== undefined && changePct !== undefined ? holding.weight * changePct / 100 : undefined;
      return { ...holding, changePct, updatedAt, contribution };
    }));
    return { ...data, holdings };
  }));
  const news = section(metadata.then(instrument => instrument ? loadInstrumentNews(instrument) : undefined), items => items.length > 0);

  const [instrument, currentPrice, currentSeries, currentHoldings, currentNews] = await Promise.all([
    metadata, price, series, holdings, news,
  ]);
  return { symbol, range, instrument: instrument ?? null, price: currentPrice, series: currentSeries, disclosure: currentHoldings, news: currentNews };
}
