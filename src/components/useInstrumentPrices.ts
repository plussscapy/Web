"use client";

import { useEffect, useState } from "react";
import type { InstrumentPrice } from "@/lib/instrument-prices";
import { validSymbol } from "@/lib/instruments";

export const PRICE_BATCH_SIZE = 12;

export async function fetchInstrumentPrices(symbols: readonly string[], signal?: AbortSignal): Promise<InstrumentPrice[]> {
  const unique = [...new Set(symbols.filter(symbol => validSymbol.test(symbol)))];
  const items: InstrumentPrice[] = [];
  for (let index = 0; index < unique.length; index += PRICE_BATCH_SIZE) {
    if (signal?.aborted) break;
    const batch = unique.slice(index, index + PRICE_BATCH_SIZE);
    const query = new URLSearchParams(batch.map(symbol => ["symbol", symbol]));
    try {
      const response = await fetch(`/api/market/prices?${query}`, { signal, cache: "no-store" });
      if (!response.ok) continue;
      const data = await response.json() as { items?: InstrumentPrice[] };
      if (Array.isArray(data.items)) items.push(...data.items.filter(price => batch.includes(price.symbol)));
    } catch {
      // Keep any observations successfully received from the other batches.
    }
  }
  return items;
}

const emptyPrices: InstrumentPrice[] = [];

export function useInstrumentPrices(symbols: readonly string[], enabled = true) {
  const key = enabled ? [...new Set(symbols.filter(symbol => validSymbol.test(symbol)))].sort().join(",") : "";
  const [result, setResult] = useState({ key: "", prices: emptyPrices, loading: false });
  const [refreshCount, setRefreshCount] = useState(0);

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    let running = false;
    async function refresh() {
      if (running || controller.signal.aborted || document.hidden) return;
      running = true;
      setResult(previous => ({ key, prices: previous.key === key ? previous.prices : emptyPrices, loading: true }));
      const prices = await fetchInstrumentPrices(key.split(","), controller.signal);
      if (!controller.signal.aborted) setResult({ key, prices, loading: false });
      running = false;
    }
    void refresh();
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [key, refreshCount]);

  return {
    ...(result.key === key ? result : { prices: emptyPrices, loading: Boolean(key) }),
    refresh: () => setRefreshCount(count => count + 1),
  };
}
