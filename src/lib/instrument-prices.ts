import { fetchFundDisclosure, type Disclosure } from "./fund-disclosure";
import { fetchTencentBatch } from "../../crawler/src/market-sources";
import { validSymbol } from "./instruments";

export interface InstrumentPrice {
  symbol: string;
  price: number;
  prevClose?: number;
  updatedAt: string;
  source: "腾讯行情" | "天天基金净值" | "重仓股估算";
  nav?: Pick<InstrumentPrice, "price" | "prevClose" | "updatedAt">;
  coverage?: number;
  disclosureDate?: string;
  zone?: string;
}

async function fundNav(symbol: string): Promise<InstrumentPrice | undefined> {
  const url =
    "https://api.fund.eastmoney.com/f10/lsjz?fundCode=" + symbol.slice(4) + "&pageIndex=1&pageSize=2";
  const response = await fetch(url, {
    headers: { Referer: "https://fundf10.eastmoney.com/" },
    signal: AbortSignal.timeout(3500),
    cache: "no-store",
  });
  if (!response.ok) return;
  const data = (await response.json())?.Data;
  if (data?.SYType || data?.FundType === "005") return;
  const [latest, previous] = data?.LSJZList ?? [];
  // Money-market funds report income per 10,000 shares instead of a unit NAV.
  if (latest?.NAVTYPE !== "1" || !/^\d{4}-\d\d-\d\d$/.test(latest.FSRQ)) return;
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

// Only roll a disclosed NAV forward one market session. Keep the unobserved
// portion flat, without extrapolating the top holdings to the entire fund.
async function estimate(nav: InstrumentPrice, disclosure?: Disclosure): Promise<InstrumentPrice> {
  if (!disclosure || Date.now() - Date.parse(disclosure.date) > 180 * 86400000) return nav;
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
  const quotes = await fetchTencentBatch(positions.map(p => p.symbol), 3000);
  let change = 0;
  let updatedAt = "";
  for (const { symbol, weight } of positions) {
    const q = quotes[symbol];
    if (q?.updatedAt?.slice(0, 10) !== date) return nav;
    if (q.updatedAt > updatedAt) updatedAt = q.updatedAt;
    change += weight * (q.price / q.prevClose - 1) / 100;
  }
  return {
    nav: { price: nav.price, prevClose: nav.prevClose, updatedAt: nav.updatedAt },
    symbol: nav.symbol, prevClose: nav.price, price: nav.price * (1 + change),
    updatedAt, source: "重仓股估算", coverage: Number(coverage.toFixed(2)),
    disclosureDate: disclosure.date, zone: positions[0].venue === "us" ? "美东" : "北京时间",
  };
}

async function fundPrice(symbol: string) {
  const [nav, disclosure] = await Promise.all([
    fundNav(symbol),
    fetchFundDisclosure(symbol.slice(4)).catch(() => undefined),
  ]);
  if (!nav) return;
  return estimate(nav, disclosure).catch(() => nav);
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
  for (const { symbol, price, prevClose, updatedAt } of Object.values(quotes ?? {})) {
    if (updatedAt) items.push({ symbol, price, prevClose, updatedAt, source: "腾讯行情", zone: symbol.startsWith("us") ? "美东" : "北京时间" });
  }
  return { items, unavailable: symbols.filter((symbol) => !items.some((q) => q.symbol === symbol)) };
}
