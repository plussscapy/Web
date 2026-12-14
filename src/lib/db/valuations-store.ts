import { d1Execute, d1Query, isD1Configured } from "@/lib/db/d1-client";
import {
  STATIC_INDEX_VALUATIONS,
  fetchAllCsiValuations,
  mergeValuationSnapshots,
  type IndexValuationItem,
} from "@/lib/index-valuations";
import { refreshMarketSnapshot } from "@/lib/market-refresh";

const SNAPSHOT_KEY = "valuations";
const NORMAL_REFRESH_MS = 30 * 60 * 1000; // Check CSI every 30 minutes
const FORCE_COOLDOWN_MS = 2 * 60 * 1000; // Protect upstream on manual refresh
const D1_READ_CACHE_MS = 60 * 1000;

interface StoredValuationsPayload {
  items?: IndexValuationItem[];
  checkedAt?: string;
}

interface D1CacheState {
  items: IndexValuationItem[];
  checkedAtMs: number;
  checkedAt: string | null;
  loadedAt: number;
}

export interface LiveValuationsResponse {
  items: IndexValuationItem[];
  checkedAt: string | null;
  mode: "live" | "snapshot" | "static";
}

let d1Cache: D1CacheState | null = null;

function isValidItem(value: unknown): value is IndexValuationItem {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  const pe = v.pe as Record<string, unknown> | undefined;
  const dy = v.dividendYield as Record<string, unknown> | undefined;
  return (
    typeof v.code === "string" &&
    typeof v.name === "string" &&
    typeof v.source === "string" &&
    typeof v.start === "string" &&
    typeof v.end === "string" &&
    typeof v.samples === "number" &&
    typeof pe?.value === "number" &&
    typeof pe?.percentile === "number" &&
    typeof dy?.value === "number" &&
    typeof dy?.percentile === "number"
  );
}

function parseSqliteUtc(ts?: string | null): number {
  if (!ts) return 0;
  const iso = ts.includes("T") ? ts : `${ts.replace(" ", "T")}Z`;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

async function readD1Snapshot(bypassMemCache = false): Promise<D1CacheState | null> {
  if (!isD1Configured()) return null;
  if (!bypassMemCache && d1Cache && Date.now() - d1Cache.loadedAt < D1_READ_CACHE_MS) {
    return d1Cache;
  }
  try {
    const rows = await d1Query<{ payload_json: string; updated_at: string }>(
      "SELECT payload_json, updated_at FROM market_snapshots WHERE snapshot_key = ? LIMIT 1",
      [SNAPSHOT_KEY],
    );
    const row = rows[0];
    if (!row?.payload_json) return null;
    const parsed = JSON.parse(row.payload_json) as StoredValuationsPayload;
    const items = Array.isArray(parsed.items) ? parsed.items.filter(isValidItem) : [];
    const checkedAtMs = parseSqliteUtc(parsed.checkedAt ?? row.updated_at);
    const next: D1CacheState = {
      items: mergeValuationSnapshots(items, STATIC_INDEX_VALUATIONS),
      checkedAtMs,
      checkedAt: parsed.checkedAt ?? (checkedAtMs ? new Date(checkedAtMs).toISOString() : null),
      loadedAt: Date.now(),
    };
    d1Cache = next;
    return next;
  } catch {
    return d1Cache;
  }
}

async function writeD1Snapshot(items: IndexValuationItem[], checkedAt: string): Promise<void> {
  if (!isD1Configured()) return;
  try {
    const payload = JSON.stringify({ items, checkedAt });
    await d1Execute(
      `INSERT INTO market_snapshots (snapshot_key, payload_json, source, updated_at)
       VALUES (?, ?, 'csi-oss', datetime('now'))
       ON CONFLICT(snapshot_key) DO UPDATE SET
         payload_json = excluded.payload_json,
         source = excluded.source,
         updated_at = datetime('now')`,
      [SNAPSHOT_KEY, payload],
    );
    d1Cache = {
      items,
      checkedAtMs: Date.parse(checkedAt),
      checkedAt,
      loadedAt: Date.now(),
    };
  } catch {
    // Keep serving fresh in-memory data even if D1 write fails transiently.
  }
}

export async function getLiveIndexValuations(
  options: { force?: boolean } = {},
): Promise<LiveValuationsResponse> {
  const force = Boolean(options.force);
  const stored = await readD1Snapshot(force);
  const baseItems = stored?.items ?? STATIC_INDEX_VALUATIONS;
  const now = Date.now();
  const minInterval = force ? FORCE_COOLDOWN_MS : NORMAL_REFRESH_MS;
  const storedIsFresh = stored ? now - stored.checkedAtMs < minInterval : false;

  if (stored && storedIsFresh) {
    return {
      items: stored.items,
      checkedAt: stored.checkedAt,
      mode: "snapshot",
    };
  }

  const refreshKey = force ? "market_valuations_force" : "market_valuations";
  const result = await refreshMarketSnapshot<LiveValuationsResponse>(
    refreshKey,
    async () => {
      const liveItems = await fetchAllCsiValuations(8_000);
      if (liveItems.length === 0) return undefined;
      const merged = mergeValuationSnapshots(liveItems, baseItems);
      const checkedAt = new Date().toISOString();
      await writeD1Snapshot(merged, checkedAt);
      return {
        items: merged,
        checkedAt,
        mode: "live",
      };
    },
    minInterval,
  );

  if (result.data) {
    return {
      items: mergeValuationSnapshots(result.data.items, baseItems),
      checkedAt: result.data.checkedAt,
      mode: result.observedAt && Date.now() - result.observedAt < 5_000 ? "live" : "snapshot",
    };
  }

  if (stored) {
    return {
      items: stored.items,
      checkedAt: stored.checkedAt,
      mode: "snapshot",
    };
  }

  return {
    items: STATIC_INDEX_VALUATIONS,
    checkedAt: null,
    mode: "static",
  };
}
