import { d1Batch, d1Execute, d1Query, isD1Configured, type D1Param } from "@/lib/db/d1-client";
import { normalizeUserAvatar } from "@/lib/db/user-avatar";
import {
  SITE_CONFIG,
  type MarketColorScheme,
  type ReaderFontSize,
  type ThemeMode,
  type UserAvatarConfig,
} from "@/lib/site-config";
import { MAX_HISTORY_ITEMS, recentArticleIds } from "@/lib/reading-history";
import {
  decodeWatchlist, readWatchlist, replaceLegacyWatchlist, updateWatchlist, watchlistLegacyIds,
  type Watchlist, type WatchlistOperation,
} from "@/lib/watchlist";

export const DEFAULT_USER_AVATAR: UserAvatarConfig = {
  type: "preset",
  presetId: "cobalt",
};

export interface CloudUserState {
  userId: string;
  userName: string;
  userAvatar: UserAvatarConfig;
  theme: ThemeMode;
  marketColor: MarketColorScheme;
  fontSize: ReaderFontSize;
  autoSummary: boolean;
  marketBoardIds: string[];
  marketWatchlistIds: string[];
  marketWatchlist: Watchlist | null;
  bookmarks: string[];
  historyIds: string[];
  existsInCloud: boolean;
}

export interface UserProfilePatch {
  userName?: string;
  userAvatar?: UserAvatarConfig;
  theme?: ThemeMode;
  marketColor?: MarketColorScheme;
  fontSize?: ReaderFontSize;
  autoSummary?: boolean;
  marketBoardIds?: string[];
  marketWatchlistIds?: string[];
  marketWatchlist?: Watchlist;
}

interface UserProfileRow {
  user_id: string;
  user_name: string;
  avatar_json: string;
  theme: string;
  market_color: string;
  font_size: string;
  auto_summary: number;
  market_board_ids_json: string;
  market_watchlist_json: string;
}

interface IdRow {
  article_id: string;
}

function parseJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function parseAvatar(raw: string | null | undefined): UserAvatarConfig {
  if (!raw) return DEFAULT_USER_AVATAR;
  try {
    return normalizeUserAvatar(JSON.parse(raw)) ?? DEFAULT_USER_AVATAR;
  } catch {
    // fallback
  }
  return DEFAULT_USER_AVATAR;
}

export function buildDefaultUserState(userId: string): CloudUserState {
  return {
    userId,
    userName: SITE_CONFIG.defaultUserName,
    userAvatar: DEFAULT_USER_AVATAR,
    theme: "light",
    marketColor: "cn",
    fontSize: "normal",
    autoSummary: true,
    marketBoardIds: [],
    marketWatchlistIds: [],
    marketWatchlist: null,
    bookmarks: [],
    historyIds: [],
    existsInCloud: false,
  };
}

export async function getUserState(userId: string): Promise<CloudUserState> {
  if (!isD1Configured()) {
    return buildDefaultUserState(userId);
  }

  const [profileRes, bookmarksRes, historyRes] = await d1Batch([
    {
      sql: `SELECT * FROM user_profiles WHERE user_id = ? LIMIT 1`,
      params: [userId],
    },
    {
      sql: `SELECT article_id FROM user_bookmarks WHERE user_id = ? ORDER BY created_at DESC`,
      params: [userId],
    },
    {
      sql: `SELECT article_id FROM user_reading_history WHERE user_id = ? ORDER BY viewed_at DESC, rowid DESC LIMIT ?`,
      params: [userId, MAX_HISTORY_ITEMS],
    },
  ]);

  const profile =
    (profileRes?.results?.[0] as unknown as UserProfileRow | undefined) ?? undefined;
  const bookmarks = ((bookmarksRes?.results ?? []) as unknown as IdRow[]).map((r) => r.article_id);
  const historyIds = ((historyRes?.results ?? []) as unknown as IdRow[]).map((r) => r.article_id);

  if (!profile) {
    return {
      ...buildDefaultUserState(userId),
      bookmarks,
      historyIds,
      existsInCloud: bookmarks.length > 0 || historyIds.length > 0,
    };
  }

  const theme: ThemeMode =
    profile.theme === "dark" || profile.theme === "system" ? profile.theme : "light";
  const marketColor: MarketColorScheme = profile.market_color === "global" ? "global" : "cn";
  const fontSize: ReaderFontSize = profile.font_size === "large" ? "large" : "normal";
  const marketWatchlist = decodeWatchlist(profile.market_watchlist_json);

  return {
    userId,
    userName: profile.user_name || SITE_CONFIG.defaultUserName,
    userAvatar: parseAvatar(profile.avatar_json),
    theme,
    marketColor,
    fontSize,
    autoSummary: Boolean(profile.auto_summary),
    marketBoardIds: parseJsonArray(profile.market_board_ids_json),
    marketWatchlistIds: watchlistLegacyIds(marketWatchlist),
    marketWatchlist,
    bookmarks,
    historyIds,
    existsInCloud: true,
  };
}

export async function ensureUserProfileRow(userId: string): Promise<void> {
  await d1Execute(
    `INSERT OR IGNORE INTO user_profiles (user_id, user_name, avatar_json) VALUES (?, ?, ?)`,
    [userId, SITE_CONFIG.defaultUserName, JSON.stringify(DEFAULT_USER_AVATAR)]
  );
}

export async function patchUserProfile(
  userId: string,
  patch: UserProfilePatch
): Promise<CloudUserState> {
  if (!isD1Configured()) {
    const marketWatchlist = patch.marketWatchlist ?? readWatchlist(patch.marketWatchlistIds);
    return {
      ...buildDefaultUserState(userId), ...patch, marketWatchlist,
      marketWatchlistIds: watchlistLegacyIds(marketWatchlist),
    };
  }

  await ensureUserProfileRow(userId);

  const updates: string[] = [];
  const params: D1Param[] = [];

  if (typeof patch.userName === "string") {
    updates.push("user_name = ?");
    params.push(patch.userName.trim() || SITE_CONFIG.defaultUserName);
  }
  if (patch.userAvatar) {
    updates.push("avatar_json = ?");
    params.push(JSON.stringify(patch.userAvatar));
  }
  if (patch.theme === "light" || patch.theme === "dark" || patch.theme === "system") {
    updates.push("theme = ?");
    params.push(patch.theme);
  }
  if (patch.marketColor === "cn" || patch.marketColor === "global") {
    updates.push("market_color = ?");
    params.push(patch.marketColor);
  }
  if (patch.fontSize === "normal" || patch.fontSize === "large") {
    updates.push("font_size = ?");
    params.push(patch.fontSize);
  }
  if (typeof patch.autoSummary === "boolean") {
    updates.push("auto_summary = ?");
    params.push(patch.autoSummary ? 1 : 0);
  }
  if (Array.isArray(patch.marketBoardIds)) {
    updates.push("market_board_ids_json = ?");
    params.push(JSON.stringify(patch.marketBoardIds));
  }
  if (patch.marketWatchlist || Array.isArray(patch.marketWatchlistIds)) {
    updates.push("market_watchlist_json = ?");
    const watchlist = patch.marketWatchlist ?? readWatchlist(patch.marketWatchlistIds);
    params.push(JSON.stringify(watchlist ?? []));
  }

  if (updates.length > 0) {
    updates.push("updated_at = datetime('now')");
    params.push(userId);
    await d1Execute(`UPDATE user_profiles SET ${updates.join(", ")} WHERE user_id = ?`, params);
  }

  return getUserState(userId);
}

export async function applyWatchlistOperation(userId: string, operation: WatchlistOperation | string[]): Promise<"ok" | "capacity" | "conflict"> {
  await ensureUserProfileRow(userId);
  for (let attempt = 0; attempt < 3; attempt++) {
    const [profile] = await d1Query<Pick<UserProfileRow, "market_watchlist_json">>(
      "SELECT market_watchlist_json FROM user_profiles WHERE user_id = ?", [userId],
    );
    if (!profile) return "conflict";
    const current = profile.market_watchlist_json;
    const list = decodeWatchlist(current);
    const next = Array.isArray(operation) ? replaceLegacyWatchlist(list, operation) : updateWatchlist(list, operation);
    if (next === undefined) return "capacity";
    const [saved] = await d1Query<Pick<UserProfileRow, "user_id">>(
      `UPDATE user_profiles SET market_watchlist_json = ?, updated_at = datetime('now')
       WHERE user_id = ? AND market_watchlist_json = ? RETURNING user_id`,
      [JSON.stringify(next ?? []), userId, current],
    );
    if (saved) return "ok";
  }
  return "conflict";
}

export async function toggleUserBookmark(
  userId: string,
  articleId: string,
  bookmarked?: boolean,
): Promise<{ bookmarked: boolean; bookmarks: string[]; bookmarkCount?: number }> {
  if (!isD1Configured()) {
    const next = bookmarked ?? true;
    return { bookmarked: next, bookmarks: next ? [articleId] : [] };
  }

  await ensureUserProfileRow(userId);

  const willBookmark = bookmarked ?? (await d1Query<IdRow>(
    "SELECT article_id FROM user_bookmarks WHERE user_id = ? AND article_id = ? LIMIT 1",
    [userId, articleId],
  )).length === 0;

  const [, bookmarksRes, countRes] = await d1Batch([
    {
      sql: willBookmark
        ? "INSERT OR IGNORE INTO user_bookmarks (user_id, article_id) VALUES (?, ?)"
        : "DELETE FROM user_bookmarks WHERE user_id = ? AND article_id = ?",
      params: [userId, articleId],
    },
    {
      sql: `SELECT article_id FROM user_bookmarks WHERE user_id = ? ORDER BY created_at DESC`,
      params: [userId],
    },
    {
      sql: `SELECT COUNT(*) AS bookmark_count FROM user_bookmarks WHERE article_id = ?`,
      params: [articleId],
    },
  ]);

  const bookmarks = ((bookmarksRes?.results ?? []) as unknown as IdRow[]).map((r) => r.article_id);
  const countRow = countRes?.results?.[0] as { bookmark_count?: number } | undefined;

  return {
    bookmarked: bookmarks.includes(articleId),
    bookmarks,
    bookmarkCount:
      typeof countRow?.bookmark_count === "number" ? countRow.bookmark_count : undefined,
  };
}

export async function setUserBookmarks(userId: string, articleIds: string[]): Promise<string[]> {
  const uniqueIds = Array.from(new Set(articleIds.filter((id) => typeof id === "string" && id)));
  if (!isD1Configured()) return uniqueIds;

  await ensureUserProfileRow(userId);
  const statements = [
    { sql: `DELETE FROM user_bookmarks WHERE user_id = ?`, params: [userId] as D1Param[] },
    ...uniqueIds.map((id, index) => ({
      sql: `INSERT OR REPLACE INTO user_bookmarks (user_id, article_id, created_at) VALUES (?, ?, datetime('now', ?))`,
      params: [userId, id, `-${index} seconds`] as D1Param[],
    })),
  ];
  await d1Batch(statements);
  return uniqueIds;
}

export async function clearUserBookmarks(userId: string): Promise<void> {
  if (!isD1Configured()) return;
  await d1Execute(`DELETE FROM user_bookmarks WHERE user_id = ?`, [userId]);
}

export async function recordReadingHistory(userId: string, articleId: string) {
  if (!isD1Configured()) return { historyIds: [articleId] };

  await ensureUserProfileRow(userId);
  const [, , result, count] = await d1Batch<IdRow | { bookmark_count: number }>([
    {
      sql: `INSERT OR REPLACE INTO user_reading_history (user_id, article_id, viewed_at)
            VALUES (?, ?, strftime('%Y-%m-%d %H:%M:%f', 'now'))`,
      params: [userId, articleId],
    },
    {
      sql: `DELETE FROM user_reading_history
            WHERE user_id = ?
              AND article_id NOT IN (
                SELECT article_id FROM user_reading_history
                WHERE user_id = ?
                ORDER BY viewed_at DESC, rowid DESC
                LIMIT ?
              )`,
      params: [userId, userId, MAX_HISTORY_ITEMS],
    },
    {
      sql: `SELECT article_id FROM user_reading_history WHERE user_id = ? ORDER BY viewed_at DESC, rowid DESC LIMIT ?`,
      params: [userId, MAX_HISTORY_ITEMS],
    },
    {
      sql: "SELECT COUNT(*) AS bookmark_count FROM user_bookmarks WHERE article_id = ?",
      params: [articleId],
    },
  ]);
  return {
    historyIds: (result.results as IdRow[]).map((row) => row.article_id),
    bookmarkCount: (count.results[0] as { bookmark_count: number } | undefined)?.bookmark_count,
  };
}

export async function setReadingHistory(userId: string, articleIds: string[]): Promise<string[]> {
  const uniqueIds = recentArticleIds(articleIds);
  if (!isD1Configured()) return uniqueIds;

  await ensureUserProfileRow(userId);
  const statements = [
    { sql: `DELETE FROM user_reading_history WHERE user_id = ?`, params: [userId] as D1Param[] },
    ...uniqueIds.map((id, index) => ({
      sql: `INSERT OR REPLACE INTO user_reading_history (user_id, article_id, viewed_at) VALUES (?, ?, datetime('now', ?))`,
      params: [userId, id, `-${index} seconds`] as D1Param[],
    })),
  ];
  await d1Batch(statements);
  return uniqueIds;
}

export async function clearReadingHistory(userId: string): Promise<void> {
  if (!isD1Configured()) return;
  await d1Execute(`DELETE FROM user_reading_history WHERE user_id = ?`, [userId]);
}

export async function resetUserState(userId: string): Promise<CloudUserState> {
  if (!isD1Configured()) {
    return buildDefaultUserState(userId);
  }

  await d1Batch([
    { sql: `DELETE FROM user_bookmarks WHERE user_id = ?`, params: [userId] },
    { sql: `DELETE FROM user_reading_history WHERE user_id = ?`, params: [userId] },
    {
      sql: `INSERT INTO user_profiles (user_id, user_name, avatar_json) VALUES (?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
              user_name = excluded.user_name, avatar_json = excluded.avatar_json,
              theme = excluded.theme, market_color = excluded.market_color, font_size = excluded.font_size,
              auto_summary = excluded.auto_summary, market_board_ids_json = excluded.market_board_ids_json,
              market_watchlist_json = excluded.market_watchlist_json, updated_at = datetime('now')`,
      params: [userId, SITE_CONFIG.defaultUserName, JSON.stringify(DEFAULT_USER_AVATAR)],
    },
  ]);

  return { ...buildDefaultUserState(userId), existsInCloud: true };
}
