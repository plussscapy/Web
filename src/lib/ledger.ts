import { currencyFor, validSymbol } from "./instruments";
import type { InstrumentPrice } from "./instrument-prices";

export interface Holding {
  symbol: string;
  name: string;
  units: number;
  cost: number;
}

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
    Number.isFinite(h.cost) &&
    h.cost >= 0 &&
    h.cost <= 1e9
  );
}

// Keep market currencies separate. A missing or stale quote must never look like zero return.
export function ledgerSummary(holdings: Holding[], prices: InstrumentPrice[], day: string) {
  const quotes = new Map(prices.map((q) => [q.symbol, q]));
  const rows = holdings.map((h) => {
    const quote = quotes.get(h.symbol);
    const value = quote && h.units * quote.price;
    const profit = quote && h.units * (quote.price - h.cost);
    const daily =
      quote?.updatedAt.slice(0, 10) === day && quote.prevClose !== undefined
        ? h.units * (quote.price - quote.prevClose)
        : undefined;
    return { ...h, currency: currencyFor(h.symbol), quote, value, profit, daily };
  });
  const totals = [...new Set(rows.map((r) => r.currency))].map((currency) => {
    const group = rows.filter((r) => r.currency === currency);
    const total = (field: "value" | "profit" | "daily") =>
      group.some((row) => row[field] === undefined)
        ? undefined
        : group.reduce((sum, row) => sum + (row[field] ?? 0), 0);
    return { currency, value: total("value"), profit: total("profit"), daily: total("daily") };
  });
  return { rows, totals };
}
