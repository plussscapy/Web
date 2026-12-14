import { fetchTencentBatch } from "../../crawler/src/market-sources";
import { validSymbol } from "./instruments";

export interface InstrumentPrice {
  symbol: string;
  price: number;
  prevClose?: number;
  updatedAt: string;
  source: "腾讯行情" | "天天基金净值";
}

async function fundPrice(symbol: string): Promise<InstrumentPrice | undefined> {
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
    if (updatedAt) items.push({ symbol, price, prevClose, updatedAt, source: "腾讯行情" });
  }
  return { items, unavailable: symbols.filter((symbol) => !items.some((q) => q.symbol === symbol)) };
}
