import type { MarketHistorySnapshot, TrendPoint } from "./types";

// A full 27-board history exceeds D1's single-row size in object form.
// The labels are deterministic for daily and five-day bars.
export function encodeHistory(snapshot: MarketHistorySnapshot) {
  const pack = (rows?: TrendPoint[]) => rows?.map(p =>
    p.open == null ? [p.time, p.value, p.volume, p.provider]
      : [p.time, p.value, p.volume, p.provider, p.open, p.high, p.low]);
  return {
    updatedAt: snapshot.updatedAt,
    format: "bars-v1",
    series: Object.fromEntries(Object.entries(snapshot.series).map(([id, data]) => [
      id, { ...data, daily: pack(data.daily), fiveDay: pack(data.fiveDay) },
    ])),
  };
}

export function decodeHistory(json: string): MarketHistorySnapshot {
  const data = JSON.parse(json);
  if (data.format !== "bars-v1") return data;
  for (const history of Object.values(data.series) as Record<string, unknown>[]) {
    for (const key of ["daily", "fiveDay"]) {
      const rows = history[key];
      if (!Array.isArray(rows)) continue;
      history[key] = rows.map(([time, value, volume, provider, open, high, low]): TrendPoint => ({
        time, label: key === "daily" ? time : time.slice(5), value,
        volume: volume ?? undefined, provider: provider ?? undefined,
        ...(open == null ? {} : { open, high, low }),
      }));
    }
  }
  return { updatedAt: data.updatedAt, series: data.series };
}
