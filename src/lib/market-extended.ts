import { marketTimeFormatter, YAHOO_HEADERS } from "../../crawler/src/market-sources";
import type { TrendPoint } from "./market-data";
import type { UsExtendedMarket, UsExtendedSession, UsExtendedSymbol } from "./market-extended-contract";
import { refreshMarketSnapshot } from "./market-refresh";
import { UPSTREAM_TIMEOUT_MS } from "./market-quotes";

interface TradingPeriod {
  start: number;
  end: number;
}

type Session = "pre" | "regular" | "post";

interface YahooChart {
  meta?: {
    symbol?: string;
    instrumentType?: string;
    currency?: string;
    exchangeTimezoneName?: string;
    currentTradingPeriod?: Partial<Record<Session, TradingPeriod>>;
    tradingPeriods?: Partial<Record<Session, TradingPeriod[][]>>;
  };
  timestamp?: number[];
  indicators?: { quote?: Array<{
    close?: (number | null)[];
  }> };
}

const NEW_YORK = "America/New_York";
const marketTime = marketTimeFormatter(NEW_YORK);

function timeOf(epoch: number): string {
  return marketTime(epoch * 1_000);
}

function validPeriod(period?: TradingPeriod): period is TradingPeriod {
  return !!period && Number.isFinite(period.start) && Number.isFinite(period.end)
    && period.start > 0 && period.start < period.end;
}

export function parseUsExtendedMarket(
  symbol: UsExtendedSymbol,
  chart: YahooChart | undefined,
  now: number,
): UsExtendedMarket | undefined {
  const meta = chart?.meta;
  const quote = chart?.indicators?.quote?.[0];
  if (meta?.symbol !== symbol || meta.instrumentType !== "ETF" || meta.currency !== "USD"
      || meta.exchangeTimezoneName !== NEW_YORK || !quote?.close || !chart?.timestamp) return;

  const periodsFor = (session: Session) => [
    ...(meta.tradingPeriods?.[session] ?? []).flat(),
    meta.currentTradingPeriod?.[session],
  ].filter(validPeriod);
  const prePeriods = periodsFor("pre");
  const regularPeriods = periodsFor("regular");
  const postPeriods = periodsFor("post");
  const latestStarted = [...prePeriods, ...regularPeriods]
    .filter(({ start }) => start * 1_000 <= now)
    .reduce<TradingPeriod | undefined>((latest, period) => (
      !latest || period.start > latest.start ? period : latest
    ), undefined);
  if (!latestStarted) return;
  const date = timeOf(latestStarted.start).slice(0, 10);
  const sameDay = ({ start }: TradingPeriod) => timeOf(start).startsWith(date);
  const pre = prePeriods.find(sameDay);
  const post = postPeriods.find(sameDay);
  if (!pre || !post) return;

  const byMinute = { pre: new Map<string, TrendPoint>(), post: new Map<string, TrendPoint>() };
  chart.timestamp.forEach((epoch, index) => {
    const value = quote.close?.[index];
    if (!Number.isFinite(epoch) || epoch * 1_000 > now || typeof value !== "number"
        || !Number.isFinite(value) || value <= 0) return;
    const inPre = epoch >= pre.start && epoch < pre.end;
    // The exact closing timestamp can include the regular-session closing auction.
    const inPost = epoch > post.start && epoch < post.end;
    if (!inPre && !inPost) return;
    const session = inPre ? "pre" : "post";
    const time = timeOf(epoch);
    byMinute[session].set(time, { time, label: time.slice(11), value, provider: "yahoo" });
  });
  const toSession = (session: "pre" | "post", { start, end }: TradingPeriod): UsExtendedSession => ({
    date,
    hours: `${timeOf(start).slice(11)}–${timeOf(end).slice(11)}`,
    points: [...byMinute[session].values()].sort((a, b) => a.label.localeCompare(b.label)),
  });
  return {
    symbol, source: "Yahoo Finance", timeZoneLabel: "美东时间",
    sessions: { pre: toSession("pre", pre), post: toSession("post", post) },
  };
}

export async function loadUsExtendedMarket(symbol: UsExtendedSymbol) {
  const snapshot = await refreshMarketSnapshot<UsExtendedMarket>(`market_us_extended:${symbol}`, async () => {
    const query = "range=1d&interval=1m&includePrePost=true";
    const response = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?${query}`, {
      headers: YAHOO_HEADERS,
      cache: "no-store",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if (!response.ok) return;
    const data = (await response.json()) as { chart?: { result?: YahooChart[] } };
    return parseUsExtendedMarket(symbol, data.chart?.result?.[0], Date.now());
  });
  if (snapshot.observedAt && Date.now() - snapshot.observedAt <= 30_000) return snapshot.data;
}
