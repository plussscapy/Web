import { currencyFor, validSymbol } from "./instruments";
import type { InstrumentPrice } from "./instrument-prices";

export interface Holding {
  symbol: string;
  name: string;
  units: number;
  /** Unit cost in the instrument's quote currency. */
  costPrice?: number;
}

export type Book = { holdings: Holding[]; hidden: boolean; days: Record<string, number> };

export function isHolding(value: unknown): value is Holding {
  if (!value || typeof value !== "object") return false;
  const h = value as Holding;
  return (
    typeof h.symbol === "string" &&
    validSymbol.test(h.symbol) &&
    typeof h.name === "string" &&
    !!h.name.trim() &&
    h.name.length <= 100 &&
    Number.isFinite(h.units) &&
    h.units > 0 &&
    h.units <= 1e12 &&
    (h.costPrice === undefined || (
      Number.isFinite(h.costPrice) && h.costPrice > 0 && Number.isFinite(h.units * h.costPrice)
    ))
  );
}

export function cleanBook(input: unknown): Book | null {
  if (!input || typeof input !== "object") return null;
  const { holdings, hidden, days } = input as Book;
  if (!Array.isArray(holdings) || holdings.length > 500 || !holdings.every(isHolding) ||
      new Set(holdings.map(h => h.symbol)).size !== holdings.length ||
      typeof hidden !== "boolean" || !days || typeof days !== "object" || Array.isArray(days) ||
      Object.keys(days).length > 5000 || Object.entries(days).some(([k, v]) =>
        !/^(CNY|USD|HKD)\d{4}-\d{2}-\d{2}$/.test(k) || !Number.isFinite(v))) return null;
  return {
    holdings: holdings.map(({ symbol, name, units, costPrice }) => ({
      symbol, name, units, ...(costPrice === undefined ? {} : { costPrice }),
    })),
    hidden,
    days,
  };
}

export function mergeBooks(cloud: Book, local: Book): Book {
  const existing = new Set(cloud.holdings.map(h => h.symbol));
  return {
    holdings: [...cloud.holdings, ...local.holdings.filter(h => !existing.has(h.symbol))],
    hidden: cloud.hidden || local.hidden,
    days: { ...local.days, ...cloud.days },
  };
}

export function holdingFromAmount(
  target: Pick<Holding, "symbol" | "name">,
  amount: number,
  price: number,
  profit?: number,
): Holding | undefined {
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(price) || price <= 0) return;
  const units = amount / price;
  const costPrice = profit === undefined ? undefined : (amount - profit) / units;
  const holding = { ...target, units, ...(costPrice === undefined ? {} : { costPrice }) };
  if (isHolding(holding)) return holding;
}

function finite(value: number): number | undefined {
  return Number.isFinite(value) ? value : undefined;
}

// Preserve the latest dated return even when it cannot count toward today's calendar.
export function ledgerSummary(holdings: Holding[], prices: InstrumentPrice[], day: string) {
  const quotes = new Map(prices.map((q) => [q.symbol, q]));
  const rows = holdings.map((h) => {
    const quote = quotes.get(h.symbol);
    const value = quote && quote.price > 0 ? finite(h.units * quote.price) : undefined;
    const change = quote?.prevClose && quote.prevClose > 0 ? finite(quote.price - quote.prevClose) : undefined;
    const percent = change !== undefined && quote?.prevClose ? finite(change / quote.prevClose * 100) : undefined;
    const latest = change !== undefined ? finite(h.units * change) : undefined;
    const daily = quote?.updatedAt.slice(0, 10) === day ? latest : undefined;
    const cost = h.costPrice === undefined ? undefined : finite(h.units * h.costPrice);
    const profit = value === undefined || cost === undefined ? undefined : finite(value - cost);
    const returnPct = profit === undefined || !h.costPrice || !quote
      ? undefined : finite((quote.price / h.costPrice - 1) * 100);
    return { ...h, currency: currencyFor(h.symbol), quote, value, percent, latest, daily, cost, profit, returnPct };
  });
  const weights = new Map<string, number>();
  const totals = [...new Set(rows.map((r) => r.currency))].map((currency) => {
    const group = rows.filter((r) => r.currency === currency);
    const total = (field: "value" | "latest" | "daily" | "cost" | "profit") =>
      group.some((row) => row[field] === undefined)
        ? undefined
        : finite(group.reduce((sum, row) => sum + (row[field] ?? 0), 0));
    const value = total("value");
    const dates = new Set(group.map(r => r.quote?.updatedAt.slice(0, 10)));
    const date = dates.size === 1 ? group[0].quote?.updatedAt.slice(0, 10) : undefined;
    const latest = date ? total("latest") : undefined;
    const percent = value != null && latest != null && value > latest ? latest / (value - latest) * 100 : undefined;
    const cost = total("cost");
    const profit = total("profit");
    const returnPct = cost && profit !== undefined ? finite(profit / cost * 100) : undefined;
    if (value && value > 0) {
      for (const row of group) {
        if (row.value !== undefined) weights.set(row.symbol, row.value / value * 100);
      }
    }
    return { currency, value, date, latest, percent, daily: total("daily"), cost, profit, returnPct };
  });
  return { rows: rows.map(row => ({ ...row, weightPct: weights.get(row.symbol) })), totals };
}
