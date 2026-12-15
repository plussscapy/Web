import { legacyInstrument, normalizeSymbol, validSymbol, type Instrument } from "./instruments";
import { ALL_WATCHLIST_CATALOG, DEFAULT_WATCHLIST_IDS } from "./market-data";

export type WatchlistEntry = {
  name: string;
  market?: string;
  addedAt: string | null;
} & (
  | { symbol: string; kind: "股票" | "基金" | "ETF"; boardId?: never }
  | { boardId: string; kind: "指数"; symbol?: never }
);

export type Watchlist = { version: 1; entries: WatchlistEntry[] };

export type WatchlistOperation =
  | { action: "add"; entry: WatchlistEntry }
  | { action: "remove" | "pin"; key: string }
  | { action: "merge"; watchlist: Watchlist };

export const MAX_WATCHLIST_ENTRIES = 500;

const legacy = new Map<string, WatchlistEntry>();
for (const item of ALL_WATCHLIST_CATALOG) {
  const instrument = legacyInstrument(item);
  const entry = instrument && watchlistEntry(instrument, null);
  if (entry) legacy.set(item.id, entry);
  else if (item.id.startsWith("idx-")) {
    legacy.set(item.id, { boardId: item.id.slice(4), name: item.name, kind: "指数", addedAt: null });
  }
}

const legacyKeys = new Map([...legacy].map(([id, entry]) => [watchlistKey(entry), id]));
const boards = new Set([...legacy.values()].flatMap(entry => entry.boardId ? [entry.boardId] : []));

export function watchlistKey(entry: WatchlistEntry): string {
  return entry.symbol ?? entry.boardId;
}

export function watchlistEntry(instrument: Instrument, addedAt: string | null = new Date().toISOString()): WatchlistEntry | undefined {
  const { symbol, kind, name, market } = instrument;
  if (!symbol || !validSymbol.test(symbol) || kind === "指数" || kind === "板块") return;
  return { symbol, kind, name: name.trim().slice(0, 100) || symbol, market, addedAt };
}

export const defaultWatchlist: WatchlistEntry[] = DEFAULT_WATCHLIST_IDS.flatMap(id => {
  const entry = legacy.get(id);
  return entry ? [entry] : [];
});

export function watchlistLegacyIds(state: Watchlist | null): string[] {
  return state?.entries.map(entry => legacyKeys.get(watchlistKey(entry)) ?? watchlistKey(entry)) ?? [];
}

export function replaceLegacyWatchlist(current: Watchlist | null, ids: string[]): Watchlist | null | undefined {
  const incoming = readWatchlist(ids);
  if (!current) return incoming;
  const previous = new Map(current.entries.map(entry => [watchlistKey(entry), entry]));
  const visible = incoming?.entries.map(entry => previous.get(watchlistKey(entry)) ?? entry) ?? [];
  const retained = current.entries.filter(entry => !legacyKeys.has(watchlistKey(entry)));
  const entries = unique([...visible, ...retained]);
  if (entries.length <= MAX_WATCHLIST_ENTRIES) return { version: 1, entries };
}

function parseEntry(input: unknown): WatchlistEntry | undefined {
  if (typeof input === "string") {
    const original = legacy.get(input);
    if (original) return original;
    const symbol = normalizeSymbol(input);
    if (!symbol) return;
    const originalId = legacyKeys.get(symbol);
    const known = originalId && legacy.get(originalId);
    return known || { symbol, name: symbol, kind: symbol.startsWith("fund") ? "基金" : "股票", addedAt: null };
  }
  if (!input || typeof input !== "object") return;
  const { symbol, boardId, kind, name, addedAt, market } = input as Record<string, unknown>;
  if (typeof name !== "string" || !name.trim() || name.length > 100) return;
  if (addedAt !== null && (typeof addedAt !== "string" || addedAt.length > 30 || !Number.isFinite(Date.parse(addedAt)))) return;
  if (market !== undefined && (typeof market !== "string" || market.length > 24)) return;
  const fields = { name: name.trim(), market, addedAt };
  if (kind === "指数" && typeof boardId === "string" && boards.has(boardId) && symbol === undefined) {
    return { ...fields, boardId, kind };
  }
  if ((kind === "股票" || kind === "基金" || kind === "ETF") && typeof symbol === "string" &&
      validSymbol.test(symbol) && boardId === undefined && (!symbol.startsWith("fund") || kind === "基金")) {
    return { ...fields, symbol, kind };
  }
}

function unique(entries: WatchlistEntry[]): WatchlistEntry[] {
  const result = new Map<string, WatchlistEntry>();
  for (const entry of entries) {
    const key = watchlistKey(entry);
    if (!result.has(key)) result.set(key, entry);
  }
  return [...result.values()];
}

export function readWatchlist(input: unknown): Watchlist | null {
  const current = input && typeof input === "object" && (input as Watchlist).version === 1;
  const values = current ? (input as Watchlist).entries : input;
  if (!Array.isArray(values) || (!current && !values.length)) return null;
  const entries = unique(values.flatMap(value => {
    const entry = parseEntry(value);
    return entry ? [entry] : [];
  })).slice(0, MAX_WATCHLIST_ENTRIES);
  return entries.length || (current && !values.length) ? { version: 1, entries } : null;
}

export function decodeWatchlist(raw: string | null): Watchlist | null {
  try {
    return raw ? readWatchlist(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function validateWatchlist(input: unknown): Watchlist | undefined {
  if (!input || typeof input !== "object") return;
  const { version, entries } = input as Watchlist;
  if (version !== 1 || !Array.isArray(entries) || entries.length > MAX_WATCHLIST_ENTRIES) return;
  if (!entries.every(entry => typeof entry === "object" && parseEntry(entry))) return;
  return readWatchlist(input) ?? undefined;
}

export function parseWatchlistOperation(input: unknown): WatchlistOperation | undefined {
  if (!input || typeof input !== "object") return;
  const value = input as Record<string, unknown>;
  if (value.action === "add" && typeof value.entry === "object") {
    const entry = parseEntry(value.entry);
    if (entry) return { action: value.action, entry };
  }
  if ((value.action === "remove" || value.action === "pin") && typeof value.key === "string"
      && (validSymbol.test(value.key) || boards.has(value.key))) {
    return { action: value.action, key: value.key };
  }
  if (value.action === "merge") {
    const watchlist = validateWatchlist(value.watchlist);
    if (watchlist) return { action: "merge", watchlist };
  }
}

export function updateWatchlist(current: Watchlist | null, change: WatchlistOperation): Watchlist | undefined {
  const entries = current?.entries ?? defaultWatchlist;
  let next: WatchlistEntry[];
  switch (change.action) {
    case "add":
      if (entries.some(entry => watchlistKey(entry) === watchlistKey(change.entry))) return current ?? { version: 1, entries };
      next = [change.entry, ...entries];
      break;
    case "remove":
      next = entries.filter(entry => watchlistKey(entry) !== change.key);
      break;
    case "pin": {
      const pinned = entries.find(entry => watchlistKey(entry) === change.key);
      next = pinned ? [pinned, ...entries.filter(entry => entry !== pinned)] : entries;
      break;
    }
    case "merge":
      next = current ? unique([...current.entries, ...change.watchlist.entries]) : change.watchlist.entries;
  }
  if (next.length <= MAX_WATCHLIST_ENTRIES) return { version: 1, entries: next };
}
