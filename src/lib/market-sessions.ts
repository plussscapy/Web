import type { MarketIndexData, TrendPoint, WatchlistItem } from "./market-data";

type MarketId = "mainland" | "hong-kong" | "us" | "japan" | "korea";

interface Segment {
  id: string;
  label: string;
  hours?: string;
  windows: ReadonlyArray<readonly [string, string]>;
}

interface MarketSchedule {
  timeZone: string;
  timeZoneLabel: string;
  close: string;
  chartOffsetMinutes?: number;
  segments: readonly Segment[];
}

type BoardVenue = Pick<MarketIndexData, "id" | "market">;

const SCHEDULES: Record<MarketId, MarketSchedule> = {
  mainland: {
    timeZone: "Asia/Shanghai",
    timeZoneLabel: "北京时间",
    close: "15:00",
    segments: [
      { id: "opening", label: "开盘竞价成交", windows: [["09:25", "09:29"]] },
      { id: "morning", label: "上午盘", windows: [["09:30", "11:30"]] },
      { id: "afternoon", label: "下午盘", hours: "13:00–14:57", windows: [["13:00", "14:56"]] },
      { id: "closing", label: "收盘竞价", windows: [["14:57", "15:00"]] },
    ],
  },
  "hong-kong": {
    timeZone: "Asia/Hong_Kong",
    timeZoneLabel: "香港时间",
    close: "16:10",
    segments: [
      { id: "opening", label: "开市前时段", hours: "09:00–09:30", windows: [["09:00", "09:29"]] },
      { id: "morning", label: "上午盘", windows: [["09:30", "12:00"]] },
      { id: "afternoon", label: "下午盘", hours: "13:00–16:00", windows: [["13:00", "15:59"]] },
      { id: "closing", label: "收市竞价", hours: "16:00–16:08/16:10", windows: [["16:00", "16:10"]] },
    ],
  },
  us: {
    timeZone: "America/New_York",
    timeZoneLabel: "美东时间",
    close: "16:00",
    segments: [
      { id: "regular", label: "盘中分时", windows: [["09:30", "16:00"]] },
    ],
  },
  japan: {
    timeZone: "Asia/Tokyo",
    timeZoneLabel: "东京时间",
    close: "15:30",
    chartOffsetMinutes: 60,
    segments: [
      { id: "morning", label: "上午盘", windows: [["09:00", "11:30"]] },
      { id: "afternoon", label: "下午盘", hours: "12:30–15:25", windows: [["12:30", "15:24"]] },
      { id: "closing", label: "收盘竞价", windows: [["15:25", "15:30"]] },
    ],
  },
  korea: {
    timeZone: "Asia/Seoul",
    timeZoneLabel: "首尔时间",
    close: "15:30",
    chartOffsetMinutes: 60,
    segments: [
      { id: "opening", label: "开盘集合竞价", hours: "08:30–09:00", windows: [["08:30", "08:59"]] },
      { id: "regular", label: "盘中分时", hours: "09:00–15:20", windows: [["09:00", "15:19"]] },
      { id: "closing", label: "收盘集合竞价", windows: [["15:20", "15:30"]] },
    ],
  },
};

function marketId(board: BoardVenue): MarketId {
  if (board.id === "n225") return "japan";
  if (board.id === "ks11") return "korea";
  if (board.market === "港股") return "hong-kong";
  if (board.market === "美股") return "us";
  return "mainland";
}

function scheduleFor(board: BoardVenue): MarketSchedule {
  return SCHEDULES[marketId(board)];
}

export function watchVenue(item: WatchlistItem): BoardVenue {
  const id = item.id.replace(/^idx-/, "");
  const market = item.group === "美股" ? "美股" : item.marketTag === "HK" ? "港股" : "A股";
  return { id, market };
}

export function venueLabel(board: BoardVenue) {
  return scheduleFor(board).timeZoneLabel;
}

function displayWindows(windows: Segment["windows"]): string {
  return windows.map(([start, end]) => `${start}–${end}`).join(" / ");
}

function inWindow(clock: string, windows: Segment["windows"]): boolean {
  return windows.some(([start, end]) => start <= end
    ? clock >= start && clock <= end
    : clock >= start || clock <= end);
}

export function toMarketLocalPoints(board: BoardVenue, points: TrendPoint[]): TrendPoint[] {
  const offset = scheduleFor(board).chartOffsetMinutes;
  if (!offset) return points;
  // The Japan and Korea providers in the crawler store minute bars in Beijing time.
  return points.map((point) => {
    if (!point.time || point.time.length !== 16) return point;
    const epoch = Date.parse(point.time.replace(" ", "T") + ":00Z");
    if (!Number.isFinite(epoch)) return point;
    const time = new Date(epoch + offset * 60_000).toISOString().slice(0, 16).replace("T", " ");
    return { ...point, time, label: point.label.length === 5 ? time.slice(11) : time.slice(5) };
  });
}

function pointClock(point: TrendPoint): string {
  return point.time?.slice(11, 16) ?? point.label;
}

export function filterBoardIntraday(board: BoardVenue, points: TrendPoint[]): TrendPoint[] {
  const venue = marketId(board);
  const segments = scheduleFor(board).segments;
  return points.filter((point) => {
    if (!point.time || !Number.isFinite(point.value) || point.value <= 0) return false;
    if (venue === "mainland" && pointClock(point) < "09:30") return pointClock(point) >= "09:25" && (point.volume ?? 0) > 0;
    if (venue === "hong-kong" && point.provider === "tencent" && pointClock(point) > "16:10") return false;
    if (venue !== "mainland" && venue !== "us") return true;
    return segments.some(({ windows }) => inWindow(pointClock(point), windows));
  });
}

export function getMarketSessions(board: MarketIndexData) {
  const schedule = scheduleFor(board);
  const points = toMarketLocalPoints(board, filterBoardIntraday(board, board.series["1d"]));
  const segments = marketId(board) === "us" ? schedule.segments : [];
  return {
    timeZoneLabel: schedule.timeZoneLabel,
    options: [
      {
        id: "all",
        label: "全日分时",
        hours: marketId(board) === "mainland"
          ? "09:25–11:30 / 13:00–15:00"
          : marketId(board) === "us" ? "09:30–16:00 常规盘"
          : `${schedule.segments[0].windows[0][0]}–${schedule.close}`,
        points,
      },
      ...segments.map(({ id, label, hours, windows }) => ({
        id,
        label,
        hours: hours ?? displayWindows(windows),
        points: points.filter((point) => inWindow(pointClock(point), windows)),
      })),
    ],
  };
}

export function marketTradingDate(board: BoardVenue, point: TrendPoint): string | undefined {
  if (!point.time || point.time.length !== 16) return undefined;
  return toMarketLocalPoints(board, [point])[0].time?.slice(0, 10);
}

export function regularMarketPoints(board: BoardVenue, points: TrendPoint[]): TrendPoint[] {
  const segments = scheduleFor(board).segments.filter(({ id }) => (
    id === "morning" || id === "afternoon" || id === "regular" || id === "closing"
  ));
  const localPoints = toMarketLocalPoints(board, points);
  return points.filter((point, index) => {
    const clock = pointClock(localPoints[index]);
    return (marketId(board) === "mainland" && clock >= "09:25" && clock < "09:30" && (point.volume ?? 0) > 0) ||
      segments.some(({ windows }) => inWindow(clock, windows));
  });
}

export function marketLocalTime(board: BoardVenue, timestamp?: string): string {
  const epoch = timestamp ? Date.parse(timestamp) : NaN;
  if (!Number.isFinite(epoch)) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: scheduleFor(board).timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(epoch).reduce((parts, item) => {
    parts[item.type] = item.value;
    return parts;
  }, {} as Record<string, string>);
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

export function confirmedOfficialClose(
  board: BoardVenue,
  daily: TrendPoint[] | undefined,
  observedAt?: string,
): MarketIndexData["officialClose"] {
  if (!daily?.length) return undefined;
  const schedule = scheduleFor(board);
  const observedLocal = marketLocalTime(board, observedAt);
  const bar = daily.at(-1);
  if (!bar?.time) return undefined;
  // The latest daily bar may be open. Earlier daily bars already have a following trading day.
  const completed = observedLocal > `${bar.time} ${schedule.close}` ? bar : daily.at(-2);
  if (!completed?.time || !Number.isFinite(completed.value) || completed.value <= 0) return undefined;
  return {
    date: completed.time,
    price: completed.value,
    source: completed.provider === "ths" ? "同花顺" : completed.provider === "tencent" ? "腾讯财经" : completed.provider === "yahoo" ? "Yahoo Finance" : completed.provider === "eastmoney" ? "东方财富" : "来源未标注",
  };
}

// Quote timestamps are exchange-local. Poll success alone does not imply a fresh quote.
export function quoteStatus(board: BoardVenue & Pick<MarketIndexData, "updatedAt" | "price" | "quoteMode">, now: string) {
  if (board.quoteMode === "unavailable" || !(board.price > 0)) return "暂无报价";
  const stamp = board.updatedAt.slice(0, 16);
  if (!/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(stamp)) return "时间未知";
  if (!now || board.quoteMode === "snapshot") return "快照";
  const local = marketLocalTime(board, now);
  const date = stamp.slice(0, 10);
  const clock = stamp.slice(11);
  const schedule = scheduleFor(board);
  if (stamp > local) return "时间待核";
  if (date !== local.slice(0, 10)) return "历史";
  if (clock >= schedule.close) return "已收盘";
  const current = local.slice(11);
  if (current >= schedule.close) return "收盘待更新";
  if (!schedule.segments.some(s => inWindow(current, s.windows))) {
    return current < schedule.segments[0].windows[0][0] ? "盘前" : "休市";
  }
  const minute = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  const lag = minute(current) - minute(clock);
  if (lag > 2) return lag >= 60 ? "延迟超1小时" : "延迟" + lag + "分";
  return "交易中";
}
