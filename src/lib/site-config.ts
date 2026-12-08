export const SITE_CONFIG = {
  name: "股市资讯",
  badge: "MARKETS",
  version: "v1.0",
  defaultUserName: "读者",
  tagline: "汇集多源最新股市与财经动态，优先呈现交易所、监管与公司官方信息。",
  channels: ["全部", "A股", "港股", "美股", "宏观政策", "财报研报"] as const,
  storageKeys: {
    theme: "stock-news:theme",
    bookmarks: "stock-news:bookmarks",
    userName: "stock-news:username",
    userAvatar: "stock-news:avatar",
    disabledSources: "stock-news:disabled-sources",
    marketColor: "stock-news:market-color",
    fontSize: "stock-news:font-size",
    autoSummary: "stock-news:auto-summary",
    history: "stock-news:history",
    installPromptSeen: "stock-news:install-prompt-seen",
    marketBoardIds: "stock-news:market-board-ids",
    marketWatchlist: "stock-news:market-watchlist",
  },
} as const;

export type Channel = (typeof SITE_CONFIG.channels)[number];
export type ArticleChannel = Exclude<Channel, "全部">;
export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";
export type ThemeMode = ThemePreference;
export type MarketColorScheme = "cn" | "global";
export type ReaderFontSize = "normal" | "large";

export interface UserAvatarConfig {
  type: "preset" | "image";
  presetId: string;
  imageDataUrl?: string;
}

export const AVATAR_PRESETS = [
  { id: "cobalt", label: "深海蓝", bg: "#E8F0FE", fg: "#174EA6" },
  { id: "slate", label: "炭灰墨", bg: "#E2E8F0", fg: "#0F172A" },
  { id: "crimson", label: "红利红", bg: "#FEE2E2", fg: "#B91C1C" },
  { id: "emerald", label: "翡翠绿", bg: "#DCFCE7", fg: "#15803D" },
  { id: "amber", label: "琥珀金", bg: "#FEF3C7", fg: "#B45309" },
  { id: "violet", label: "星云紫", bg: "#EDE9FE", fg: "#6D28D9" },
] as const;
