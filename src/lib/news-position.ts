import { FEED_PERIODS, type FeedFilters } from "./news-feed-filters";
import { SITE_CONFIG } from "./site-config";

export const NEWS_SCROLL_TOP_EVENT = "news:scroll-top";
export const NEWS_SAVE_POSITION_EVENT = "news:save-position";
const STORAGE_KEY = "stock-news:feed-position";

export interface NewsPosition {
  y: number;
  visibleCount: number;
  filters: FeedFilters;
  anchor?: { id: string; offset: number };
}

let lastPosition: NewsPosition | null = null;

export function readNewsPosition(): NewsPosition | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return lastPosition;
    const saved = JSON.parse(raw) as NewsPosition | null;
    const f = saved?.filters;
    if (!saved || !Number.isFinite(saved.y) || saved.y < 0 ||
        !Number.isInteger(saved.visibleCount) || saved.visibleCount < 1 || !f ||
        !SITE_CONFIG.channels.includes(f.channel) || typeof f.onlyPrimary !== "boolean" ||
        !Object.prototype.hasOwnProperty.call(FEED_PERIODS, f.period) ||
        typeof f.startDate !== "string" || typeof f.endDate !== "string") return null;
    if (saved.anchor && (typeof saved.anchor.id !== "string" || !Number.isFinite(saved.anchor.offset))) {
      saved.anchor = undefined;
    }
    return saved;
  } catch {
    return lastPosition;
  }
}

export function saveNewsPosition(position: NewsPosition) {
  lastPosition = position;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(position));
  } catch {
    // The in-memory snapshot still works for navigation in this tab.
  }
}

export function clearNewsPosition() {
  lastPosition = null;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // In-memory state is already cleared.
  }
}
