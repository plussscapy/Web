import { ADDITIONAL_A_SHARE_SECTORS } from "./additional-market-boards";
import { cleanMinutes, reconcileVolume, retainVolumeCheck, validVolume } from "./market-volume";
import type { BoardQuotePatch, TrendPoint } from "./types";

export const THS_SECTORS = ADDITIONAL_A_SHARE_SECTORS.filter(s => s.provider === "ths");
type Sector = typeof THS_SECTORS[number];
export const thsSector = (id: string) => THS_SECTORS.find(s => s.id === id);
export const THS_SOURCE = "同花顺";
type Payload = Record<string, unknown>;
type ThsQuote = BoardQuotePatch & { quoteSource: typeof THS_SOURCE };
export type ThsFeed = { quote: ThsQuote; points: TrendPoint[] };

function record(value: unknown): Payload | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Payload : undefined;
}

// Match the complete callback, including the exchange and requested codes.
// Never evaluate JavaScript received from a quote provider.
export function parseThsResponse(text: string, path: string): Payload {
  const prefix = "quotebridge_" + path.replace(/[\/,]/g, "_") + "(";
  const body = text.trim().replace(/;$/, "");
  if (!body.startsWith(prefix) || !body.endsWith(")")) throw new Error("THS callback mismatch");
  const data = record(JSON.parse(body.slice(prefix.length, -1)));
  if (!data) throw new Error("Invalid THS response");
  return data;
}

async function request(path: string, timeout: number, alternate?: string): Promise<Payload> {
  const res = await fetch(`https://d.10jqka.com.cn/${path}.js`, {
    headers: { "User-Agent": "Mozilla/5.0", Referer: "https://q.10jqka.com.cn/" },
    cache: "no-store", signal: AbortSignal.timeout(timeout),
  });
  if (alternate && [502, 503, 504].includes(res.status)) {
    await res.body?.cancel();
    return request(alternate, timeout);
  }
  if (!res.ok) throw new Error(`THS HTTP ${res.status}`);
  return parseThsResponse(await res.text(), path);
}

function dateOf(raw: unknown) {
  if (typeof raw !== "string" || !/^\d{8}$/.test(raw)) return;
  const day = raw.slice(0, 4) + "-" + raw.slice(4, 6) + "-" + raw.slice(6);
  const epoch = Date.parse(day);
  if (Number.isFinite(epoch) && new Date(epoch).toISOString().startsWith(day)) return day;
}

function positive(raw: unknown) {
  const n = typeof raw === "number" || typeof raw === "string" ? Number(raw) : 0;
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function minuteOf(raw: string) {
  if (!/^\d{2}[0-5]\d$/.test(raw) ||
      !((raw >= "0930" && raw <= "1130") || (raw >= "1300" && raw <= "1500"))) return;
  return raw.slice(0, 2) + ":" + raw.slice(2);
}

export function parseThsFeed(sector: Sector, batch: Payload, today?: Payload): ThsFeed | undefined {
  const key = "48_" + sector.code;
  const feed = record(batch[key]);
  const date = dateOf(feed?.date);
  const prevClose = positive(feed?.pre);
  if (!feed || feed.name !== sector.name || !date || !prevClose || typeof feed.data !== "string") return;
  const rows = new Map<string, TrendPoint>();
  for (const row of feed.data.split(";")) {
    // Clock, index level, traded value (CNY), average, shares in this minute.
    const [clock, close, , , shares] = row.split(",");
    const label = minuteOf(clock);
    const value = positive(close);
    if (!label || !value) continue;
    rows.set(label, { label, time: date + " " + label, value, volume: validVolume(shares), provider: "ths" });
  }
  let points = cleanMinutes([...rows.values()].sort((a, b) => a.time.localeCompare(b.time)));
  const last = points.at(-1);
  if (!last) return;
  const price = last.value;
  const change = Number((price - prevClose).toFixed(3));
  const quote: ThsQuote = {
    id: sector.id, quoteSource: THS_SOURCE, updatedAt: last.time + ":00",
    price, prevClose, change, changePct: Number(((price / prevClose - 1) * 100).toFixed(2)),
    open: points[0].label === "09:30" ? points[0].value : 0, high: 0, low: 0,
  };
  // Minute closes cannot establish the day's high or low.
  const bar = record(today?.[key]);
  if (bar && bar.name === sector.name && dateOf(bar["1"]) === date && positive(bar["11"]) === price) {
    const [open, high, low] = ["7", "8", "9"].map(k => positive(bar[k]));
    if (low && low <= Math.min(open, price) && high >= Math.max(open, price)) {
      Object.assign(quote, { open, high, low, amplitude: ((high - low) / prevClose * 100).toFixed(2) + "%" });
    }
    const amount = positive(bar["19"]);
    if (amount) quote.turnover = (amount / 1e8).toFixed(2) + " 亿";
    const total = validVolume(bar["13"]);
    if (last.label === "15:00" && total) points = reconcileVolume(points, new Map([[date, total]]));
  }
  return { quote, points };
}

// The supplemental daily endpoint can fail independently of the time feed.
// Keep a verified bar only for exactly the same trading minute and price.
export function mergeThsFeed(feed: ThsFeed, previous?: ThsFeed): ThsFeed {
  if (!previous || feed.quote.updatedAt > previous.quote.updatedAt) return feed;
  if (feed.quote.updatedAt < previous.quote.updatedAt) return previous;
  const old = previous.quote;
  const quote = feed.quote;
  if (old.price === quote.price && old.prevClose === quote.prevClose && old.high && !quote.high) {
    return previous;
  }
  return { quote, points: retainVolumeCheck(feed.points, previous.points) };
}

export async function fetchThsFeeds(sectors: Sector[] = THS_SECTORS, timeout = 7500) {
  const codes = sectors.map(s => "48_" + s.code).join(",");
  const batch = await request(`v6/time/${codes}/last`, timeout, `v2/time/${codes}/last`);
  const feeds: Record<string, ThsFeed> = {};
  await Promise.all(sectors.map(async sector => {
    if (!batch["48_" + sector.code]) return;
    const bar = await request(`v6/line/48_${sector.code}/00/today`, timeout).catch(() => undefined);
    const feed = parseThsFeed(sector, batch, bar);
    if (feed) feeds[sector.id] = feed;
  }));
  return feeds;
}

export function parseThsHistory(sector: Sector, feed: Payload, fiveDay: boolean): TrendPoint[] {
  if (feed.name !== sector.name || typeof feed.data !== "string") return [];
  const bars = new Map<string, TrendPoint>();
  for (const row of feed.data.split(";")) {
    const [stamp, o, h, l, c, shares] = row.split(",");
    const day = dateOf(stamp.slice(0, 8));
    const clock = minuteOf(stamp.slice(8));
    if (!day || (fiveDay ? !clock || Number(stamp.slice(-2)) % 5 !== 0 : stamp.length !== 8)) continue;
    const [open, high, low, value] = [o, h, l, c].map(positive);
    if (!low || low > Math.min(open, value) || high < Math.max(open, value)) continue;
    const time = fiveDay ? day + " " + clock : day;
    bars.set(time, {
      time, label: fiveDay ? time.slice(5) : day, value, volume: validVolume(shares), provider: "ths",
      ...(fiveDay ? {} : { open, high, low }),
    });
  }
  const points = [...bars.values()].sort((a, b) => a.time.localeCompare(b.time));
  if (!fiveDay) return points.slice(-390);
  const days = new Set([...new Set(points.map(p => p.time.slice(0, 10)))].slice(-5));
  return cleanMinutes(points.filter(p => days.has(p.time.slice(0, 10))));
}

export async function fetchThsHistory(sector: Sector, fiveDay: boolean) {
  const prefix = `v6/line/48_${sector.code}/${fiveDay ? "30" : "00"}/last`;
  const data = await request(prefix + (fiveDay ? 240 : 390), 5000, prefix + 1200);
  return parseThsHistory(sector, data, fiveDay);
}
