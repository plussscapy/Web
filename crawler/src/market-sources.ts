import { THS_SECTORS, THS_SOURCE, fetchThsFeeds, fetchThsHistory, mergeThsFeed, thsSector } from "./market-ths";
import { cleanMinutes, groupFiveDay, reconcileMainlandClose, reconcileVolume, retainVolumeCheck, tencentMinutes, trendTime, validVolume } from "./market-volume";
import { formatBeijingTimestamp } from "./rules";
import { ADDITIONAL_A_SHARE_SECTORS, ADDITIONAL_US_INDICES } from "./additional-market-boards";
import type {
  BoardQuotePatch,
  GlobalSectorPatch,
  MarketBoardsSnapshot,
  MarketGlobalSectorsSnapshot,
  MarketHistorySnapshot,
  MarketRegionsSnapshot,
  MarketWatchlistSnapshot,
  RegionTilePatch,
  TrendPoint,
  WatchlistQuotePatch,
} from "./types.js";

export const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export const YAHOO_HEADERS = {
  "User-Agent": "Mozilla/5.0",
  "Accept-Encoding": "identity",
  Referer: "https://finance.yahoo.com/",
};
const EASTMONEY_HEADERS = {
  "User-Agent": "Mozilla/5.0",
  "Accept-Encoding": "identity",
  Referer: "https://quote.eastmoney.com/",
};

export interface TencentQuote {
  symbol: string;
  name: string;
  price: number;
  prevClose: number;
  open: number;
  high: number;
  low: number;
  change: number;
  changePct: number;
  turnoverRaw: number;
  updatedAt?: string;
  turnoverRate?: number;
  amplitude?: number;
}

export interface EastmoneyItem {
  f2?: number;
  f3?: number;
  f4?: number;
  f6?: number;
  f7?: number;
  f8?: number;
  f12?: string;
  f13?: number;
  f124?: number;
  f14?: string;
  f15?: number;
  f16?: number;
  f17?: number;
  f18?: number;
  f104?: number;
  f105?: number;
  f106?: number;
}

function round(val: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

export function formatCnyTurnoverFromWan(wan: number): string | undefined {
  if (!Number.isFinite(wan) || wan <= 0) return undefined;
  const yi = wan / 10_000;
  if (yi >= 10_000) return `${(yi / 10_000).toFixed(2)} 万亿`;
  if (yi >= 100) return `${Math.round(yi).toLocaleString("en-US")} 亿`;
  return `${yi.toFixed(2)} 亿`;
}

export function formatUsdTurnover(dollars: number): string | undefined {
  if (!Number.isFinite(dollars) || dollars <= 0) return undefined;
  if (dollars >= 1e9) return `$${(dollars / 1e9).toFixed(2)}B`;
  if (dollars >= 1e6) return `$${(dollars / 1e6).toFixed(1)}M`;
  return `$${Math.round(dollars).toLocaleString("en-US")}`;
}

export function formatHkdTurnover(hkd: number): string | undefined {
  if (!Number.isFinite(hkd) || hkd <= 0) return undefined;
  const yi = hkd / 1e8;
  if (yi >= 100) return `${Math.round(yi).toLocaleString("en-US")} 亿港元`;
  if (yi >= 0.01) return `${yi.toFixed(2)} 亿港元`;
  return undefined;
}

async function fetchInGroups<T, R>(items: T[], fetchItem: (item: T) => Promise<R>, size = 6) {
  const results: PromiseSettledResult<R>[] = [];
  for (let index = 0; index < items.length; index += size) {
    results.push(...await Promise.allSettled(items.slice(index, index + size).map(fetchItem)));
  }
  return results;
}

export async function fetchTencentBatch(symbols: string[], timeoutMs = 8_000): Promise<Record<string, TencentQuote>> {
  if (symbols.length === 0) return {};
  const res = await fetch(`https://qt.gtimg.cn/q=${symbols.join(",")}`, {
    headers: { "User-Agent": BROWSER_UA, Referer: "https://gu.qq.com/" },
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Tencent HTTP ${res.status}`);

  const buffer = await res.arrayBuffer();
  let text: string;
  try {
    text = new TextDecoder("gbk").decode(buffer);
  } catch {
    text = new TextDecoder("utf-8").decode(buffer);
  }

  const out: Record<string, TencentQuote> = {};
  for (const line of text.split(";").map((l) => l.trim()).filter(Boolean)) {
    const match = line.match(/^v_([^=]+)="([\s\S]*)"$/);
    if (!match) continue;
    const symbol = match[1];
    if (!symbols.includes(symbol)) continue;
    const parts = match[2].split("~");
    if (parts.length < 35) continue;

    const price = parseFloat(parts[3]);
    const prevClose = parseFloat(parts[4]);
    const open = positiveNumber(parts[5]);
    const high = positiveNumber(parts[33]);
    const low = positiveNumber(parts[34]);
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(prevClose) || prevClose <= 0) {
      continue;
    }

    const change = Number.isFinite(parseFloat(parts[31]))
      ? parseFloat(parts[31])
      : price - prevClose;
    const changePct = Number.isFinite(parseFloat(parts[32]))
      ? parseFloat(parts[32])
      : (change / prevClose) * 100;
    const turnoverRaw = positiveNumber(/^(sh|sz|bj)/.test(symbol) ? parts[57] || parts[37] : parts[37]);
    const turnoverRate = parseFloat(parts[38]);
    const amplitude = parseFloat(parts[43]);

    out[symbol] = {
      symbol,
      name: parts[1] || symbol,
      price,
      prevClose,
      open,
      high,
      low,
      change,
      changePct,
      turnoverRaw,
      updatedAt: parseTencentQuoteTime(parts[30]),
      turnoverRate: Number.isFinite(turnoverRate) && turnoverRate > 0 ? turnoverRate : undefined,
      amplitude:
        Number.isFinite(amplitude) && amplitude > 0
          ? amplitude
          : high > 0 && low > 0
            ? ((high - low) / prevClose) * 100
            : undefined,
    };
  }
  return out;
}

export function positiveNumber(value: unknown): number {
  const n = typeof value === "string" || typeof value === "number" ? Number(value) : NaN;
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function parseTencentQuoteTime(raw = ""): string | undefined {
  const compact = raw.trim().match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/);
  const time = compact
    ? `${compact[1]}-${compact[2]}-${compact[3]} ${compact[4]}:${compact[5]}:${compact[6]}`
    : raw.trim().replace(/\//g, "-");
  return /^\d{4}-\d{2}-\d{2} (?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(time) &&
    Number.isFinite(Date.parse(time.replace(" ", "T") + "Z")) ? time : undefined;
}

export async function fetchEastmoneyBatch(secids: string[], timeoutMs = 8_000): Promise<Record<string, EastmoneyItem>> {
  const params = new URLSearchParams({
    fltt: "2", invt: "2",
    fields: "f2,f3,f4,f6,f7,f8,f12,f13,f14,f15,f16,f17,f18,f104,f105,f106,f124",
    secids: secids.join(","),
  });
  const res = await fetch(`https://push2his.eastmoney.com/api/qt/ulist.np/get?${params}`, {
    headers: EASTMONEY_HEADERS, cache: "no-store", signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Eastmoney HTTP ${res.status}`);
  const json = (await res.json()) as { data?: { diff?: EastmoneyItem[] } };
  const map: Record<string, EastmoneyItem> = {};
  for (const item of json.data?.diff ?? []) {
    const secid = `${item.f13}.${item.f12}`;
    if (secids.includes(secid)) map[secid] = item;
  }
  return map;
}

export function parseMarketPoints(rows: string[], intraday: boolean): TrendPoint[] {
  const points = new Map<string, TrendPoint>();
  for (const row of rows) {
    const [time, rawOpen, rawClose, rawHigh, rawLow, rawVolume] = row.split(",");
    const validTime = intraday
      ? /^\d{4}-\d{2}-\d{2} (?:[01]\d|2[0-3]):[0-5]\d$/.test(time)
      : /^\d{4}-\d{2}-\d{2}$/.test(time);
    const iso = intraday ? time.replace(" ", "T") + ":00Z" : time + "T00:00:00Z";
    const epoch = Date.parse(iso);
    if (!validTime || !Number.isFinite(epoch) || new Date(epoch).toISOString().slice(0, 10) !== time.slice(0, 10)) continue;
    const [open, value, high, low] = [rawOpen, rawClose, rawHigh, rawLow].map(Number);
    if (!validTime || !Number.isFinite(value) || value <= 0) continue;
    const hasOhlc = [open, high, low].every((price) => Number.isFinite(price) && price > 0)
      && low <= Math.min(open, value) && high >= Math.max(open, value);
    if (!intraday && !hasOhlc) continue;
    const volume = validVolume(rawVolume);
    points.set(time, {
      time,
      label: intraday ? time.slice(11) : time,
      value,
      ...(hasOhlc ? { open, high, low } : {}),
      volume,
      provider: "eastmoney",
    });
  }
  return [...points.values()].sort((a, b) => a.time.localeCompare(b.time));
}

export function marketTimeFormatter(timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  });
  return (epoch: number, seconds = false): string => {
    const parts = Object.fromEntries(formatter.formatToParts(epoch).map(({ type, value }) => [type, value]));
    return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}${seconds ? ":" + parts.second : ""}`;
  };
}

const newYorkTime = marketTimeFormatter("America/New_York");
const beijingTime = marketTimeFormatter("Asia/Shanghai");

export const isUsSecid = (id: string) => ["100.NDX", "100.NDX100", "100.DJIA", "100.SPX"].includes(id);

export async function fetchEastmoneyTrends(secid: string, ndays: 1 | 5, timeoutMs = 7_500): Promise<TrendPoint[]> {
  const url = `https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=${ndays}&secid=${secid}`;
  const res = await fetch(url, {
    headers: EASTMONEY_HEADERS,
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`EM trends ${secid} HTTP ${res.status}`);
  const json = (await res.json()) as { data?: { code?: string; market?: number; trends?: string[] } };
  if (`${json.data?.market}.${json.data?.code}` !== secid) return [];
  let points = parseMarketPoints(json.data?.trends ?? [], true);
  if (isUsSecid(secid)) {
    // 东财美股分时使用北京时间，日 K 使用美东交易日。
    points = points.flatMap((point) => {
      const epoch = Date.parse(point.time.replace(" ", "T") + ":00+08:00");
      if (!Number.isFinite(epoch)) return [];
      const time = newYorkTime(epoch);
      const label = time.slice(11);
      return label >= "09:30" && label <= "16:00" ? [{ ...point, time, label }] : [];
    });
  }
  points = cleanMinutes(points);
  if (ndays === 1) {
    const latestDate = points.at(-1)?.time.slice(0, 10);
    return latestDate ? points.filter((point) => point.time.startsWith(latestDate)) : [];
  }
  return groupFiveDay(points);
}

export async function fetchEastmoneyDailyCandles(secid: string, limit = 390): Promise<TrendPoint[]> {
  const url = `https://push2his.eastmoney.com/api/qt/stock/kline/get?fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56&klt=101&fqt=0&end=20500101&lmt=${limit}&secid=${secid}`;
  const res = await fetch(url, {
    headers: EASTMONEY_HEADERS,
    signal: AbortSignal.timeout(7_500),
  });
  if (!res.ok) throw new Error(`EM kline ${secid} HTTP ${res.status}`);
  const json = (await res.json()) as { data?: { code?: string; market?: number; klines?: string[] } };
  if (`${json.data?.market}.${json.data?.code}` !== secid) return [];
  return parseMarketPoints(json.data?.klines ?? [], false);
}

export const BOARD_EASTMONEY_SECIDS: Record<string, string> = {
  sse: "1.000001",
  szse: "0.399001",
  chinext: "0.399006",
  csi300: "1.000300",
  star50: "1.000688",
  csidiv: "1.000922",
  hsi: "100.HSI",
  hstech: "124.HSTECH",
  // Eastmoney uses NDX for the Composite and NDX100 for the Nasdaq-100.
  ixic: "100.NDX",
  ndx: "100.NDX100",
  dji: "100.DJIA",
  spx: "100.SPX",
  n225: "100.N225",
  ks11: "100.KS11",
  "sec-semi": "90.BK0917",
  "sec-ai": "90.BK0800",
  "sec-div": "2.H30269",
  "sec-ev": "90.BK0900",
  ...Object.fromEntries(ADDITIONAL_A_SHARE_SECTORS.filter(s => s.provider === "eastmoney").map(({ id, code }) => [id, `90.${code}`])),
};

export const BOARD_TENCENT_MAP: Record<string, { tencent: string; marketType: "cn" | "hk" | "us" }> = {
  sse: { tencent: "sh000001", marketType: "cn" },
  szse: { tencent: "sz399001", marketType: "cn" },
  chinext: { tencent: "sz399006", marketType: "cn" },
  csi300: { tencent: "sh000300", marketType: "cn" },
  star50: { tencent: "sh000688", marketType: "cn" },
  csidiv: { tencent: "sh000922", marketType: "cn" },
  hsi: { tencent: "hkHSI", marketType: "hk" },
  hstech: { tencent: "hkHSTECH", marketType: "hk" },
  ixic: { tencent: "usIXIC", marketType: "us" },
  spx: { tencent: "usINX", marketType: "us" },
  ...Object.fromEntries(ADDITIONAL_US_INDICES.flatMap(({ id, tencent }) =>
    tencent ? [[id, { tencent, marketType: "us" as const }]] : [],
  )),
};

export async function fetchTencentUnadjustedDailyCandles(
  symbol: string,
  marketType: "cn" | "hk",
  count = 60,
  timeoutMs = 4_000,
): Promise<TrendPoint[]> {
  const param = encodeURIComponent(`${symbol},day,,,${count}`);
  const res = await fetch(`https://web.ifzq.gtimg.cn/appstock/app/kline/kline?param=${param}`, {
    headers: { "User-Agent": BROWSER_UA, Referer: "https://gu.qq.com/" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Tencent raw kline ${symbol} HTTP ${res.status}`);
  const json = (await res.json()) as { data?: Record<string, { day?: string[][] }> };
  const rows = json.data?.[symbol]?.day ?? [];
  const fieldCount = marketType === "hk" ? 5 : 6;
  return parseMarketPoints(rows.map((row) => row.slice(0, fieldCount).join(",")), false)
    .map((point): TrendPoint => ({ ...point, provider: "tencent" }));
}

export async function fetchTencentDailyCandles(symbol: string, marketType: "cn" | "hk" | "us", timeoutMs = 7_500) {
  const endpoint = marketType === "us" ? "usfqkline" : "fqkline";
  const param = encodeURIComponent(`${symbol},day,,,390,qfq`);
  const res = await fetch(`https://web.ifzq.gtimg.cn/appstock/app/${endpoint}/get?param=${param}`, {
    headers: { "User-Agent": BROWSER_UA, Referer: "https://gu.qq.com/" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Tencent kline ${symbol} HTTP ${res.status}`);
  const json = (await res.json()) as { data?: Record<string, { day?: string[][]; qfqday?: string[][] }> };
  const data = json.data?.[symbol];
  // Tencent's sixth field for Hong Kong indices can be traded value.
  const fieldCount = marketType === "hk" ? 5 : 6;
  const points = parseMarketPoints((data?.day ?? data?.qfqday ?? []).map(row => row.slice(0, fieldCount).join(",")), false)
    .map((point): TrendPoint => ({ ...point, provider: "tencent" }));
  return { points, adjustment: data?.day ? "不复权" : "前复权" };
}

export async function fetchBoardDailyCandles(boardId: string): Promise<TrendPoint[]> {
  const sector = thsSector(boardId);
  if (sector) return fetchThsHistory(sector, false);
  const secid = BOARD_EASTMONEY_SECIDS[boardId];
  const quote = BOARD_TENCENT_MAP[boardId];
  const yahoo = YAHOO_MARKET_INDICES[boardId];
  if (quote?.marketType === "hk" || boardId === "ks11") {
    const days = await fetchEastmoneyDailyCandles(secid).catch(() => []);
    if (days.length > 1) return days;
  }
  if (!quote) {
    if (yahoo) {
      try {
        const points = await fetchYahooDailyCandles(yahoo);
        if (points.length > 1) return points;
      } catch {
        // The original feed remains available when Yahoo does not respond.
      }
    }
    return secid ? fetchEastmoneyDailyCandles(secid) : [];
  }

  try {
    const { points } = await fetchTencentDailyCandles(quote.tencent, quote.marketType);
    if (points.length > 1) return points;
  } catch {
    // Keep the Eastmoney option available when Tencent does not serve the index.
  }
  if (secid) {
    const days = await fetchEastmoneyDailyCandles(secid).catch(() => []);
    if (days.length || !yahoo) return days;
  }
  return yahoo ? fetchYahooDailyCandles(yahoo) : [];
}

async function fetchYahooChart(symbol: string, span: "2y" | "5d" | "1d", timeout = 7_500) {
  const interval = span === "2y" ? "1d" : span === "5d" ? "5m" : "1m";
  const request = (host: "query1" | "query2") => fetch(`https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${span}&interval=${interval}`, {
    headers: YAHOO_HEADERS,
    cache: "no-store",
    signal: AbortSignal.timeout(timeout),
  });
  let res = await request("query1").catch(() => undefined);
  if (!res || res.status >= 500) res = await request("query2");
  if (!res.ok) throw new Error(`Yahoo chart ${symbol} HTTP ${res.status}`);
  const json = (await res.json()) as {
    chart?: { result?: Array<{
      meta?: {
        symbol?: string;
        regularMarketTime?: number;
        regularMarketVolume?: number;
        regularMarketPrice?: number;
        chartPreviousClose?: number;
        regularMarketDayHigh?: number;
        regularMarketDayLow?: number;
      };
      timestamp?: number[];
      indicators?: { quote?: Array<Record<"open" | "close" | "high" | "low" | "volume", (number | null)[]>> };
    }> };
  };
  const result = json.chart?.result?.[0];
  return result?.meta?.symbol === symbol ? result : undefined;
}

export async function fetchYahooDailyCandles(symbol: string): Promise<TrendPoint[]> {
  const data = await fetchYahooChart(symbol, "2y");
  const quotes = data?.indicators?.quote?.[0];
  if (!quotes) return [];
  const dates = data?.timestamp ?? [];
  const start = Math.max(0, dates.length - 390);
  const rows = dates.slice(start).map((time, index) => {
    const i = start + index;
    return [
      new Date(time * 1000).toISOString().slice(0, 10),
      quotes.open[i], quotes.close[i], quotes.high[i], quotes.low[i], validVolume(quotes.volume?.[i]) ?? "",
    ].join(",");
  });
  return parseMarketPoints(rows, false).map((point) => ({ ...point, provider: "yahoo" }));
}

const YAHOO_MARKET_INDICES: Record<string, string> = {
  ixic: "^IXIC", spx: "^GSPC", n225: "^N225", ks11: "^KS11",
  ...Object.fromEntries(ADDITIONAL_US_INDICES.map(({ id, yahoo }) => [id, yahoo])),
};

export const MARKET_BOARD_IDS = [...new Set([
  ...Object.keys(BOARD_EASTMONEY_SECIDS),
  ...Object.keys(BOARD_TENCENT_MAP),
  ...Object.keys(YAHOO_MARKET_INDICES),
  ...THS_SECTORS.map(s => s.id),
])];

type YahooChart = Awaited<ReturnType<typeof fetchYahooChart>>;

export async function fetchRussellQuote(timeout: number) {
  return yahooIndexQuote("rut", await fetchYahooChart(YAHOO_MARKET_INDICES.rut, "1d", timeout));
}

function yahooIndexQuote(boardId: string, data: YahooChart): BoardQuotePatch | undefined {
  const price = positiveNumber(data?.meta?.regularMarketPrice);
  const prevClose = positiveNumber(data?.meta?.chartPreviousClose);
  const timestamp = positiveNumber(data?.meta?.regularMarketTime);
  if (!price || !prevClose || !timestamp) return;

  return {
    id: boardId,
    price,
    prevClose,
    open: positiveNumber(data?.indicators?.quote?.[0]?.open?.find((value) => positiveNumber(value) > 0)),
    high: positiveNumber(data?.meta?.regularMarketDayHigh),
    low: positiveNumber(data?.meta?.regularMarketDayLow),
    change: round(price - prevClose),
    changePct: round((price / prevClose - 1) * 100),
    updatedAt: newYorkTime(timestamp * 1000, true),
    quoteSource: "Yahoo Finance",
  };
}

async function fetchYahooBoardTrend(boardId: string, span: "1d" | "5d", timeout = 7_500): Promise<TrendPoint[]> {
  const data = await fetchYahooChart(YAHOO_MARKET_INDICES[boardId], span, timeout);
  return yahooBoardTrend(boardId, data);
}

function yahooBoardTrend(boardId: string, data: YahooChart): TrendPoint[] {
  const quotes = data?.indicators?.quote?.[0];
  if (!quotes) return [];
  const formatter = boardId === "n225" || boardId === "ks11" ? beijingTime : newYorkTime;
  const points = (data?.timestamp ?? []).flatMap((timestamp, index) => {
    if (!Number.isFinite(timestamp) || timestamp <= 0) return [];
    const value = quotes.close[index];
    if (value == null || !Number.isFinite(value) || value <= 0) return [];
    const time = formatter(timestamp * 1000);
    return [{ time, label: time.slice(5), value, volume: validVolume(quotes.volume?.[index]), provider: "yahoo" as const }];
  });
  return cleanMinutes([...new Map(points.map(p => [p.time, p])).values()].sort((a, b) => a.time.localeCompare(b.time)));
}

export async function fetchTencentTrend(symbol: string, timeoutMs = 1_800): Promise<TrendPoint[]> {
  const response = await fetch(`https://web.ifzq.gtimg.cn/appstock/app/minute/query?code=${symbol}`, {
    headers: { "User-Agent": BROWSER_UA, Referer: "https://gu.qq.com/" },
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) return [];
  const json = (await response.json()) as {
    data?: Record<string, { data?: { date?: string; data?: string[] } }>;
  };
  const session = json.data?.[symbol]?.data;
  return tencentMinutes(symbol, session?.date ?? "", session?.data ?? []);
}

export async function fetchBoardIntraday(boardId: string, timeoutMs = 7_500): Promise<TrendPoint[]> {
  const sector = thsSector(boardId);
  if (sector) return (await fetchThsFeeds([sector], timeoutMs))[boardId]?.points ?? [];
  const secid = BOARD_EASTMONEY_SECIDS[boardId];
  const config = BOARD_TENCENT_MAP[boardId];
  const yahoo = YAHOO_MARKET_INDICES[boardId];
  const results = await Promise.allSettled([
    secid ? fetchEastmoneyTrends(secid, 1, timeoutMs) : [],
    config && config.marketType !== "us" ? fetchTencentTrend(config.tencent, timeoutMs)
      : [],
    yahoo ? fetchYahooChart(yahoo, "1d", timeoutMs) : undefined,
  ]);
  const eastmoney = results[0].status === "fulfilled" ? results[0].value : [];
  const chart = results[2].status === "fulfilled" ? results[2].value : undefined;
  const fallback = chart ? yahooBoardTrend(boardId, chart) :
    results[1].status === "fulfilled" ? results[1].value : [];
  const emTime = trendTime(boardId, eastmoney);
  const otherTime = trendTime(boardId, fallback);
  const completeCn = config?.marketType === "cn" && fallback[0]?.label === "09:30" &&
    fallback.every(p => p.volume != null) && fallback.length >= eastmoney.filter(p => p.label >= "09:30").length;
  const selected = emTime > otherTime || (emTime === otherTime && !completeCn) ? eastmoney : fallback;
  if (config?.marketType === "cn") {
    return reconcileMainlandClose(selected, selected === eastmoney ? fallback : eastmoney);
  }
  const last = selected.at(-1)?.time;
  const total = validVolume(chart?.meta?.regularMarketVolume);
  const epoch = positiveNumber(chart?.meta?.regularMarketTime);
  if (last && last.slice(11) === "16:00" && total && epoch && newYorkTime(epoch * 1000).startsWith(last.slice(0, 10))) {
    return reconcileVolume(selected, new Map([[last.slice(0, 10), total]]));
  }
  return selected;
}

export async function fetchBoardFiveDay(boardId: string): Promise<TrendPoint[]> {
  const sector = thsSector(boardId);
  if (sector) return fetchThsHistory(sector, true);
  const secid = BOARD_EASTMONEY_SECIDS[boardId];
  const quote = BOARD_TENCENT_MAP[boardId];
  if (quote?.marketType === "hk") {
    const points = await fetchEastmoneyTrends(secid, 5).catch(() => []);
    if (points.length) return points;
  }
  if (!quote || quote.marketType === "us") {
    if (!YAHOO_MARKET_INDICES[boardId]) return secid ? fetchEastmoneyTrends(secid, 5) : [];
    const points = secid ? await fetchEastmoneyTrends(secid, 5).catch(() => []) : [];
    return points.length ? points : fetchYahooBoardTrend(boardId, "5d");
  }

  const symbol = quote.tencent;
  try {
    const res = await fetch(`https://web.ifzq.gtimg.cn/appstock/app/day/query?code=${symbol}`, {
      headers: { "User-Agent": BROWSER_UA, Referer: "https://gu.qq.com/" },
      signal: AbortSignal.timeout(7_500),
    });
    if (!res.ok) throw new Error(`Tencent trends ${symbol} HTTP ${res.status}`);
    const json = (await res.json()) as { data?: Record<string, { data?: Array<{ date: string; data: string[] }> }> };
    const sessions = json.data?.[symbol]?.data ?? [];
    const points = [...new Map(sessions.map(({ date, data }) => [date, data])).entries()]
      .flatMap(([date, data]) => tencentMinutes(symbol, date, data));
    points.sort((a, b) => a.time.localeCompare(b.time));
    if (new Set(points.map((point) => point.time.slice(0, 10))).size > 1) return groupFiveDay(cleanMinutes(points));
  } catch {
    // Fall back to Eastmoney without fabricating price or volume.
  }
  return fetchEastmoneyTrends(secid, 5);
}

export const WATCHLIST_TENCENT_MAP: Record<
  string,
  { tencent: string; decimals: number; marketType: "cn" | "hk" | "us" }
> = {
  "etf-159687": { tencent: "sz159687", decimals: 3, marketType: "cn" },
  "etf-581000": { tencent: "sh581000", decimals: 3, marketType: "cn" },
  "idx-spx": { tencent: "usINX", decimals: 2, marketType: "us" },
  "us-tsm": { tencent: "usTSM", decimals: 2, marketType: "us" },
  "us-nvda": { tencent: "usNVDA", decimals: 2, marketType: "us" },
  "etf-520660": { tencent: "sh520660", decimals: 3, marketType: "cn" },
  "etf-513530": { tencent: "sh513530", decimals: 3, marketType: "cn" },
  "etf-512890": { tencent: "sh512890", decimals: 3, marketType: "cn" },
  "hk-00700": { tencent: "hk00700", decimals: 2, marketType: "hk" },
  "etf-513100": { tencent: "sh513100", decimals: 3, marketType: "cn" },
  "etf-513500": { tencent: "sh513500", decimals: 3, marketType: "cn" },
  "cn-600887": { tencent: "sh600887", decimals: 2, marketType: "cn" },
  "cn-600900": { tencent: "sh600900", decimals: 2, marketType: "cn" },
  "cn-300750": { tencent: "sz300750", decimals: 2, marketType: "cn" },
  "cn-688981": { tencent: "sh688981", decimals: 2, marketType: "cn" },
  "us-aapl": { tencent: "usAAPL", decimals: 2, marketType: "us" },
  "us-msft": { tencent: "usMSFT", decimals: 2, marketType: "us" },
  "hk-09988": { tencent: "hk09988", decimals: 2, marketType: "hk" },
};

/**
 * 交易时段每分钟同步指数行情与分时，自选保留原有更新节奏。
 */
export async function fetchCoreMarketData(
  prevBoards: MarketBoardsSnapshot | null,
  prevWatchlist: MarketWatchlistSnapshot | null,
  refreshWatchlist = true
): Promise<{
  boards: MarketBoardsSnapshot;
  watchlist: MarketWatchlistSnapshot;
  fetchedCount: number;
  errors: string[];
}> {
  const updatedAt = formatBeijingTimestamp();
  const errors: string[] = [];
  const refreshedBoards = new Set<string>();
  const refreshedWatchlist = new Set<string>();
  const boardQuotes: Record<string, BoardQuotePatch> = { ...(prevBoards?.quotes ?? {}) };
  const watchlistQuotes: Record<string, WatchlistQuotePatch> = { ...(prevWatchlist?.quotes ?? {}) };

  const allTencentSymbols = Array.from(
    new Set([
      ...Object.values(BOARD_TENCENT_MAP).map((v) => v.tencent),
      ...(refreshWatchlist ? Object.values(WATCHLIST_TENCENT_MAP).map((v) => v.tencent) : []),
    ])
  );

  // 1. 腾讯财经实时批量报价
  let tencentMap: Record<string, TencentQuote> = {};
  try {
    tencentMap = await fetchTencentBatch(allTencentSymbols);
  } catch (err) {
    errors.push(`tencent: ${err instanceof Error ? err.message : String(err)}`);
  }

  for (const [boardId, cfg] of Object.entries(BOARD_TENCENT_MAP)) {
    const q = tencentMap[cfg.tencent];
    if (!q) continue;
    const prev = boardQuotes[boardId];
    const turnover = cfg.marketType === "cn" ? formatCnyTurnoverFromWan(q.turnoverRaw) : undefined;

    refreshedBoards.add(boardId);
    boardQuotes[boardId] = {
      ...prev,
      id: boardId,
      price: round(q.price, 2),
      prevClose: round(q.prevClose, 2),
      open: round(q.open, 2),
      high: round(q.high, 2),
      low: round(q.low, 2),
      change: round(q.change, 2),
      changePct: round(q.changePct, 2),
      turnover,
      amplitude: q.amplitude == null ? undefined : `${q.amplitude.toFixed(2)}%`,
      turnoverRate: q.turnoverRate == null ? undefined : `${q.turnoverRate.toFixed(2)}%`,
      updatedAt: q.updatedAt ?? "",
      quoteSource: "腾讯财经",
    };
  }

  for (const [itemId, cfg] of Object.entries(WATCHLIST_TENCENT_MAP)) {
    const q = refreshWatchlist ? tencentMap[cfg.tencent] : undefined;
    if (!q) continue;
    refreshedWatchlist.add(itemId);
    const prev = watchlistQuotes[itemId];
    const turnover =
      cfg.marketType === "cn"
        ? formatCnyTurnoverFromWan(q.turnoverRaw)
        : cfg.marketType === "hk"
          ? formatHkdTurnover(q.turnoverRaw)
          : formatUsdTurnover(q.turnoverRaw);

    const nextPrice = round(q.price, cfg.decimals);
    watchlistQuotes[itemId] = {
      ...prev,
      id: itemId,
      price: nextPrice,
      changePct: round(q.changePct, 2),
      changeVal: round(q.change, cfg.decimals),
      open: round(q.open, cfg.decimals),
      high: round(q.high, cfg.decimals),
      low: round(q.low, cfg.decimals),
      turnover: itemId.startsWith("idx-") ? undefined : turnover,
      spark: undefined,
      updatedAt: q.updatedAt,
      quoteSource: "腾讯财经",
    };
  }

  // 2. 东方财富批量行情（含日经225、韩国KOSPI、A股板块与两市涨跌家数）
  try {
    const emMap = await fetchEastmoneyBatch(Object.values(BOARD_EASTMONEY_SECIDS));

    const sh = emMap["1.000001"];
    const sz = emMap["0.399001"];
    if (sh && sz && [sh.f104, sh.f105, sh.f106, sz.f104, sz.f105, sz.f106]
      .every(n => n != null && Number.isSafeInteger(n) && n >= 0)) {
      const up = (sh.f104 ?? 0) + (sz.f104 ?? 0);
      const down = (sh.f105 ?? 0) + (sz.f105 ?? 0);
      const flat = (sh.f106 ?? 0) + (sz.f106 ?? 0);
      const totalAmount = positiveNumber(sh.f6) && positiveNumber(sz.f6) ? Number(sh.f6) + Number(sz.f6) : 0;
      const totalTurnover = totalAmount > 0 ? `${(totalAmount / 1e12).toFixed(2)} 万亿` : undefined;

      for (const aId of ["sse", "szse", "chinext", "csi300", "star50"]) {
        if (boardQuotes[aId]) {
          boardQuotes[aId] = {
            ...boardQuotes[aId],
            breadth: {
              ...boardQuotes[aId].breadth,
              up,
              flat,
              down,
              totalTurnover,
            },
          };
        }
      }
    }

    // 补充日韩指数与 A 股行业（及其他腾讯未覆盖的板块）。
    for (const [boardId, secid] of Object.entries(BOARD_EASTMONEY_SECIDS)) {
      const item = emMap[secid];
      if (!item || typeof item.f2 !== "number" || item.f2 <= 0 || !positiveNumber(item.f18)) continue;
      if (refreshedBoards.has(boardId)) {
        continue;
      }
      const prev = boardQuotes[boardId];
      refreshedBoards.add(boardId);
      boardQuotes[boardId] = {
        ...prev,
        id: boardId,
        price: round(item.f2, 2),
        prevClose: positiveNumber(item.f18),
        open: positiveNumber(item.f17),
        high: positiveNumber(item.f15),
        low: positiveNumber(item.f16),
        change: round(item.f2 - positiveNumber(item.f18), 2),
        changePct: round((item.f2 / Number(item.f18) - 1) * 100, 2),
        turnover: /^(0|1|2|90)\./.test(secid) ? formatCnyTurnoverFromWan(positiveNumber(item.f6) / 10_000) : undefined,
        amplitude: typeof item.f7 === "number" ? `${item.f7.toFixed(2)}%` : undefined,
        turnoverRate: typeof item.f8 === "number" ? `${item.f8.toFixed(2)}%` : undefined,
        updatedAt: item.f124 ? marketTimeFormatter(boardId === "n225" ? "Asia/Tokyo" :
          boardId === "ks11" ? "Asia/Seoul" : isUsSecid(secid) ? "America/New_York" : "Asia/Shanghai")(item.f124 * 1000, true) : "",
        quoteSource: "东方财富",
      };
    }

    // 同步日经225、韩国综合到自选表
    for (const [watchId, boardId] of [
      ["idx-n225", "n225"],
      ["idx-ks11", "ks11"],
    ] as const) {
      const b = boardQuotes[boardId];
      if (!b || !refreshWatchlist || !refreshedBoards.has(boardId)) continue;
      refreshedWatchlist.add(watchId);
      const prev = watchlistQuotes[watchId];
      watchlistQuotes[watchId] = {
        ...prev,
        id: watchId,
        price: b.price,
        changePct: b.changePct,
        changeVal: b.change,
        open: b.open,
        high: b.high,
        low: b.low,
        spark: undefined,
        updatedAt: b.updatedAt,
        quoteSource: b.quoteSource,
      };
    }
  } catch (err) {
    errors.push(`eastmoney: ${err instanceof Error ? err.message : String(err)}`);
  }

  // 东方财富和腾讯均未覆盖的美股宽基读取 Yahoo 指数本身的报价。
  const yahooTrends = new Map<string, TrendPoint[]>();
  for (const { id, yahoo, tencent } of ADDITIONAL_US_INDICES) {
    if (tencent) continue;
    yahooTrends.set(id, []);
    try {
      const chart = await fetchYahooChart(yahoo, "1d");
      yahooTrends.set(id, yahooBoardTrend(id, chart));
      const quote = yahooIndexQuote(id, chart);
      if (quote && quote.updatedAt >= (boardQuotes[id]?.updatedAt ?? "")) {
        boardQuotes[id] = { ...boardQuotes[id], ...quote };
        refreshedBoards.add(id);
      }
    } catch (error) {
      errors.push(`Yahoo quote ${id}: ${String(error)}`);
    }
  }

  // THS levels are on a different base from Eastmoney. Replace each feed atomically.
  const ths = await fetchThsFeeds().catch(error => {
    errors.push(`ths: ${String(error)}`);
    return undefined;
  });
  for (const { id } of THS_SECTORS) {
    if (boardQuotes[id]?.quoteSource !== THS_SOURCE) delete boardQuotes[id];
    const feed = ths?.[id];
    const old = boardQuotes[id];
    if (!feed || feed.quote.updatedAt < (old?.updatedAt ?? "")) {
      if (ths) errors.push(`ths ${id}: no current data`);
      continue;
    }
    const saved = old?.series?.["1d"];
    const merged = mergeThsFeed(feed, saved?.length ? { quote: { ...old, quoteSource: THS_SOURCE }, points: saved } : undefined);
    boardQuotes[id] = { ...merged.quote, series: { "1d": merged.points } };
    refreshedBoards.add(id);
  }

  // 拉取行情快照的同时保留每分钟原始数据，失败时继续展示上一份分时。
  const trendResults = await fetchInGroups(MARKET_BOARD_IDS.filter(id => !thsSector(id)), async (boardId) => {
    try {
      const points = yahooTrends.get(boardId) ?? await fetchBoardIntraday(boardId);
      const previousTime = trendTime(boardId, boardQuotes[boardId]?.series?.["1d"]);
      if (points.length && trendTime(boardId, points) >= previousTime) return { boardId, points };
      errors.push(`trends ${boardId}: no current data`);
    } catch (error) {
      errors.push(`trends ${boardId}: ${String(error)}`);
    }
    return null;
  });

  for (const result of trendResults) {
    if (result.status !== "fulfilled" || !result.value) continue;
    const { boardId, points } = result.value;
    const board = boardQuotes[boardId];
    if (board) {
      refreshedBoards.add(boardId);
      board.series = { ...board.series, "1d": retainVolumeCheck(points, board.series?.["1d"]) };
    }
    const watchId = boardId === "n225" ? "idx-n225" : boardId === "ks11" ? "idx-ks11" : null;
    if (refreshWatchlist && watchId && watchlistQuotes[watchId]) {
      watchlistQuotes[watchId].spark = points.slice(-8).map((point) => point.value);
    }
  }

  return {
    boards: { updatedAt: refreshedBoards.size ? updatedAt : prevBoards?.updatedAt ?? "", quotes: boardQuotes },
    watchlist: { updatedAt: refreshedWatchlist.size ? updatedAt : prevWatchlist?.updatedAt ?? "", quotes: watchlistQuotes },
    fetchedCount: refreshedBoards.size + refreshedWatchlist.size,
    errors,
  };
}

export const GLOBAL_SECTOR_TICKERS: Record<string, string[]> = {
  "s-ai-compute": ["usNVDA", "usAMD"],
  "s-cpo": ["usCOHR", "usLITE"],
  "s-semi": ["usTSM", "usAVGO"],
  "s-memory": ["usMU", "usWDC"],
  "s-dc": ["usEQIX", "usDLR"],
  "s-cloud": ["usMSFT", "usAMZN", "usORCL"],
  "s-space": ["usRKLB", "usASTS"],
  "s-sat": ["usIRDM", "usGSAT"],
  "s-robot": ["usISRG", "usSYM"],
  "s-auto-drive": ["usTSLA", "usMBLY"],
  "s-nuclear": ["usSMR", "usCEG"],
  "s-grid": ["usVRT", "usETN"],
  "s-defense": ["usLMT", "usRTX"],
  "s-new-energy": ["usENPH", "usNEE"],
  "s-pv": ["usFSLR", "usSEDG"],
  "s-lithium": ["usALB", "usSQM"],
  "s-oil": ["usXOM", "usCVX"],
  "s-gas": ["usEQT", "usLNG"],
  "s-copper": ["usFCX", "usSCCO"],
  "s-gold": ["usNEM", "usGLD"],
  "s-bank": ["usJPM", "usBAC"],
  "s-biomed": ["usLLY", "usNVO"],
  "s-consumer": ["usWMT", "usCOST"],
  "s-rare-earth": ["usMP"],
  "s-innov-drug": ["usMRNA", "usBIIB"],
  "s-quantum": ["usIONQ", "usRGTI"],
  "s-solid-bat": ["usQS"],
  "s-ce": ["usAAPL", "usSONY"],
  "s-low-alt": ["usJOBY", "usACHR"],
  "s-med-dev": ["usABT", "usMDT"],
};

export async function fetchSectorsAndHistory(
  prevHistory: MarketHistorySnapshot | null,
  _prevRegions: MarketRegionsSnapshot | null,
  prevGlobalSectors: MarketGlobalSectorsSnapshot | null,
  historyGroup: 0 | 1,
): Promise<{
  history: MarketHistorySnapshot;
  regions: MarketRegionsSnapshot;
  globalSectors: MarketGlobalSectorsSnapshot;
  fetchedCount: number;
  errors: string[];
}> {
  const updatedAt = formatBeijingTimestamp();
  const errors: string[] = [];

  // 1. 腾讯批量拉取所有全球及日韩代理标的（3 次请求覆盖全部 70+ 支美股/ADR）
  const allTickers = Array.from(
    new Set([
      ...Object.values(GLOBAL_SECTOR_TICKERS).flat(),
    ])
  );
  const quoteMap: Record<string, TencentQuote> = {};
  for (let i = 0; i < allTickers.length; i += 28) {
    try {
      Object.assign(quoteMap, await fetchTencentBatch(allTickers.slice(i, i + 28)));
    } catch (err) {
      errors.push(`tencent-sectors: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const avgPct = (tickers: string[]): number | null => {
    const dates = tickers.map(t => quoteMap[t]?.updatedAt?.slice(0, 10));
    if (!dates[0] || new Set(dates).size !== 1) return null;
    const vals = tickers
      .map((t) => quoteMap[t]?.changePct)
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    if (vals.length !== tickers.length) return null;
    return round(vals.reduce((a, b) => a + b, 0) / vals.length, 2);
  };

  const sectors: Record<string, GlobalSectorPatch> = { ...(prevGlobalSectors?.sectors ?? {}) };
  let hits = 0;
  for (const [sectorId, tickers] of Object.entries(GLOBAL_SECTOR_TICKERS)) {
    const pct = avgPct(tickers);
    if (pct !== null) {
      sectors[sectorId] = { id: sectorId, changePct: pct };
      hits += 1;
    }
  }

  const regions: MarketRegionsSnapshot = {
    updatedAt,
    koreaIndices: {},
    koreaSectors: {},
    japanIndices: {},
    japanSectors: {},
  };

  // 只使用对应指数本身的报价。
  try {
    const emAsia = await fetchEastmoneyBatch(["100.KS11", "100.N225", "100.TPX"]);
    if (positiveNumber(emAsia["100.KS11"]?.f2) && Number.isFinite(emAsia["100.KS11"]?.f3)) {
      regions.koreaIndices["kr-kospi"] = {
        id: "kr-kospi",
        changePct: round(emAsia["100.KS11"].f3!, 2),
        pointValue: emAsia["100.KS11"].f2!.toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }),
      };
      hits += 1;
    }
    if (positiveNumber(emAsia["100.N225"]?.f2) && Number.isFinite(emAsia["100.N225"]?.f3)) {
      regions.japanIndices["jp-n225"] = {
        id: "jp-n225",
        changePct: round(emAsia["100.N225"].f3!, 2),
        pointValue: emAsia["100.N225"].f2!.toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }),
      };
      hits += 1;
    }
    if (positiveNumber(emAsia["100.TPX"]?.f2) && Number.isFinite(emAsia["100.TPX"]?.f3)) {
      regions.japanIndices["jp-topix"] = {
        id: "jp-topix",
        changePct: round(emAsia["100.TPX"].f3!, 2),
        pointValue: emAsia["100.TPX"].f2!.toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }),
      };
      hits += 1;
    }
  } catch (err) {
    errors.push(`em-asia: ${err instanceof Error ? err.message : String(err)}`);
  }

  // 分两组交替更新历史曲线，将上游请求数分摊到两次定时任务。
  const series = { ...prevHistory?.series };
  for (const { id } of THS_SECTORS) {
    const old = series[id];
    if (old && [old.daily, old.fiveDay].some(rows => rows?.some(p => p.provider !== "ths"))) delete series[id];
  }
  const historyBoards = MARKET_BOARD_IDS.filter((_, index) => index % 2 === historyGroup);
  const results = await fetchInGroups(historyBoards, async (boardId) => {
    const [daily, fiveDay] = await Promise.allSettled([
      fetchBoardDailyCandles(boardId).then((points) => ({ points, observedAt: new Date().toISOString() })),
      fetchBoardFiveDay(boardId),
    ]);
    return { boardId, daily, fiveDay };
  }, 3);
  let historyUpdated = false;
  for (const result of results) {
    if (result.status !== "fulfilled") continue;
    const { boardId, daily, fiveDay } = result.value;
    const next = { ...series[boardId] };
    const dailyPoints = daily.status === "fulfilled" ? daily.value.points : [];
    if (daily.status === "fulfilled" &&
        dailyPoints.length >= Math.max(1, Math.min(next.daily?.length ?? 0, 120)) &&
        (dailyPoints.at(-1)?.time ?? "") >= (next.daily?.at(-1)?.time ?? "")) {
      next.daily = dailyPoints;
      next.dailyObservedAt = daily.value.observedAt;
      historyUpdated = true;
      hits += 1;
    } else {
      errors.push(`history ${boardId} daily: ${daily.status === "rejected" ? String(daily.reason) : "no current data"}`);
    }
    if (fiveDay.status === "fulfilled" && fiveDay.value.length > 0 &&
        (fiveDay.value.at(-1)?.time ?? "") >= (next.fiveDay?.at(-1)?.time ?? "")) {
      next.fiveDay = fiveDay.value;
      historyUpdated = true;
      hits += 1;
    } else {
      errors.push(`history ${boardId} fiveDay: ${fiveDay.status === "rejected" ? String(fiveDay.reason) : "no current data"}`);
    }
    series[boardId] = next;
  }

  return {
    history: { updatedAt: historyUpdated ? updatedAt : prevHistory?.updatedAt ?? "", series },
    regions,
    globalSectors: { updatedAt, sectors },
    fetchedCount: hits,
    errors,
  };
}
