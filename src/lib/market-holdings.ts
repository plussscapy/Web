import { cleanMinutes, validVolume } from "../../crawler/src/market-volume";
import { BROWSER_UA, YAHOO_HEADERS, WATCHLIST_TENCENT_MAP, fetchEastmoneyTrends, fetchTencentBatch, fetchTencentTrend, marketTimeFormatter } from "../../crawler/src/market-sources";
import { refreshMarketSnapshot } from "@/lib/market-refresh";
import { ALL_WATCHLIST_CATALOG, type TrendPoint } from "@/lib/market-data";
import { UPSTREAM_TIMEOUT_MS, tencentMarketQuote, type MarketQuote } from "@/lib/market-quotes";
import { filterBoardIntraday } from "@/lib/market-sessions";

type Venue = "cn" | "hk" | "us";
interface YahooInstrument {
  symbol: string;
  timeZone: string;
  timeZoneLabel: string;
}

interface Holding {
  id: string;
  code: string;
  name: string;
  weight?: number;
  venue?: Venue;
  secid?: string;
  symbol?: string;
  yahoo?: YahooInstrument;
}

interface Disclosure {
  date: string;
  source: string;
  holdings: Holding[];
  sourceUrl?: string;
}

export interface InstrumentTrend {
  points: TrendPoint[];
  timeZoneLabel: string;
}

export interface EtfHoldingsResult extends Disclosure {
  quotes: Record<string, MarketQuote>;
  trend?: InstrumentTrend;
  trendId?: string;
}

interface FundStock {
  GPDM?: string;
  GPJC?: string;
  TEXCH?: string;
  NEWTEXCH?: string;
  JZBL?: string;
}

export function isEtfCode(code: string): boolean {
  return ALL_WATCHLIST_CATALOG.some((item) => item.id === `etf-${code}`);
}

function parseHolding(stock: FundStock): Holding[] {
  const code = stock.GPDM?.trim();
  const name = stock.GPJC?.trim();
  if (!code || !name) return [];
  const market = stock.NEWTEXCH;
  const pct = stock.JZBL?.trim() ? Number(stock.JZBL) : NaN;
  const holding = { id: `${market || stock.TEXCH || "unknown"}:${code}`, code, name, weight: Number.isFinite(pct) ? pct : undefined };
  if ((market === "0" || market === "1") && /^\d{6}$/.test(code)) {
    return [{ ...holding, venue: "cn", secid: `${market}.${code}`, symbol: (market === "1" ? "sh" : "sz") + code }];
  }
  if (market === "116" && /^\d{5}$/.test(code)) {
    return [{ ...holding, venue: "hk", secid: `116.${code}`, symbol: "hk" + code }];
  }
  if ((market === "105" || market === "106" || market === "107") && /^[A-Z][A-Z0-9.-]{0,10}$/.test(code)) {
    return [{ ...holding, venue: "us", secid: `${market}.${code}`, symbol: "us" + code }];
  }
  return [holding];
}

const APAC_HOLDINGS_URL = "https://stockanalysis.com/quote/sgx/LCU/holdings/";
const APAC_MARKETS: Record<string, { suffix: string; timeZone: string; timeZoneLabel: string }> = {
  TPE: { suffix: ".TW", timeZone: "Asia/Taipei", timeZoneLabel: "台北时间" },
  KRX: { suffix: ".KS", timeZone: "Asia/Seoul", timeZoneLabel: "首尔时间" },
  HKG: { suffix: ".HK", timeZone: "Asia/Hong_Kong", timeZoneLabel: "香港时间" },
  TYO: { suffix: ".T", timeZone: "Asia/Tokyo", timeZoneLabel: "东京时间" },
  ASX: { suffix: ".AX", timeZone: "Australia/Sydney", timeZoneLabel: "悉尼时间" },
};

async function fetchApacHoldings(): Promise<Disclosure | undefined> {
  // The 159687 product prospectus identifies SGX:LCU as its underlying ETF.
  const response = await fetch(APAC_HOLDINGS_URL, {
    headers: { "User-Agent": BROWSER_UA }, cache: "no-store", signal: AbortSignal.timeout(2_500),
  });
  if (!response.ok) return;
  const html = await response.text();
  if (!html.includes("CSOP FTSE Asia Pacific Select Index ETF")) return;
  const dateLabel = html.match(/>Updated<\/span>\s*([A-Z][a-z]{2} \d{1,2}, \d{4})</)?.[1];
  const epoch = dateLabel ? Date.parse(`${dateLabel} UTC`) : NaN;
  const table = html.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/)?.[1];
  if (!Number.isFinite(epoch) || !table) return;
  const holdings: Holding[] = [];
  for (const [, row] of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)) {
    const cells = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((match) =>
      match[1].replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").trim(),
    );
    const [rank, id, name, pct] = cells;
    if (Number(rank) !== holdings.length + 1 || !name || !/^\d+(?:\.\d+)?%$/.test(pct)) break;
    const [exchange, code] = id.split(":");
    const market = APAC_MARKETS[exchange];
    const yahoo = market && /^[0-9A-Z]{3,6}$/.test(code)
      ? { symbol: code + market.suffix, timeZone: market.timeZone, timeZoneLabel: market.timeZoneLabel }
      : undefined;
    holdings.push({ id, code: code ?? id, name, weight: Number(pct.slice(0, -1)), yahoo });
    if (holdings.length === 5) break;
  }
  if (!holdings.length) return;
  return {
    date: new Date(epoch).toISOString().slice(0, 10),
    source: "标的 ETF（SGX:LCU）穿透持仓 · Stock Analysis / Finnhub",
    sourceUrl: APAC_HOLDINGS_URL,
    holdings,
  };
}

async function fetchDisclosure(code: string): Promise<Disclosure | undefined> {
  if (code === "159687") return fetchApacHoldings();
  const response = await fetch(`https://fundmobapi.eastmoney.com/FundMNewApi/FundMNInverstPosition?FCODE=${code}&deviceid=Wap&plat=WAP&product=EFund&version=2.0.0`, {
    headers: { "User-Agent": BROWSER_UA }, cache: "no-store", signal: AbortSignal.timeout(2_500),
  });
  if (!response.ok) return;
  const json = (await response.json()) as {
    Success?: boolean;
    Expansion?: string;
    Datas?: { fundStocks?: FundStock[] };
  };
  const date = json.Expansion;
  if (!json.Success || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Array.isArray(json.Datas?.fundStocks)) return;
  return {
    date, source: "天天基金",
    holdings: json.Datas.fundStocks.flatMap(parseHolding).slice(0, 10),
  };
}

const TIME_ZONE_LABELS: Record<Venue, string> = { cn: "北京时间", hk: "香港时间", us: "美东时间" };
function usInstrument(symbol: string): YahooInstrument {
  return { symbol: symbol.slice(2).replace(".", "-"), timeZone: "America/New_York", timeZoneLabel: "美东时间" };
}

async function fetchYahooInstrument(instrument: YahooInstrument, interval: "1m" | "1d") {
  const response = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(instrument.symbol)}?range=1d&interval=${interval}`, {
    headers: YAHOO_HEADERS, cache: "no-store", signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
  if (!response.ok) return;
  const result = (await response.json()).chart?.result?.[0];
  if (result?.meta?.symbol === instrument.symbol && result.meta.exchangeTimezoneName === instrument.timeZone) return result;
}

async function fetchYahooTrend(instrument: YahooInstrument): Promise<TrendPoint[]> {
  const result = await fetchYahooInstrument(instrument, "1m");
  const quote = result?.indicators?.quote?.[0];
  if (!quote) return [];
  const toTime = marketTimeFormatter(instrument.timeZone);
  return (result.timestamp as number[] ?? []).flatMap((epoch, index) => {
    const value = quote.close?.[index];
    if (!Number.isFinite(epoch) || typeof value !== "number" || !Number.isFinite(value) || value <= 0) return [];
    const time = toTime(epoch * 1000);
    const volume = quote.volume?.[index];
    return [{ time, label: time.slice(11), value, volume: validVolume(volume), provider: "yahoo" as const }];
  });
}

async function fetchYahooHoldingQuote(instrument: YahooInstrument): Promise<MarketQuote | undefined> {
  const result = await fetchYahooInstrument(instrument, "1d");
  const meta = result?.meta;
  const price = Number(meta?.regularMarketPrice);
  const prevClose = Number(meta?.previousClose ?? meta?.chartPreviousClose);
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(prevClose) || prevClose <= 0) return;
  const quote = result.indicators?.quote?.[0];
  const epoch = Number(meta.regularMarketTime);
  return {
    price, prevClose, change: price - prevClose, changePct: (price / prevClose - 1) * 100,
    open: Number(quote?.open?.[0]) || 0, high: Number(meta.regularMarketDayHigh) || 0, low: Number(meta.regularMarketDayLow) || 0,
    updatedAt: Number.isFinite(epoch) && epoch > 0 ? marketTimeFormatter(instrument.timeZone)(epoch * 1000, true) : undefined,
    quoteSource: "Yahoo Finance",
  };
}

export async function loadInstrumentTrend(
  secid: string, venue?: Venue, yahoo?: YahooInstrument, symbol?: string,
): Promise<InstrumentTrend> {
  const key = yahoo ? `yahoo:${yahoo.symbol}` : secid;
  const trend = await refreshMarketSnapshot<TrendPoint[]>(`market_instrument:${key}`, async (previous) => {
    // Yahoo provides epoch timestamps for US stocks, avoiding assumptions about the input time zone.
    const [primary, fallback] = await Promise.all([
      yahoo ? fetchYahooTrend(yahoo).catch(() => []) : fetchEastmoneyTrends(secid, 1, UPSTREAM_TIMEOUT_MS).catch(() => []),
      symbol && !yahoo ? fetchTencentTrend(symbol, UPSTREAM_TIMEOUT_MS).catch(() => []) : [],
    ]);
    const raw = (primary.at(-1)?.time ?? "") >= (fallback.at(-1)?.time ?? "") ? primary : fallback;
    const points = cleanMinutes(filterBoardIntraday({ id: "", market: venue === "cn" ? "A股" : venue === "us" ? "美股" : "港股" }, raw));
    const latest = points.at(-1)?.time;
    return latest && latest >= (previous?.at(-1)?.time ?? "") ? points : undefined;
  });
  return { points: trend.data ?? [], timeZoneLabel: yahoo?.timeZoneLabel ?? (venue ? TIME_ZONE_LABELS[venue] : "") };
}

export async function loadWatchlistInstrument(id: string): Promise<InstrumentTrend | null> {
  const cfg = WATCHLIST_TENCENT_MAP[id];
  if (!cfg || id.startsWith("idx-")) return null;
  const { tencent: symbol, marketType: venue } = cfg;
  const code = symbol.slice(2);
  const secid = venue === "hk" ? `116.${code}` : symbol.startsWith("sh") ? `1.${code}` : `0.${code}`;
  const yahoo = venue === "us" ? usInstrument(symbol) : undefined;
  return loadInstrumentTrend(yahoo ? `yahoo:${yahoo.symbol}` : secid, venue, yahoo, symbol);
}

export async function loadEtfHoldings(code: string, holdingId: string | null): Promise<EtfHoldingsResult | null> {
  const { data } = await refreshMarketSnapshot(`market_etf_disclosure_v2:${code}`, async (previous?: Disclosure) => {
    const disclosure = await fetchDisclosure(code);
    return disclosure && disclosure.date >= (previous?.date ?? "") ? disclosure : undefined;
  }, 3_600_000);
  if (!data) return null;

  const active = data.holdings.find((holding) => holding.id === holdingId) ?? data.holdings[0];
  const [snapshot, trend] = await Promise.all([
    refreshMarketSnapshot<Record<string, MarketQuote>>(`market_etf_quotes_v2:${code}`, async (previous) => {
      const symbols = data.holdings.flatMap(({ symbol }) => symbol ? [symbol] : []);
      const [quotes, foreign] = await Promise.all([
        fetchTencentBatch(symbols, UPSTREAM_TIMEOUT_MS),
        Promise.all(data.holdings.flatMap(({ id, yahoo }) => yahoo ? [
          fetchYahooHoldingQuote(yahoo).then((quote) => ({ id, quote })).catch(() => ({ id, quote: undefined })),
        ] : [])),
      ]);
      const candidates = [...foreign, ...data.holdings.flatMap(({ id, symbol, venue }) => {
        const quote = symbol && quotes[symbol];
        return quote && venue ? [{ id, quote: tencentMarketQuote(quote, venue) }] : [];
      })];
      const next = { ...previous };
      for (const { id, quote } of candidates) {
        if (quote && (!next[id]?.updatedAt || (quote.updatedAt && quote.updatedAt >= next[id].updatedAt!))) next[id] = quote;
      }
      return candidates.some(({ quote }) => !!quote) ? next : undefined;
    }),
    active?.yahoo ? loadInstrumentTrend(`yahoo:${active.yahoo.symbol}`, undefined, active.yahoo)
      : active?.secid && active.venue
        ? loadInstrumentTrend(active.secid, active.venue, active.venue === "us" && active.symbol ? usInstrument(active.symbol) : undefined, active.symbol)
        : undefined,
  ]);
  return { ...data, quotes: snapshot.data ?? {}, trend, trendId: active?.id };
}
