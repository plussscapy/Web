import { fetchThsFeeds, mergeThsFeed, type ThsFeed } from "../../crawler/src/market-ths";
import { refreshMarketSnapshot } from "./market-refresh";
import {
  BOARD_EASTMONEY_SECIDS,
  BOARD_TENCENT_MAP,
  GLOBAL_SECTOR_TICKERS,
  MARKET_BOARD_IDS,
  WATCHLIST_TENCENT_MAP,
  fetchEastmoneyBatch,
  fetchTencentBatch,
  fetchRussellQuote,
  formatCnyTurnoverFromWan,
  formatHkdTurnover,
  formatUsdTurnover,
  marketTimeFormatter,
  isUsSecid,
  positiveNumber,
  type EastmoneyItem,
  type TencentQuote,
} from "../../crawler/src/market-sources";

export interface MarketQuote {
  price: number;
  prevClose: number;
  open: number;
  high: number;
  low: number;
  change: number;
  changePct: number;
  turnover?: string;
  turnoverRate?: string;
  amplitude?: string;
  updatedAt?: string;
  quoteSource: string;
}

interface Breadth {
  updatedAt: string;
  up: number;
  down: number;
  flat: number;
  totalTurnover?: string;
}

interface SectorQuote {
  changePct: number;
  updatedAt: string;
}

export interface LiveQuotes {
  boards: Record<string, MarketQuote>;
  watchlist: Record<string, MarketQuote>;
  regions: Record<string, MarketQuote>;
  sectors: Record<string, SectorQuote>;
  breadth: Record<string, Breadth>;
  updatedAt: string;
}

export const UPSTREAM_TIMEOUT_MS = 1_800;
const beijingTime = marketTimeFormatter("Asia/Shanghai");
const tokyoTime = marketTimeFormatter("Asia/Tokyo");
const seoulTime = marketTimeFormatter("Asia/Seoul");
const FOLLOWED_MARKET_BREADTH = ["sse", "szse", "chinext", "csi300", "star50", "csidiv"];
const TENCENT_SYMBOLS = [...new Set([
  ...Object.values(BOARD_TENCENT_MAP).map(({ tencent }) => tencent),
  ...Object.values(WATCHLIST_TENCENT_MAP).map(({ tencent }) => tencent),
  ...Object.values(GLOBAL_SECTOR_TICKERS).flat(),
])];

function signedPercent(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? `${value.toFixed(2)}%` : undefined;
}

export function tencentMarketQuote(
  quote: TencentQuote,
  venue: "cn" | "hk" | "us",
  index = false,
): MarketQuote {
  // Field 37 has different units by market, and index values for US/HK
  // are not comparable with ordinary equity traded amounts.
  const turnover = venue === "cn" ? formatCnyTurnoverFromWan(quote.turnoverRaw) :
    index ? undefined : venue === "hk" ? formatHkdTurnover(quote.turnoverRaw) : formatUsdTurnover(quote.turnoverRaw);
  return {
    price: quote.price, prevClose: quote.prevClose, open: quote.open, high: quote.high, low: quote.low,
    change: quote.change, changePct: quote.changePct, turnover,
    turnoverRate: signedPercent(quote.turnoverRate), amplitude: signedPercent(quote.amplitude),
    updatedAt: quote.updatedAt, quoteSource: "腾讯财经",
  };
}

function eastmoneyMarketQuote(secid: string, quote?: EastmoneyItem): MarketQuote | undefined {
  if (!quote) return;
  const price = positiveNumber(quote.f2);
  const prevClose = positiveNumber(quote.f18);
  if (!price || !prevClose) return;
  const toLocalTime = secid === "100.KS11" ? seoulTime :
    secid === "100.N225" || secid === "100.TPX" ? tokyoTime :
    isUsSecid(secid) ? marketTimeFormatter("America/New_York") : beijingTime;
  return {
    price, prevClose,
    open: positiveNumber(quote.f17), high: positiveNumber(quote.f15), low: positiveNumber(quote.f16),
    change: price - prevClose,
    changePct: Number.isFinite(quote.f3) ? quote.f3! : (price / prevClose - 1) * 100,
    turnover: /^[012]\./.test(secid) || secid.startsWith("90.")
      ? formatCnyTurnoverFromWan(positiveNumber(quote.f6) / 10_000) : undefined,
    amplitude: signedPercent(quote.f7), turnoverRate: signedPercent(quote.f8),
    updatedAt: positiveNumber(quote.f124) ? toLocalTime(Number(quote.f124) * 1000, true) : undefined,
    quoteSource: "东方财富",
  };
}

const NAVER_INDEX_CONFIG = {
  KOSPI: { local: seoulTime },
  KOSDAQ: { local: seoulTime },
  ".N225": { local: tokyoTime },
  ".TOPX": { local: tokyoTime },
};

export async function fetchNaverIndex(symbol: keyof typeof NAVER_INDEX_CONFIG): Promise<MarketQuote | undefined> {
  const korea = symbol === "KOSPI" || symbol === "KOSDAQ";
  const url = korea ? `https://polling.finance.naver.com/api/realtime/domestic/index/${symbol}`
    : `https://api.stock.naver.com/index/${symbol}/basic`;
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0", Referer: "https://finance.naver.com/" },
    cache: "no-store", signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
  if (!res.ok) return;
  const payload = await res.json();
  const data = korea ? payload.datas?.find((item: { itemCode?: string }) => item.itemCode === symbol) : payload;
  if (!data || (!korea && (data.reutersCode !== symbol || data.stockEndType !== "index"))) return;

  const price = positiveNumber(data.closePriceRaw);
  const change = data.compareToPreviousClosePriceRaw;
  const changePct = data.fluctuationsRatioRaw;
  if (!price || typeof change !== "string" || !change.trim() ||
      typeof changePct !== "string" || !changePct.trim() || !Number.isFinite(Number(change)) ||
      !Number.isFinite(Number(changePct)) || price - Number(change) <= 0) return;
  const time = Date.parse(data.localTradedAt);
  return {
    price, prevClose: price - Number(change), change: Number(change), changePct: Number(changePct),
    open: positiveNumber(data.openPriceRaw), high: positiveNumber(data.highPriceRaw), low: positiveNumber(data.lowPriceRaw),
    updatedAt: Number.isFinite(time) ? NAVER_INDEX_CONFIG[symbol].local(time, true) : undefined,
    quoteSource: "Naver Finance",
  };
}

function getBreadth(quote?: EastmoneyItem): Breadth | undefined {
  if (!quote) return;
  const [up, down, flat] = [quote.f104, quote.f105, quote.f106];
  if (typeof up !== "number" || typeof down !== "number" || typeof flat !== "number" ||
      ![up, down, flat].every((n) => Number.isInteger(n) && n >= 0) || up + down + flat === 0) return;
  if (!positiveNumber(quote.f124)) return;
  return { updatedAt: beijingTime(Number(quote.f124) * 1000, true), up, down, flat, totalTurnover: formatCnyTurnoverFromWan(positiveNumber(quote.f6) / 10_000) };
}

// The THS batch contains both the latest price and every minute of the session.
export async function loadThsFeeds() {
  const result = await refreshMarketSnapshot<Record<string, ThsFeed>>("market_ths", async previous => {
    const feeds = await fetchThsFeeds(undefined, UPSTREAM_TIMEOUT_MS);
    if (!Object.keys(feeds).length) return;
    const next = { ...previous };
    for (const [id, feed] of Object.entries(feeds)) {
      next[id] = mergeThsFeed(feed, next[id]);
    }
    return next;
  }, 30_000);
  return result.data;
}

export async function fetchLiveQuotes(previous?: LiveQuotes): Promise<LiveQuotes | undefined> {
  const [ths, tencent, eastmoney, nikkei, kospi, russell] = await Promise.all([
    loadThsFeeds(),
    fetchTencentBatch(TENCENT_SYMBOLS, UPSTREAM_TIMEOUT_MS).catch(() => ({} as Record<string, TencentQuote>)),
    fetchEastmoneyBatch(Object.values(BOARD_EASTMONEY_SECIDS), UPSTREAM_TIMEOUT_MS)
      .catch(() => ({} as Record<string, EastmoneyItem>)),
    fetchNaverIndex(".N225").catch(() => undefined),
    fetchNaverIndex("KOSPI").catch(() => undefined),
    fetchRussellQuote(UPSTREAM_TIMEOUT_MS).catch(() => undefined),
  ]);
  if (!Object.keys(tencent).length && !Object.keys(eastmoney).length && !nikkei && !kospi && !russell && !ths) return;
  const boards = { ...previous?.boards };
  const watchlist = { ...previous?.watchlist };
  const regions = { ...previous?.regions };
  const sectors = { ...previous?.sectors };
  const breadth = { ...previous?.breadth };
  const put = (target: Record<string, MarketQuote>, id: string, quote?: MarketQuote) => {
    if (!quote) return;
    const saved = target[id];
    if (!saved?.updatedAt || (quote.updatedAt && quote.updatedAt >= saved.updatedAt)) target[id] = quote;
  };

  for (const id of MARKET_BOARD_IDS) {
    const secid = BOARD_EASTMONEY_SECIDS[id];
    const cfg = BOARD_TENCENT_MAP[id];
    const quote = cfg && tencent[cfg.tencent];
    const live = quote ? tencentMarketQuote(quote, cfg.marketType, true)
      : secid ? eastmoneyMarketQuote(secid, eastmoney[secid]) : ths?.[id]?.quote;
    put(boards, id, live);
    if (secid?.startsWith("90.")) {
      const counts = getBreadth(eastmoney[secid]);
      if (counts) breadth[id] = counts;
    }
  }

  const sh = getBreadth(eastmoney["1.000001"]);
  const sz = getBreadth(eastmoney["0.399001"]);
  if (sh && sz && sh.updatedAt.slice(0, 10) === sz.updatedAt.slice(0, 10)) {
    const counts = {
      updatedAt: sh.updatedAt < sz.updatedAt ? sh.updatedAt : sz.updatedAt,
      up: sh.up + sz.up, down: sh.down + sz.down, flat: sh.flat + sz.flat,
      totalTurnover: sh.totalTurnover && sz.totalTurnover ? formatCnyTurnoverFromWan((positiveNumber(eastmoney["1.000001"]?.f6) + positiveNumber(eastmoney["0.399001"]?.f6)) / 10_000) : undefined,
    };
    for (const id of FOLLOWED_MARKET_BREADTH) breadth[id] = counts;
  }

  for (const [id, cfg] of Object.entries(WATCHLIST_TENCENT_MAP)) {
    const quote = tencent[cfg.tencent];
    if (quote) put(watchlist, id, tencentMarketQuote(quote, cfg.marketType, id.startsWith("idx-")));
  }
  if (russell) put(boards, "rut", { ...russell, quoteSource: "Yahoo Finance" });
  put(boards, "n225", nikkei);
  put(boards, "ks11", kospi);
  put(watchlist, "idx-ks11", boards.ks11);
  put(watchlist, "idx-n225", boards.n225);
  put(regions, "kr-kospi", boards.ks11);
  put(regions, "jp-n225", boards.n225);

  for (const [id, symbols] of Object.entries(GLOBAL_SECTOR_TICKERS)) {
    const quotes = symbols.map((symbol) => tencent[symbol]);
    if (!quotes.every((q) => q?.updatedAt) || new Set(quotes.map((q) => q.updatedAt!.slice(0, 10))).size !== 1) continue;
    const updatedAt = quotes.map((q) => q.updatedAt!).sort()[0];
    if (sectors[id] && updatedAt < sectors[id].updatedAt) continue;
    sectors[id] = { changePct: quotes.reduce((sum, q) => sum + q.changePct, 0) / symbols.length, updatedAt };
  }
  return { boards, watchlist, regions, sectors, breadth, updatedAt: beijingTime(Date.now(), true) };
}
