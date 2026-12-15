import { fetchFundDisclosure, type Disclosure } from "./fund-disclosure";
import { fetchTencentBatch } from "../../crawler/src/market-sources";
import { validSymbol } from "./instruments";
import type { TrendPoint } from "./market-data";
import type { TencentQuote } from "../../crawler/src/market-sources";

export interface InstrumentPrice {
  symbol: string;
  name?: string;
  price: number;
  prevClose?: number;
  updatedAt: string;
  source: "腾讯行情" | "天天基金净值" | "重仓股估算";
  nav?: Pick<InstrumentPrice, "price" | "prevClose" | "updatedAt">;
  coverage?: number;
  disclosureDate?: string;
  zone?: string;
}

interface NavRow { NAVTYPE?: string; FSRQ?: string; DWJZ?: string; FHSP?: string }

function navDate(date: string | undefined): date is string {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const time = Date.parse(date);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === date;
}

async function fundNavPage(
  symbol: string, page: number, pageSize: number, range?: { start: string; end: string },
  signal = AbortSignal.timeout(3500),
) {
  const query = new URLSearchParams({ fundCode: symbol.slice(4), pageIndex: String(page), pageSize: String(pageSize) });
  if (range) {
    query.set("startDate", range.start);
    query.set("endDate", range.end);
  }
  const response = await fetch(`https://api.fund.eastmoney.com/f10/lsjz?${query}`, {
    headers: { Referer: "https://fundf10.eastmoney.com/" },
    signal,
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Fund NAV HTTP ${response.status}`);
  const payload = await response.json();
  const data = payload?.Data;
  if (data?.SYType || data?.FundType === "005") return [];
  if (!Array.isArray(data?.LSJZList)) return [];
  return data.LSJZList as NavRow[];
}

async function fundNav(symbol: string): Promise<InstrumentPrice | undefined> {
  const [latest, previous] = await fundNavPage(symbol, 1, 2);
  // Money-market funds report income per 10,000 shares instead of a unit NAV.
  if (latest?.NAVTYPE !== "1" || !navDate(latest.FSRQ)) return;
  const price = Number(latest.DWJZ);
  if (!Number.isFinite(price) || price <= 0) return;
  const prev = Number(previous?.DWJZ);
  return {
    symbol,
    price,
    updatedAt: latest.FSRQ,
    source: "天天基金净值",
    prevClose: Number.isFinite(prev) && prev > 0 && !latest.FHSP ? prev : undefined,
  };
}

export type NavRange = "1m" | "3m" | "1y";

export async function fundNavHistory(symbol: string, period: NavRange, now = new Date()): Promise<TrendPoint[]> {
  const end = new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 10);
  const earliest = new Date(end);
  // Clamp calendar-month cutoffs before taking the date (March 31 → February 28/29).
  const day = earliest.getUTCDate();
  const months = period === "1y" ? 12 : period === "3m" ? 3 : 1;
  earliest.setUTCDate(1);
  earliest.setUTCMonth(earliest.getUTCMonth() - months);
  const lastDay = new Date(Date.UTC(earliest.getUTCFullYear(), earliest.getUTCMonth() + 1, 0)).getUTCDate();
  earliest.setUTCDate(Math.min(day, lastDay));
  const start = earliest.toISOString().slice(0, 10);
  const points = new Map<string, TrendPoint>();
  const pageSize = 100;
  const timeout = AbortSignal.timeout(5_000);
  for (let page = 1; page <= 4; page++) {
    const rows = await fundNavPage(symbol, page, pageSize, { start, end }, timeout);
    for (const row of rows) {
      const time = row?.FSRQ;
      const value = Number(row?.DWJZ);
      if (row?.NAVTYPE === "1" && navDate(time) && time >= start && time <= end && Number.isFinite(value) && value > 0) {
        points.set(time, { time, label: time, value, provider: "eastmoney" });
      }
    }
    if (rows.length < pageSize || rows.some(row => navDate(row?.FSRQ) && row.FSRQ < start)) break;
  }
  return [...points.values()].sort((a, b) => a.label.localeCompare(b.label));
}

// Only roll a disclosed NAV forward one market session. Keep the unobserved
// portion flat, without extrapolating the top holdings to the entire fund.
async function estimate(nav: InstrumentPrice, disclosure?: Disclosure, holdingQuotes?: Promise<Record<string, TencentQuote>>): Promise<InstrumentPrice> {
  if (!disclosure || !navDate(disclosure.date)) return nav;
  const age = Date.now() - Date.parse(disclosure.date);
  if (age < 0 || age > 180 * 86400000 || disclosure.holdings.some(h => h.weight && h.weight > 0 && (!h.venue || !h.symbol))) return nav;
  const positions = disclosure.holdings.flatMap(({ symbol, weight, venue }) =>
    symbol && weight && weight > 0 && venue ? [{ symbol, weight, venue }] : []);
  if (new Set(positions.map(p => p.venue)).size !== 1) return nav;
  const coverage = positions.reduce((sum, p) => sum + p.weight, 0);
  if (coverage < 20 || coverage > 100) return nav;
  const next = new Date(nav.updatedAt);
  do next.setUTCDate(next.getUTCDate() + 1);
  while ([0, 6].includes(next.getUTCDay()));
  const date = next.toISOString().slice(0, 10);
  if (date > new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)) return nav;
  const quotes = await (holdingQuotes ?? fetchTencentBatch(positions.map(p => p.symbol), 3000));
  let change = 0;
  let updatedAt = "";
  for (const { symbol, weight } of positions) {
    const q = quotes[symbol];
    if (q?.updatedAt?.slice(0, 10) !== date) return nav;
    if (q.updatedAt > updatedAt) updatedAt = q.updatedAt;
    change += weight * (q.price / q.prevClose - 1) / 100;
  }
  const price = nav.price * (1 + change);
  if (!Number.isFinite(price) || price <= 0) return nav;
  return {
    nav: { price: nav.price, prevClose: nav.prevClose, updatedAt: nav.updatedAt },
    symbol: nav.symbol, prevClose: nav.price, price,
    updatedAt, source: "重仓股估算", coverage: Number(coverage.toFixed(2)),
    disclosureDate: disclosure.date, zone: positions[0].venue === "us" ? "美东" : "北京时间",
  };
}

export async function fundPrice(symbol: string, related?: {
  disclosure: Promise<Disclosure | undefined>;
  quotes: Promise<Record<string, TencentQuote>>;
}) {
  const [nav, disclosure] = await Promise.all([
    fundNav(symbol),
    (related?.disclosure ?? fetchFundDisclosure(symbol.slice(4))).catch(() => undefined),
  ]);
  if (!nav) return;
  return estimate(nav, disclosure, related?.quotes).catch(() => nav);
}

function securityPrice(quote: TencentQuote | undefined): InstrumentPrice | undefined {
  if (!quote?.updatedAt) return;
  const { symbol, name, price, prevClose, updatedAt } = quote;
  const zone = symbol.startsWith("us") ? "美东" : symbol.startsWith("hk") ? "香港时间" : "北京时间";
  return { symbol, name, price, prevClose, updatedAt, source: "腾讯行情", zone };
}

export async function loadSecurityPrice(symbol: string) {
  const quotes = await fetchTencentBatch([symbol], 3500);
  return securityPrice(quotes[symbol]);
}

export async function instrumentPrices(input: string[]) {
  const symbols = [...new Set(input.filter((symbol) => validSymbol.test(symbol)))];
  const stocks = symbols.filter((s) => !s.startsWith("fund"));
  const funds = symbols.filter((s) => s.startsWith("fund"));
  const [quotes, navs] = await Promise.all([
    fetchTencentBatch(stocks, 3500).catch(() => null),
    Promise.all(funds.map((symbol) => fundPrice(symbol).catch(() => undefined))),
  ]);
  const items: InstrumentPrice[] = navs.filter((item): item is InstrumentPrice => !!item);
  for (const quote of Object.values(quotes ?? {})) {
    const price = securityPrice(quote);
    if (price) items.push(price);
  }
  return { items, unavailable: symbols.filter((symbol) => !items.some((q) => q.symbol === symbol)) };
}
