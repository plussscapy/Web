import type { Channel } from "./site-config";

export const FEED_PERIODS = {
  all: "不限时间",
  last7: "近7天",
  last15: "近15天",
  custom: "自选区间",
} as const;

export interface FeedFilters {
  channel: Channel;
  onlyPrimary: boolean;
  period: keyof typeof FEED_PERIODS;
  startDate: string;
  endDate: string;
}

export const DEFAULT_FEED_FILTERS: FeedFilters = {
  channel: "全部",
  onlyPrimary: false,
  period: "all",
  startDate: "",
  endDate: "",
};

const DAY_MS = 24 * 60 * 60 * 1000;
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;

export function getFeedDateRange({ period, startDate, endDate }: FeedFilters, now: number) {
  if (period === "all") return null;

  if (period === "custom") {
    return {
      start: Date.parse(`${startDate}T00:00:00+08:00`),
      end: Date.parse(`${endDate}T00:00:00+08:00`) + DAY_MS,
    };
  }

  const today = Math.floor((now + BEIJING_OFFSET_MS) / DAY_MS) * DAY_MS - BEIJING_OFFSET_MS;
  const days = period === "last7" ? 7 : 15;
  return { start: today - (days - 1) * DAY_MS, end: today + DAY_MS };
}
