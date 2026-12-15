import { currencyFor, validSymbol } from "./instruments";
import type { InstrumentPrice } from "./instrument-prices";

export interface Holding {
  symbol: string;
  name: string;
  units: number;
  /** Legacy local records only. Never persisted to the account. */
  cost?: number;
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
    h.units <= 1e12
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
  return { holdings: holdings.map(({ symbol, name, units }) => ({ symbol, name, units })), hidden, days };
}

export function mergeBooks(cloud: Book, local: Book): Book {
  const existing = new Set(cloud.holdings.map(h => h.symbol));
  return {
    holdings: [...cloud.holdings, ...local.holdings.filter(h => !existing.has(h.symbol))],
    hidden: cloud.hidden || local.hidden,
    days: { ...local.days, ...cloud.days },
  };
}

// Preserve the latest dated return even when it cannot count toward today's calendar.
export function ledgerSummary(holdings: Holding[], prices: InstrumentPrice[], day: string) {
  const quotes = new Map(prices.map((q) => [q.symbol, q]));
  const rows = holdings.map((h) => {
    const quote = quotes.get(h.symbol);
    const value = quote && h.units * quote.price;
    const change = quote?.prevClose && quote.prevClose > 0 ? quote.price - quote.prevClose : undefined;
    const percent = change !== undefined && quote?.prevClose ? change / quote.prevClose * 100 : undefined;
    const latest = change !== undefined ? h.units * change : undefined;
    const daily = quote?.updatedAt.slice(0, 10) === day ? latest : undefined;
    return { ...h, currency: currencyFor(h.symbol), quote, value, percent, latest, daily };
  });
  const totals = [...new Set(rows.map((r) => r.currency))].map((currency) => {
    const group = rows.filter((r) => r.currency === currency);
    const total = (field: "value" | "latest" | "daily") =>
      group.some((row) => row[field] === undefined)
        ? undefined
        : group.reduce((sum, row) => sum + (row[field] ?? 0), 0);
    const value = total("value");
    const dates = new Set(group.map(r => r.quote?.updatedAt.slice(0, 10)));
    const date = dates.size === 1 ? group[0].quote?.updatedAt.slice(0, 10) : undefined;
    const latest = date ? total("latest") : undefined;
    const percent = value != null && latest != null && value > latest ? latest / (value - latest) * 100 : undefined;
    return { currency, value, date, latest, percent, daily: total("daily") };
  });
  return { rows, totals };
}
