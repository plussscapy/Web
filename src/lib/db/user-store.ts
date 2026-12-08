import { d1Batch, d1Execute, d1Query, isD1Configured, type D1Param } from "@/lib/db/d1-client";
import {
  SITE_CONFIG,
  type MarketColorScheme,
  type ReaderFontSize,
  type ThemeMode,
  type UserAvatarConfig,
} from "@/lib/site-config";

export const MAX_HISTORY_ITEMS = 20;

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
  disabledSourceIds: string[];
  marketBoardIds: string[];
  marketWatchlistIds: string[];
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
  disabledSourceIds?: string[];
  marketBoardIds?: string[];
  marketWatchlistIds?: string[];
}

interface UserProfileRow {
  user_id: string;
  user_name: string;
  avatar_json: string;
  theme: string;
  market_color: string;
  font_size: string;
  auto_summary: number;
  disabled_sources_json: string;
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
    const parsed = JSON.parse(raw) as Partial<UserAvatarConfig>;
    if (parsed && (parsed.type === "preset" || parsed.type === "image")) {
      return {
        type: parsed.type,
        presetId: typeof parsed.presetId === "string" ? parsed.presetId : "cobalt",
        imageDataUrl: typeof parsed.imageDataUrl === "string" ? parsed.imageDataUrl : undefined,
      };
    }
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
    disabledSourceIds: [],
    marketBoardIds: [],
    marketWatchlistIds: [],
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
      sql: `SELECT article_id FROM user_reading_history WHERE user_id = ? ORDER BY viewed_at DESC LIMIT ?`,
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

  return {
    userId,
    userName: profile.user_name || SITE_CONFIG.defaultUserName,
    userAvatar: parseAvatar(profile.avatar_json),
    theme,
    marketColor,
    fontSize,
    autoSummary: Boolean(profile.auto_summary),
    disabledSourceIds: parseJsonArray(profile.disabled_sources_json),
    marketBoardIds: parseJsonArray(profile.market_board_ids_json),
    marketWatchlistIds: parseJsonArray(profile.market_watchlist_json),
    bookmarks,
    historyIds,
    existsInCloud: true,
  };
}

async function ensureUserProfileRow(userId: string): Promise<void> {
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
    return { ...buildDefaultUserState(userId), ...patch };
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
  if (Array.isArray(patch.disabledSourceIds)) {
    updates.push("disabled_sources_json = ?");
    params.push(JSON.stringify(patch.disabledSourceIds));
  }
  if (Array.isArray(patch.marketBoardIds)) {
    updates.push("market_board_ids_json = ?");
    params.push(JSON.stringify(patch.marketBoardIds));
  }
  if (Array.isArray(patch.marketWatchlistIds)) {
    updates.push("market_watchlist_json = ?");
    params.push(JSON.stringify(patch.marketWatchlistIds));
  }

  if (updates.length > 0) {
    updates.push("updated_at = datetime('now')");
    params.push(userId);
    await d1Execute(`UPDATE user_profiles SET ${updates.join(", ")} WHERE user_id = ?`, params);
  }

  return getUserState(userId);
}

export async function toggleUserBookmark(
  userId: string,
  articleId: string
): Promise<{ bookmarked: boolean; bookmarks: string[]; bookmarkCount?: number }> {
  if (!isD1Configured()) {
    return { bookmarked: true, bookmarks: [articleId] };
  }

  await ensureUserProfileRow(userId);

  const existing = await d1Query<{ article_id: string }>(
    `SELECT article_id FROM user_bookmarks WHERE user_id = ? AND article_id = ? LIMIT 1`,
    [userId, articleId]
  );

  const willBookmark = existing.length === 0;

  if (willBookmark) {
    await d1Batch([
      {
        sql: `INSERT OR REPLACE INTO user_bookmarks (user_id, article_id, created_at) VALUES (?, ?, datetime('now'))`,
        params: [userId, articleId],
      },
      {
        sql: `UPDATE articles SET bookmark_count = bookmark_count + 1, updated_at = datetime('now') WHERE id = ?`,
        params: [articleId],
      },
    ]);
  } else {
    await d1Batch([
      {
        sql: `DELETE FROM user_bookmarks WHERE user_id = ? AND article_id = ?`,
        params: [userId, articleId],
      },
      {
        sql: `UPDATE articles SET bookmark_count = MAX(0, bookmark_count - 1), updated_at = datetime('now') WHERE id = ?`,
        params: [articleId],
      },
    ]);
  }

  const [bookmarksRes, countRes] = await d1Batch([
    {
      sql: `SELECT article_id FROM user_bookmarks WHERE user_id = ? ORDER BY created_at DESC`,
      params: [userId],
    },
    {
      sql: `SELECT bookmark_count FROM articles WHERE id = ? LIMIT 1`,
      params: [articleId],
    },
  ]);

  const bookmarks = ((bookmarksRes?.results ?? []) as unknown as IdRow[]).map((r) => r.article_id);
  const countRow = countRes?.results?.[0] as { bookmark_count?: number } | undefined;

  return {
    bookmarked: willBookmark,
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

export async function recordReadingHistory(userId: string, articleId: string): Promise<string[]> {
  if (!isD1Configured()) return [articleId];

  await ensureUserProfileRow(userId);
  await d1Batch([
    {
      sql: `INSERT INTO user_reading_history (user_id, article_id, viewed_at)
            VALUES (?, ?, datetime('now'))
            ON CONFLICT(user_id, article_id) DO UPDATE SET viewed_at = datetime('now')`,
      params: [userId, articleId],
    },
    {
      sql: `DELETE FROM user_reading_history
            WHERE user_id = ?
              AND article_id NOT IN (
                SELECT article_id FROM user_reading_history
                WHERE user_id = ?
                ORDER BY viewed_at DESC
                LIMIT ?
              )`,
      params: [userId, userId, MAX_HISTORY_ITEMS],
    },
  ]);

  const rows = await d1Query<IdRow>(
    `SELECT article_id FROM user_reading_history WHERE user_id = ? ORDER BY viewed_at DESC LIMIT ?`,
    [userId, MAX_HISTORY_ITEMS]
  );
  return rows.map((r) => r.article_id);
}

export async function setReadingHistory(userId: string, articleIds: string[]): Promise<string[]> {
  const uniqueIds = Array.from(
    new Set(articleIds.filter((id) => typeof id === "string" && id))
  ).slice(0, MAX_HISTORY_ITEMS);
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
    { sql: `DELETE FROM user_profiles WHERE user_id = ?`, params: [userId] },
  ]);

  return buildDefaultUserState(userId);
}
