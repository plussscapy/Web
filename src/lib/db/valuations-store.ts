import { d1Execute, d1Query, isD1Configured } from "@/lib/db/d1-client";
import {
  STATIC_INDEX_VALUATIONS, fetchAllLiveValuations, mergeValuationSnapshots,
  type ValuationSnapshot,
} from "@/lib/index-valuations";
import type { LiveValuationsResponse } from "@/lib/phase3-types";
import { refreshMarketSnapshot } from "@/lib/market-refresh";

export type { LiveValuationsResponse } from "@/lib/phase3-types";

// Separate key prevents legacy 20-day P/E1 + dividend snapshots contaminating the PE series.
const SNAPSHOT_KEY = "valuations:csi-perf:v1";
const NORMAL_REFRESH_MS = 30 * 60_000;
const FORCE_COOLDOWN_MS = 2 * 60_000;
type State = { items: ValuationSnapshot[]; checkedAt: string };
type Payload = { checkedAt: string; daily: Record<string, Record<string, [number, number]>> };
let cached: State | undefined;
let lastRead = 0;

async function readSnapshot(force: boolean): Promise<State | undefined> {
  if (!isD1Configured() || (!force && cached && Date.now() - lastRead < 60_000)) return cached;
  try {
    const [row] = await d1Query<{ payload_json: string }>(
      "SELECT payload_json FROM market_snapshots WHERE snapshot_key = ?", [SNAPSHOT_KEY],
    );
    lastRead = Date.now();
    if (!row) return cached;
    const { checkedAt, daily } = JSON.parse(row.payload_json) as Payload;
    if (!Number.isFinite(Date.parse(checkedAt))) return cached;
    const deltas = Object.entries(daily).map(([code, byDate]) => ({
      code, additions: Object.entries(byDate).map(([date, [pe, close]]) => ({ date, pe, close })),
    }));
    const items = mergeValuationSnapshots(deltas, cached?.items);
    cached = { items, checkedAt: cached && cached.checkedAt > checkedAt ? cached.checkedAt : checkedAt };
  } catch {
    // An unmigrated or unavailable database must not block the bundled baseline.
  }
  return cached;
}

async function writeSnapshot(state: State) {
  cached = state;
  if (!isD1Configured()) return;
  const daily: Payload["daily"] = {};
  for (const { code, additions } of state.items) {
    if (!additions?.length) continue;
    daily[code] = Object.fromEntries(additions.map(({ date, pe, close }) => [date, [pe, close]]));
  }
  try {
    // Merge per date atomically so concurrent partial provider responses cannot erase other days.
    await d1Execute(
      `INSERT INTO market_snapshots (snapshot_key, payload_json, source, updated_at)
       VALUES (?, ?, 'csi-perf', datetime('now'))
       ON CONFLICT(snapshot_key) DO UPDATE SET
         payload_json = json_patch(market_snapshots.payload_json, excluded.payload_json),
         updated_at = datetime('now')`,
      [SNAPSHOT_KEY, JSON.stringify({ checkedAt: state.checkedAt, daily })],
    );
  } catch {
    // Keep the current observation in memory if D1 is offline.
  }
}

export async function getLiveIndexValuations({ force = false } = {}): Promise<LiveValuationsResponse> {
  const stored = await readSnapshot(force);
  const interval = force ? FORCE_COOLDOWN_MS : NORMAL_REFRESH_MS;
  let state = stored;
  let mode: LiveValuationsResponse["mode"] = stored ? "snapshot" : "static";
  if (!stored || Date.now() - Date.parse(stored.checkedAt) >= interval) {
    const result = await refreshMarketSnapshot<State>(force ? "valuations:force" : "valuations", async () => {
      const items = await fetchAllLiveValuations(stored?.items);
      if (!items.length) return;
      const next = { items, checkedAt: new Date().toISOString() };
      await writeSnapshot(next);
      return next;
    }, interval);
    if (result.data && (!stored || result.data.checkedAt > stored.checkedAt)) {
      state = result.data;
      mode = result.observedAt && Date.now() - result.observedAt < 5000 ? "live" : "snapshot";
    }
  }
  return {
    items: state ? state.items.map(({ additions, ...item }) => item) : STATIC_INDEX_VALUATIONS,
    checkedAt: state?.checkedAt ?? null, mode,
  };
}
