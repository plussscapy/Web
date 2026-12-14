export const MARKET_REFRESH_MS = 1_000;

interface Snapshot<T> {
  data?: T;
  nextAttemptAt: number;
  observedAt?: number;
  refreshing?: boolean;
}

// Keep only plain data in the isolate. A Worker request cannot await an I/O
// promise created by a different request.
const snapshots = new Map<string, Snapshot<unknown>>();

export async function refreshMarketSnapshot<T>(
  key: string,
  refresh: (previous?: T) => Promise<T | undefined>,
  interval = MARKET_REFRESH_MS,
): Promise<Snapshot<T>> {
  const now = Date.now();
  const previous = snapshots.get(key) as Snapshot<T> | undefined;
  if (previous && (previous.refreshing || previous.nextAttemptAt > now)) return previous;

  snapshots.set(key, { ...previous, refreshing: true, nextAttemptAt: now + interval });
  let data: T | undefined;
  try {
    data = await refresh(previous?.data);
  } catch {
    // Retain the last source observation when a provider cannot be reached.
  }
  const next = {
    data: data ?? previous?.data,
    // Use clock-second boundaries for live requests so small network jitter
    // doesn't push an otherwise on-time poll into a second-second wait.
    nextAttemptAt: interval === MARKET_REFRESH_MS
      ? now - (now % interval) + interval
      : now + (data === undefined ? Math.min(interval, 5_000) : interval),
    observedAt: data === undefined ? previous?.observedAt : Date.now(),
  };
  snapshots.set(key, next);
  return next;
}
