import { THS_SECTORS, THS_SOURCE, thsSector } from "../../../crawler/src/market-ths";
import { decodeHistory } from "../../../crawler/src/market-history";
import { d1Query, isD1Configured } from "@/lib/db/d1-client";
import { refreshMarketSnapshot } from "@/lib/market-refresh";
import {
  ALL_MARKET_BOARDS, ALL_WATCHLIST_CATALOG, type MarketIndexData, type MarketRange,
  type TrendPoint, type WatchlistItem,
} from "@/lib/market-data";
import { GLOBAL_PREMARKET_SECTORS, JAPAN_INDICES, KOREA_INDICES, type GlobalSectorTile, type RegionQuoteTile } from "@/lib/market-extra-data";
import { fetchNaverIndex, fetchLiveQuotes, loadThsFeeds, UPSTREAM_TIMEOUT_MS, type LiveQuotes, type MarketQuote } from "@/lib/market-quotes";
import { confirmedOfficialClose, filterBoardIntraday, marketLocalTime, marketTradingDate, regularMarketPoints, toMarketLocalPoints } from "@/lib/market-sessions";
import { cleanMinutes, groupFiveDay, reconcileVolume, retainVolumeCheck, trendTime } from "../../../crawler/src/market-volume";
import { GLOBAL_SECTOR_TICKERS, fetchBoardIntraday, fetchBoardDailyCandles, fetchBoardFiveDay } from "../../../crawler/src/market-sources";

interface BoardSnapshotQuote extends MarketQuote {
  series?: Partial<Record<MarketRange, TrendPoint[]>>;
}

export interface LiveMarketPayload {
  mode: "source" | "snapshot" | "unavailable";
  updatedAt: string | null;
  snapshot: string;
  boards: MarketIndexData[];
  watchlist: WatchlistItem[];
  koreaIndices: RegionQuoteTile[];
  japanIndices: RegionQuoteTile[];
  globalSectors: GlobalSectorTile[];
}

export type MarketUpdate = Omit<LiveMarketPayload, "boards"> & {
  boards: (Omit<MarketIndexData, "series"> & { series?: MarketIndexData["series"] })[];
};

type BoardHistory = { daily?: TrendPoint[]; fiveDay?: TrendPoint[]; dailyObservedAt?: string };

type Candle = TrendPoint & Required<Pick<TrendPoint, "open" | "high" | "low" | "time">>;

function isCandle(point: TrendPoint): point is Candle {
  return !!point.time && point.open != null && point.high != null && point.low != null;
}

function combineBars(first: Candle, last: Candle): Candle {
  return {
    time: first.time,
    label: first.label,
    open: first.open,
    high: Math.max(first.high, last.high),
    low: Math.min(first.low, last.low),
    value: last.value,
    provider: first.provider === last.provider ? first.provider : "mixed",
    volume: first.provider !== last.provider || first.volume == null || last.volume == null
      ? undefined
      : first.volume + last.volume,
  };
}

function weekOf(day: string): string {
  const monday = new Date(`${day}T00:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  return monday.toISOString().slice(0, 10);
}

function groupCandles(bars: Candle[], period: (day: string) => string): Candle[] {
  const result = new Map<string, Candle>();
  for (const bar of bars) {
    const time = period(bar.time);
    const previous = result.get(time);
    result.set(time, previous ? combineBars(previous, bar) : { ...bar, time, label: time });
  }
  return [...result.values()];
}

function buildBoardSeries(
  board: MarketIndexData,
  intraday: TrendPoint[],
  history?: BoardHistory,
  officialClose?: MarketIndexData["officialClose"],
): MarketIndexData["series"] {
  const totals = new Map<string, number>();
  for (const bar of history?.daily ?? []) {
    if (bar.time && officialClose && bar.time <= officialClose.date && bar.volume != null) totals.set(bar.time, bar.volume);
  }
  const checked = (points: TrendPoint[]) => reconcileVolume(
    cleanMinutes(filterBoardIntraday(board, points), board.market === "港股"), totals,
  );
  const displayed = checked(intraday);
  const regular = regularMarketPoints(board, displayed);
  const currentPoint = regular.at(-1);
  const day = currentPoint && marketTradingDate(board, currentPoint);
  const daily = (history?.daily ?? []).filter(isCandle);
  const lastDay = daily.at(-1);
  if (day && (!lastDay || day >= lastDay.time) && regular.every(isCandle)) {
    const current = groupCandles(regular, (time) => time.slice(0, 10))[0];
    if (current && day === lastDay?.time && day !== officialClose?.date && currentPoint) {
      const latestLocal = toMarketLocalPoints(board, [currentPoint])[0].time ?? "";
      const historyLocal = marketLocalTime(board, history?.dailyObservedAt);
      const hasNewerMinute = !!historyLocal && latestLocal >= historyLocal;
      const hasNewerVolume = lastDay.provider === current.provider && current.volume != null &&
        (lastDay.volume == null || current.volume >= lastDay.volume);
      if (hasNewerMinute || hasNewerVolume) {
        daily[daily.length - 1] = {
          ...lastDay,
          high: Math.max(current.high, lastDay.high),
          low: Math.min(current.low, lastDay.low),
          value: current.value,
          provider: current.provider === lastDay.provider ? current.provider : "mixed",
          volume: hasNewerVolume ? current.volume : lastDay.volume,
        };
      }
    } else if (current && day !== lastDay?.time && day !== officialClose?.date) {
      daily.push(current);
    }
  }

  let fiveDay = history?.fiveDay ?? [];
  // Keep THS native five-minute bars, which use interval-end timestamps.
  if (day && !thsSector(board.id) && fiveDay.length && (displayed.at(-1)?.time ?? "") >= (fiveDay.at(-1)?.time ?? "")) {
    const buckets = groupFiveDay(regular.filter((p): p is TrendPoint & { time: string } => !!p.time));
    const days = [...new Set([...fiveDay.map((point) => point.time?.slice(0, 10)), day])].slice(-5);
    if (buckets.length && !(board.market === "港股" && currentPoint?.provider === "tencent" &&
        fiveDay.some(p => p.time?.startsWith(day) && p.volume != null))) {
      fiveDay = [
        ...fiveDay.filter((point) => !point.time?.startsWith(day) && days.includes(point.time?.slice(0, 10))),
        ...buckets,
      ];
    }
  }

  return {
    "1d": displayed,
    "5d": checked(fiveDay),
    "1m": daily.slice(-120),
    "1y": groupCandles(daily, weekOf),
    "1M": groupCandles(daily, (day) => `${day.slice(0, 7)}-01`),
  };
}


interface MarketBase {
  key: string;
  boards: Record<string, BoardSnapshotQuote>;
  watchlist: Record<string, MarketQuote & { changeVal?: number }>;
  history: Record<string, BoardHistory>;
  updatedAt: string | null;
}

const EMPTY_BASE: MarketBase = { key: "empty", boards: {}, watchlist: {}, history: {}, updatedAt: null };
let baseCache = EMPTY_BASE;
let baseCheckedAt = 0;

function parseSnapshot<T>(payload?: string): T | undefined {
  if (!payload) return;
  try { return JSON.parse(payload) as T; } catch { return; }
}

async function loadBase(): Promise<MarketBase> {
  if (!isD1Configured()) return EMPTY_BASE;
  if (Date.now() - baseCheckedAt < 5_000) return baseCache;
  try {
    const meta = await d1Query<{ snapshot_key: string; updated_at: string; size: number }>(
      `SELECT snapshot_key, updated_at, length(payload_json) AS size
       FROM market_snapshots WHERE snapshot_key IN ('boards', 'watchlist', 'history') ORDER BY snapshot_key`,
    );
    if (meta.length === 0) {
      baseCheckedAt = Date.now();
      baseCache = EMPTY_BASE;
      return EMPTY_BASE;
    }
    const key = meta.map((row) => `${row.snapshot_key}:${row.updated_at}:${row.size}`).join("|");
    if (baseCache.key === key) {
      baseCheckedAt = Date.now();
      return baseCache;
    }
    const rows = await d1Query<{ snapshot_key: string; payload_json: string }>(
      "SELECT snapshot_key, payload_json FROM market_snapshots WHERE snapshot_key IN ('boards', 'watchlist', 'history')",
    );
    const data = new Map(rows.map((row) => [row.snapshot_key, row.payload_json]));
    const boards = parseSnapshot<{ quotes?: MarketBase["boards"]; updatedAt?: string }>(data.get("boards"));
    const watchlist = parseSnapshot<{ quotes?: MarketBase["watchlist"]; updatedAt?: string }>(data.get("watchlist"));
    const historyJson = data.get("history");
    let history;
    try { history = historyJson ? decodeHistory(historyJson) : undefined; } catch { /* Keep usable quotes. */ }
    const built = {
      key, boards: boards?.quotes ?? {}, watchlist: watchlist?.quotes ?? {}, history: history?.series ?? {},
      updatedAt: boards?.updatedAt ?? watchlist?.updatedAt ?? null,
    };
    // Do not serve pre-migration BK prices or bars under THS security codes.
    for (const { id } of THS_SECTORS) {
      if (built.boards[id]?.quoteSource !== THS_SOURCE) delete built.boards[id];
      const old = built.history[id];
      if (old && [old.daily, old.fiveDay].some(rows => rows?.some(p => p.provider !== "ths"))) delete built.history[id];
    }
    baseCache = built;
    baseCheckedAt = Date.now();
    return built;
  } catch {
    return baseCache;
  }
}

function validSnapshot(quote?: MarketQuote): MarketQuote | undefined {
  return quote?.quoteSource && Number.isFinite(quote.price) && quote.price > 0 &&
    Number.isFinite(quote.changePct) ? quote : undefined;
}

function latestQuote(current?: MarketQuote, stored?: MarketQuote) {
  if (!current || (stored?.updatedAt && stored.updatedAt > (current.updatedAt ?? ""))) return stored;
  if (current.quoteSource === THS_SOURCE && stored?.quoteSource === THS_SOURCE &&
      current.updatedAt === stored.updatedAt && current.price === stored.price && !current.high && stored.high) return stored;
  return current;
}

function buildQuote(board: MarketIndexData, base: MarketBase, live?: LiveQuotes): Omit<MarketIndexData, "series"> {
  const { series: _series, ...metadata } = board;
  const snapshot = base.boards[board.id];
  const quote = latestQuote(live?.boards[board.id], validSnapshot(snapshot));
  const counts = live?.breadth[board.id];
  const officialClose = confirmedOfficialClose(board, base.history[board.id]?.daily, base.history[board.id]?.dailyObservedAt);
  return {
    ...metadata,
    ...(quote && {
      ...quote,
      turnover: quote.turnover ?? "—",
      amplitude: quote.amplitude ?? "—",
      turnoverRate: quote.turnoverRate ?? "—",
      updatedAt: quote.updatedAt ?? "—",
      quoteMode: quote === live?.boards[board.id] ? "live" : "snapshot",
    }),
    ...(counts?.updatedAt && { breadth: {
      ...board.breadth, ...counts,
      title: board.market === "A股" ? "沪深市场涨跌家数" : board.breadth.title,
      totalTurnover: counts.totalTurnover ?? "—",
    } }),
    officialClose,
  };
}

function marketTiles(base: RegionQuoteTile[], patches?: LiveQuotes["regions"]): RegionQuoteTile[] {
  return base.map((tile) => {
    const quote = patches?.[tile.id];
    if (!quote) return tile;
    return {
      ...tile, changePct: quote.changePct, updatedAt: quote.updatedAt, source: quote.quoteSource,
      pointValue: quote.price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    };
  });
}

interface MarketRequest {
  boardId: string;
  knownSnapshot: string;
  regions?: boolean;
}

async function loadBoardSeries(boardId: string, range?: MarketRange) {
  const board = ALL_MARKET_BOARDS.find(({ id }) => id === boardId);
  if (!board) return;
  const [base, intraday] = await Promise.all([
    loadBase(),
    refreshMarketSnapshot<TrendPoint[]>(`market_trends:${boardId}`, async (previous) => {
      const points = thsSector(boardId) ? (await loadThsFeeds())?.[boardId]?.points ?? []
        : await fetchBoardIntraday(boardId, UPSTREAM_TIMEOUT_MS);
      const last = trendTime(boardId, points);
      return last && last >= trendTime(boardId, previous) ? retainVolumeCheck(points, previous) : undefined;
    }),
  ]);
  const stored = base.boards[board.id]?.series?.["1d"] ?? [];
  const fresh = intraday.data;
  const points = fresh?.length && trendTime(boardId, fresh) >= trendTime(boardId, stored) ? retainVolumeCheck(fresh, stored) : stored;
  const history = { ...base.history[board.id] };
  // The KOSPI and HK feeds publish different volume conventions. Prefer
  // matching daily data for reconciliation, including pre-migration snapshots.
  if (["ks11", "hsi", "hstech"].includes(boardId) && points.at(-1)?.provider === "eastmoney" &&
      history.daily?.at(-1)?.provider !== "eastmoney") {
    const sameSource = await refreshMarketSnapshot(`market_daily_em:${boardId}`, async () => {
      const bars = await fetchBoardDailyCandles(boardId);
      return bars.at(-1)?.provider === "eastmoney" ? bars : undefined;
    }, 300_000);
    if (sameSource.data && sameSource.observedAt && (sameSource.data.at(-1)?.time ?? "") >= (history.daily?.at(-1)?.time ?? "")) {
      history.daily = sameSource.data;
      history.dailyObservedAt = new Date(sameSource.observedAt).toISOString();
    }
  }
  // A newly added board may have no scheduled snapshot yet.
  if (range && range !== "1d") {
    const five = range === "5d";
    const key = five ? "fiveDay" : "daily";
    if (!history[key]?.length || (five && thsSector(boardId) &&
        (history.fiveDay?.at(-1)?.time ?? "") < (points.at(-1)?.time ?? ""))) {
      const fallback = await refreshMarketSnapshot(`market_history:${boardId}:${key}`, async () => {
        const bars = await (five ? fetchBoardFiveDay(boardId) : fetchBoardDailyCandles(boardId));
        return bars.length ? bars : undefined;
      }, 60_000);
      if (fallback.data && (fallback.data.at(-1)?.time ?? "") >= (history[key]?.at(-1)?.time ?? "")) history[key] = fallback.data;
      if (!five && fallback.observedAt) history.dailyObservedAt = new Date(fallback.observedAt).toISOString();
    }
  }
  const officialClose = confirmedOfficialClose(board, history.daily, history.dailyObservedAt);
  return { series: buildBoardSeries(board, points, history, officialClose), officialClose };
}

async function loadMarket(request?: MarketRequest, live = false): Promise<MarketUpdate> {
  const [base, quotes, selected, regionIndices] = await Promise.all([
    loadBase(),
    live ? refreshMarketSnapshot("market_quotes", fetchLiveQuotes) : undefined,
    request?.boardId ? loadBoardSeries(request.boardId) : undefined,
    request?.regions ? refreshMarketSnapshot<Record<string, MarketQuote>>("market_region_indices", async (previous) => {
      const [kosdaq, topix] = await Promise.all([
        fetchNaverIndex("KOSDAQ").catch(() => undefined),
        fetchNaverIndex(".TOPX").catch(() => undefined),
      ]);
      if (!kosdaq && !topix) return;
      const next = { ...previous };
      for (const [id, quote] of [["kr-kosdaq", kosdaq], ["jp-topix", topix]] as const) {
        if (quote?.updatedAt && quote.updatedAt >= (next[id]?.updatedAt ?? "")) next[id] = quote;
      }
      return next;
    }) : undefined,
  ]);
  const liveData = quotes?.data;
  const full = !request || request.knownSnapshot !== base.key;
  return {
    mode: quotes?.observedAt && Date.now() - quotes.observedAt < 5_000
      ? "source" : liveData || base.updatedAt ? "snapshot" : "unavailable",
    updatedAt: liveData?.updatedAt ?? base.updatedAt,
    snapshot: base.key,
    boards: ALL_MARKET_BOARDS.map((board) => {
      const quote = buildQuote(board, base, liveData);
      if (selected && board.id === request?.boardId) return { ...quote, ...selected };
      if (!full) return quote;
      const points = base.boards[board.id]?.series?.["1d"] ?? [];
      return { ...quote, series: buildBoardSeries(board, points, base.history[board.id], quote.officialClose) };
    }),
    watchlist: ALL_WATCHLIST_CATALOG.map((item) => {
      const stored = base.watchlist[item.id];
      const quote = latestQuote(liveData?.watchlist[item.id], validSnapshot(stored && {
        ...stored, change: stored.changeVal ?? stored.change,
      }));
      if (!quote) return item;
      return {
        ...item, price: quote.price, changePct: quote.changePct, changeVal: quote.change,
        open: quote.open, high: quote.high, low: quote.low, turnover: quote.turnover ?? "—",
        updatedAt: quote.updatedAt, quoteSource: quote.quoteSource,
      };
    }),
    koreaIndices: marketTiles(KOREA_INDICES, { ...liveData?.regions, ...regionIndices?.data }),
    japanIndices: marketTiles(JAPAN_INDICES, { ...liveData?.regions, ...regionIndices?.data }),
    globalSectors: GLOBAL_PREMARKET_SECTORS.map((sector) => ({
      ...sector, ...liveData?.sectors[sector.id],
      leaders: GLOBAL_SECTOR_TICKERS[sector.id]?.map((symbol) => symbol.slice(2)),
    })),
  };
}

export async function fetchLiveMarketData(): Promise<LiveMarketPayload> {
  // Every board carries a series in the initial response.
  return await loadMarket() as LiveMarketPayload;
}

export async function fetchMarketSeries(boardId: string, range: MarketRange) {
  const board = await loadBoardSeries(boardId, range);
  if (!board) return null;
  return { points: board.series[range] ?? [], officialClose: board.officialClose };
}

export async function fetchMarketUpdate(request?: MarketRequest): Promise<MarketUpdate> {
  return loadMarket(request, true);
}
