import type { TrendPoint } from "./market-data";

// The chart uses equally spaced observations, including across market breaks.
// Pick actual observations for the time labels instead of interpolating wall time.
export function trendWindow(
  rows: readonly { point: TrendPoint }[],
  from: number,
  to: number,
) {
  const start = Math.max(0, Math.round(from));
  const end = Math.min(rows.length - 1, Math.round(to));
  if (start > end) return null;
  let high = rows[start].point.value;
  let low = high;
  for (let i = start + 1; i <= end; i++) {
    high = Math.max(high, rows[i].point.value);
    low = Math.min(low, rows[i].point.value);
  }
  const stamp = (index: number) => rows[index].point.time!;
  const first = stamp(start);
  const middle = stamp(Math.floor((start + end) / 2));
  const last = stamp(end);
  const day = (time: string) => time.slice(0, 10);
  const showDates = day(first) !== day(last) || first.length === 10;
  const label = (time: string) => showDates ? time.slice(5, 10) : time.slice(11, 16);
  const center = label(middle);
  const times = start === end ? ["", center, ""] : [
    label(first),
    center === label(first) || center === label(last) ? "" : center,
    label(last),
  ];
  return { high, low, times };
}
