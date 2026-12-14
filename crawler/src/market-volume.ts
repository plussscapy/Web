import type { TrendPoint } from "./types";

export function validVolume(value: unknown): number | undefined {
  const n = typeof value === "string" && /^\d+(?:\.0+)?$/.test(value.trim()) ? Number(value) : value;
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : undefined;
}

// Use the final revision for a minute before differencing cumulative counters.
export function tencentMinutes(symbol: string, date: string, rows: string[]): TrendPoint[] {
  if (!/^\d{8}$/.test(date)) return [];
  const day = `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}`;
  const epoch = Date.parse(day + "T00:00:00Z");
  if (!Number.isFinite(epoch) || new Date(epoch).toISOString().slice(0, 10) !== day) return [];
  const minutes = new Map<string, { value: number; total?: number }>();
  for (const row of rows) {
    const [minute, price, cumulative] = row.trim().split(/\s+/);
    if (!/^(?:[01]\d|2[0-3])[0-5]\d$/.test(minute)) continue;
    // HK index column 3 is rounded turnover in HKD 10,000, not share volume.
    const total = /^(sh|sz)\d{6}$/.test(symbol) ? validVolume(cumulative) : undefined;
    minutes.set(minute, { value: Number(price), total });
  }
  let previous: number | undefined;
  let last = "";
  const points: TrendPoint[] = [];
  const clock = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(2));
  for (const minute of [...minutes.keys()].sort()) {
    const { value, total } = minutes.get(minute)!;
    const adjacent = last && (clock(minute) === clock(last) + 1 ||
      (last === "1130" && (minute === "1301" || (minute === "1300" && total === previous))));
    const base = !last && minute === "0930" ? 0 : adjacent ? previous : undefined;
    const volume = total != null && base != null && total >= base ? total - base : undefined;
    previous = total != null && previous != null && total < previous ? undefined : total;
    last = minute;
    if (!Number.isFinite(value) || value <= 0) continue;
    const label = minute.slice(0, 2) + ":" + minute.slice(2);
    points.push({ time: day + " " + label, label, value, volume, provider: "tencent" });
  }
  return points;
}

export function groupFiveDay(points: TrendPoint[]): TrendPoint[] {
  const buckets = new Map<string, TrendPoint>();
  for (const point of points) {
    const key = point.time.slice(0, 15) + (Number(point.time.at(-1)) >= 5 ? "5" : "0");
    const previous = buckets.get(key);
    const volume = !previous ? point.volume :
      previous.provider !== point.provider || previous.volume == null || point.volume == null ||
      Number(point.time.slice(-2)) !== Number(previous.time.slice(-2)) + 1
        ? undefined : previous.volume + point.volume;
    buckets.set(key, {
      time: point.time, label: point.time.slice(5), value: point.value,
      provider: point.provider, volume,
    });
  }
  return [...buckets.values()];
}

// Never turn an unavailable feed into a day of zero trades. Preserve real zero
// minutes within a series that also reports positive volume.
export function cleanMinutes<T extends { time?: string; volume?: number; provider?: string }>(points: T[], hkIndex = false): T[] {
  const days = new Set(points.filter(p => (validVolume(p.volume) ?? 0) > 0 &&
    !(hkIndex && p.provider === "tencent")).map(p => p.time?.slice(0, 10)));
  return points.map(p => p.volume == null || (days.has(p.time?.slice(0, 10)) &&
    validVolume(p.volume) != null && !(hkIndex && p.provider === "tencent")) ? p : { ...p, volume: undefined });
}

// A closed session's minute bars can exclude auction or late prints. Never
// allocate a discrepancy to a made-up minute. Allow 0.1% feed rounding/revisions.
export function reconcileVolume<T extends { time?: string; volume?: number }>(points: T[], totals: Map<string, number>): T[] {
  const sums = new Map<string, number>();
  for (const p of points) {
    const day = p.time?.slice(0, 10);
    if (day && p.volume != null) sums.set(day, (sums.get(day) ?? 0) + p.volume);
  }
  const rejected = new Set<string>();
  for (const [day, sum] of sums) {
    const total = totals.get(day);
    if (total != null && total > 0 && Math.abs(sum - total) > total * 0.001) rejected.add(day);
  }
  return points.map((p, i) => {
    const day = p.time?.slice(0, 10);
    if (!day || !sums.has(day) || !(Number(totals.get(day)) > 0)) return p;
    const conflict = rejected.has(day);
    const last = points[i + 1]?.time?.slice(0, 10) !== day;
    if (!last && !conflict) return p;
    return {
      ...p, ...(conflict ? { volume: undefined } : {}),
      ...(last ? { volumeCheck: conflict ? "conflict" : "matched" } : {}),
    };
  });
}

// An HK post-close quote is not a later minute bar. Apply the same ordering
// when comparing against an older cached snapshot or a scheduled D1 refresh.
export function trendTime(boardId: string, points?: { time?: string; provider?: string }[]): string {
  const last = points?.at(-1);
  const time = last?.time ?? "";
  if ((boardId === "hsi" || boardId === "hstech") && last?.provider === "tencent" && time.slice(11) > "16:00") {
    return points?.slice().reverse().find(p => p.time?.startsWith(time.slice(0, 10)) && p.time.slice(11) <= "16:00")?.time ?? time.slice(0, 10);
  }
  return time;
}

export function reconcileMainlandClose(selected: TrendPoint[], other: TrendPoint[]): TrendPoint[] {
  const end = selected.at(-1)?.time;
  if (!end?.endsWith(" 15:00") || other.at(-1)?.time !== end ||
      !other.some(p => p.time.endsWith(" 09:30")) || other.some(p => p.volume == null)) return selected;
  const total = other.reduce((sum, p) => sum + (p.volume ?? 0), 0);
  return reconcileVolume(selected, new Map([[end.slice(0, 10), total]]));
}

// A transient failure of the second source must not re-enable a rejected day.
export function retainVolumeCheck<T extends { time?: string; volume?: number; volumeCheck?: "matched" | "conflict" }>(
  next: T[], prior?: T[],
): T[] {
  const last = next.at(-1);
  const saved = prior?.at(-1);
  if (!last || last.volumeCheck || saved?.volumeCheck !== "conflict" || saved.time !== last.time) return next;
  return next.map((point, i) => i === next.length - 1
    ? { ...point, volume: undefined, volumeCheck: "conflict" } : { ...point, volume: undefined });
}
