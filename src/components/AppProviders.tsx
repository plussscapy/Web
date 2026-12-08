"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getAllArticles } from "@/lib/news-repository";
import {
  SITE_CONFIG,
  type MarketColorScheme,
  type ReaderFontSize,
  type ResolvedTheme,
  type ThemeMode,
  type UserAvatarConfig,
} from "@/lib/site-config";
import { MEDIA_SOURCE_IDS, NEWS_SOURCES } from "@/lib/sources";
import type { Article, NewsSource } from "@/lib/types";

interface CloudStatePayload {
  sourceMode?: "cloudflare-d1" | "local-only";
  state?: {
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
  };
}

interface AppContextValue {
  articles: Article[];
  sources: NewsSource[];
  getArticleById: (id: string) => Article | undefined;
  getRelatedArticles: (article: Article, limit?: number) => Article[];
  cloudSyncMode: "cloudflare-d1" | "local-only";
  theme: ThemeMode;
  resolvedTheme: ResolvedTheme;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  marketColor: MarketColorScheme;
  setMarketColor: (scheme: MarketColorScheme) => void;
  fontSize: ReaderFontSize;
  setFontSize: (size: ReaderFontSize) => void;
  autoSummary: boolean;
  setAutoSummary: (enabled: boolean) => void;
  userName: string;
  setUserName: (name: string) => void;
  userAvatar: UserAvatarConfig;
  setUserAvatar: (avatar: UserAvatarConfig) => void;
  bookmarks: string[];
  isBookmarked: (id: string) => boolean;
  toggleBookmark: (id: string) => void;
  clearBookmarks: () => void;
  restoreBookmarks: (ids: string[]) => void;
  historyIds: string[];
  clearHistory: () => void;
  disabledSourceIds: string[];
  isSourceEnabled: (sourceId: string) => boolean;
  toggleSource: (sourceId: string) => void;
  enableAllSources: () => void;
  selectPrimarySourcesOnly: () => void;
  marketBoardIds: string[];
  setMarketBoardIds: (ids: string[]) => void;
  marketWatchlistIds: string[];
  setMarketWatchlistIds: (ids: string[]) => void;
  resetLocalData: () => void;
  activeArticleId: string | null;
  openArticle: (id: string) => void;
  closeArticle: () => void;
  hydrated: boolean;
}

const AppContext = createContext<AppContextValue | null>(null);
const MAX_HISTORY_ITEMS = 20;

const DEFAULT_AVATAR: UserAvatarConfig = { type: "preset", presetId: "cobalt" };

function syncProfilePatch(patch: Record<string, unknown>) {
  void fetch("/api/user/state", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  }).catch(() => {
    // Fallback silently to localStorage when offline
  });
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [articles, setArticles] = useState<Article[]>(() => getAllArticles());
  const [sources, setSources] = useState<NewsSource[]>(() => NEWS_SOURCES);
  const [cloudSyncMode, setCloudSyncMode] = useState<"cloudflare-d1" | "local-only">("local-only");

  const [theme, setThemeState] = useState<ThemeMode>("light");
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>("light");
  const [marketColor, setMarketColorState] = useState<MarketColorScheme>("cn");
  const [fontSize, setFontSizeState] = useState<ReaderFontSize>("normal");
  const [autoSummary, setAutoSummaryState] = useState<boolean>(true);
  const [userName, setUserNameState] = useState<string>(SITE_CONFIG.defaultUserName);
  const [userAvatar, setUserAvatarState] = useState<UserAvatarConfig>(DEFAULT_AVATAR);
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const [historyIds, setHistoryIds] = useState<string[]>([]);
  const [disabledSourceIds, setDisabledSourceIds] = useState<string[]>([]);
  const [marketBoardIds, setMarketBoardIdsState] = useState<string[]>([]);
  const [marketWatchlistIds, setMarketWatchlistIdsState] = useState<string[]>([]);
  const [activeArticleId, setActiveArticleId] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const applyResolvedTheme = useCallback((mode: ThemeMode) => {
    const resolved: ResolvedTheme =
      mode === "system"
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light"
        : mode;
    setResolvedTheme(resolved);
    document.documentElement.dataset.theme = resolved;
  }, []);

  useEffect(() => {
    let localTheme: ThemeMode = "light";
    let localColor: MarketColorScheme = "cn";
    let localFont: ReaderFontSize = "normal";
    let localAutoSummary = true;
    let localUserName: string = SITE_CONFIG.defaultUserName;
    let localAvatar: UserAvatarConfig = DEFAULT_AVATAR;
    let localBookmarks: string[] = [];
    let localHistory: string[] = [];
    let localDisabled: string[] = [];
    let localBoards: string[] = [];
    let localWatchlist: string[] = [];

    try {
      const storedTheme = localStorage.getItem(SITE_CONFIG.storageKeys.theme);
      localTheme =
        storedTheme === "dark" || storedTheme === "light" || storedTheme === "system"
          ? storedTheme
          : document.documentElement.dataset.theme === "dark"
            ? "dark"
            : "light";
      setThemeState(localTheme);
      applyResolvedTheme(localTheme);

      const storedColor = localStorage.getItem(SITE_CONFIG.storageKeys.marketColor);
      localColor = storedColor === "global" ? "global" : "cn";
      setMarketColorState(localColor);
      document.documentElement.dataset.marketColor = localColor;

      const storedFont = localStorage.getItem(SITE_CONFIG.storageKeys.fontSize);
      if (storedFont === "large" || storedFont === "normal") {
        localFont = storedFont;
        setFontSizeState(storedFont);
      }

      const storedSummary = localStorage.getItem(SITE_CONFIG.storageKeys.autoSummary);
      if (storedSummary === "false") {
        localAutoSummary = false;
        setAutoSummaryState(false);
      }

      const storedName = localStorage.getItem(SITE_CONFIG.storageKeys.userName);
      if (storedName && storedName.trim()) {
        localUserName = storedName.trim();
        setUserNameState(localUserName);
      }

      const rawAvatar = localStorage.getItem(SITE_CONFIG.storageKeys.userAvatar);
      if (rawAvatar) {
        const parsed = JSON.parse(rawAvatar);
        if (parsed && (parsed.type === "preset" || parsed.type === "image")) {
          localAvatar = parsed as UserAvatarConfig;
          setUserAvatarState(localAvatar);
        }
      }

      const rawBookmarks = localStorage.getItem(SITE_CONFIG.storageKeys.bookmarks);
      if (rawBookmarks) {
        const parsed = JSON.parse(rawBookmarks);
        if (Array.isArray(parsed)) {
          localBookmarks = parsed.filter((item): item is string => typeof item === "string");
          setBookmarks(localBookmarks);
        }
      }

      const rawHistory = localStorage.getItem(SITE_CONFIG.storageKeys.history);
      if (rawHistory) {
        const parsed = JSON.parse(rawHistory);
        if (Array.isArray(parsed)) {
          localHistory = parsed.filter((item): item is string => typeof item === "string");
          setHistoryIds(localHistory);
        }
      }

      const rawDisabled = localStorage.getItem(SITE_CONFIG.storageKeys.disabledSources);
      if (rawDisabled) {
        const parsed = JSON.parse(rawDisabled);
        if (Array.isArray(parsed)) {
          localDisabled = parsed.filter((item): item is string => typeof item === "string");
          setDisabledSourceIds(localDisabled);
        }
      }

      const rawBoards = localStorage.getItem(SITE_CONFIG.storageKeys.marketBoardIds);
      if (rawBoards) {
        const parsed = JSON.parse(rawBoards);
        if (Array.isArray(parsed)) {
          localBoards = parsed.filter((item): item is string => typeof item === "string");
          setMarketBoardIdsState(localBoards);
        }
      }

      const rawWatchlist = localStorage.getItem(SITE_CONFIG.storageKeys.marketWatchlist);
      if (rawWatchlist) {
        const parsed = JSON.parse(rawWatchlist);
        if (Array.isArray(parsed)) {
          localWatchlist = parsed.filter((item): item is string => typeof item === "string");
          setMarketWatchlistIdsState(localWatchlist);
        }
      }
    } catch {
      // Ignore storage failures in restricted browser modes
    } finally {
      setHydrated(true);
    }

    let cancelled = false;

    // 1. 拉取 Cloudflare D1 最新文章与信源
    void fetch("/api/articles", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { items?: Article[] } | null) => {
        if (!cancelled && data && Array.isArray(data.items) && data.items.length > 0) {
          setArticles(data.items);
        }
      })
      .catch(() => {});

    void fetch("/api/sources", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { items?: NewsSource[] } | null) => {
        if (!cancelled && data && Array.isArray(data.items) && data.items.length > 0) {
          setSources(data.items);
        }
      })
      .catch(() => {});

    // 2. 与 Cloudflare D1 同步用户全量状态（收藏、历史、偏好、自选、看板）
    void fetch("/api/user/state", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: CloudStatePayload | null) => {
        if (cancelled || !payload) return;
        if (payload.sourceMode === "cloudflare-d1") {
          setCloudSyncMode("cloudflare-d1");
        }
        const remote = payload.state;
        if (!remote || payload.sourceMode !== "cloudflare-d1") return;

        if (remote.existsInCloud) {
          setThemeState(remote.theme);
          applyResolvedTheme(remote.theme);
          setMarketColorState(remote.marketColor);
          document.documentElement.dataset.marketColor = remote.marketColor;
          setFontSizeState(remote.fontSize);
          setAutoSummaryState(remote.autoSummary);
          setUserNameState(remote.userName);
          setUserAvatarState(remote.userAvatar);
          setBookmarks(remote.bookmarks);
          setHistoryIds(remote.historyIds);
          setDisabledSourceIds(remote.disabledSourceIds);
          if (remote.marketBoardIds.length > 0) {
            setMarketBoardIdsState(remote.marketBoardIds);
          }
          if (remote.marketWatchlistIds.length > 0) {
            setMarketWatchlistIdsState(remote.marketWatchlistIds);
          }

          try {
            localStorage.setItem(SITE_CONFIG.storageKeys.theme, remote.theme);
            localStorage.setItem(SITE_CONFIG.storageKeys.marketColor, remote.marketColor);
            localStorage.setItem(SITE_CONFIG.storageKeys.fontSize, remote.fontSize);
            localStorage.setItem(SITE_CONFIG.storageKeys.autoSummary, String(remote.autoSummary));
            localStorage.setItem(SITE_CONFIG.storageKeys.userName, remote.userName);
            localStorage.setItem(
              SITE_CONFIG.storageKeys.userAvatar,
              JSON.stringify(remote.userAvatar)
            );
            localStorage.setItem(
              SITE_CONFIG.storageKeys.bookmarks,
              JSON.stringify(remote.bookmarks)
            );
            localStorage.setItem(
              SITE_CONFIG.storageKeys.history,
              JSON.stringify(remote.historyIds)
            );
            localStorage.setItem(
              SITE_CONFIG.storageKeys.disabledSources,
              JSON.stringify(remote.disabledSourceIds)
            );
            if (remote.marketBoardIds.length > 0) {
              localStorage.setItem(
                SITE_CONFIG.storageKeys.marketBoardIds,
                JSON.stringify(remote.marketBoardIds)
              );
            }
            if (remote.marketWatchlistIds.length > 0) {
              localStorage.setItem(
                SITE_CONFIG.storageKeys.marketWatchlist,
                JSON.stringify(remote.marketWatchlistIds)
              );
            }
          } catch {
            // Ignore cache write errors
          }
        } else {
          // 首次接入云端：如果本地已有旧数据，自动上传迁移到 Cloudflare D1
          const hasLocalData =
            localBookmarks.length > 0 ||
            localHistory.length > 0 ||
            localDisabled.length > 0 ||
            localBoards.length > 0 ||
            localWatchlist.length > 0 ||
            localUserName !== SITE_CONFIG.defaultUserName ||
            localTheme !== "light" ||
            localColor !== "cn" ||
            localFont !== "normal" ||
            !localAutoSummary ||
            localAvatar.type !== "preset" ||
            localAvatar.presetId !== "cobalt";

          if (hasLocalData) {
            syncProfilePatch({
              userName: localUserName,
              userAvatar: localAvatar,
              theme: localTheme,
              marketColor: localColor,
              fontSize: localFont,
              autoSummary: localAutoSummary,
              disabledSourceIds: localDisabled,
              marketBoardIds: localBoards,
              marketWatchlistIds: localWatchlist,
              bookmarks: localBookmarks,
              historyIds: localHistory,
            });
          }
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [applyResolvedTheme]);

  useEffect(() => {
    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyResolvedTheme("system");
    applyResolvedTheme("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme, applyResolvedTheme]);

  const getArticleById = useCallback(
    (id: string) => articles.find((item) => item.id === id),
    [articles]
  );

  const getRelatedArticles = useCallback(
    (article: Article, limit = 4) => {
      const sameChannel = articles.filter(
        (item) => item.id !== article.id && item.channel === article.channel
      );
      const others = articles.filter(
        (item) => item.id !== article.id && item.channel !== article.channel
      );
      return [...sameChannel, ...others].slice(0, limit);
    },
    [articles]
  );

  const persistDisabledSources = useCallback((next: string[]) => {
    try {
      localStorage.setItem(SITE_CONFIG.storageKeys.disabledSources, JSON.stringify(next));
    } catch {
      // Ignore storage failure
    }
    syncProfilePatch({ disabledSourceIds: next });
  }, []);

  const setTheme = useCallback(
    (mode: ThemeMode) => {
      setThemeState(mode);
      applyResolvedTheme(mode);
      try {
        localStorage.setItem(SITE_CONFIG.storageKeys.theme, mode);
      } catch {
        // Ignore storage failure
      }
      syncProfilePatch({ theme: mode });
    },
    [applyResolvedTheme]
  );

  const toggleTheme = useCallback(() => {
    setTheme(resolvedTheme === "light" ? "dark" : "light");
  }, [resolvedTheme, setTheme]);

  const setMarketColor = useCallback((scheme: MarketColorScheme) => {
    setMarketColorState(scheme);
    document.documentElement.dataset.marketColor = scheme;
    try {
      localStorage.setItem(SITE_CONFIG.storageKeys.marketColor, scheme);
    } catch {
      // Ignore storage failure
    }
    syncProfilePatch({ marketColor: scheme });
  }, []);

  const setFontSize = useCallback((size: ReaderFontSize) => {
    setFontSizeState(size);
    try {
      localStorage.setItem(SITE_CONFIG.storageKeys.fontSize, size);
    } catch {
      // Ignore storage failure
    }
    syncProfilePatch({ fontSize: size });
  }, []);

  const setAutoSummary = useCallback((enabled: boolean) => {
    setAutoSummaryState(enabled);
    try {
      localStorage.setItem(SITE_CONFIG.storageKeys.autoSummary, String(enabled));
    } catch {
      // Ignore storage failure
    }
    syncProfilePatch({ autoSummary: enabled });
  }, []);

  const setUserName = useCallback((name: string) => {
    const clean = name.trim() || SITE_CONFIG.defaultUserName;
    setUserNameState(clean);
    try {
      localStorage.setItem(SITE_CONFIG.storageKeys.userName, clean);
    } catch {
      // Ignore storage failure
    }
    syncProfilePatch({ userName: clean });
  }, []);

  const setUserAvatar = useCallback((avatar: UserAvatarConfig) => {
    setUserAvatarState(avatar);
    try {
      localStorage.setItem(SITE_CONFIG.storageKeys.userAvatar, JSON.stringify(avatar));
    } catch {
      // Ignore storage failure
    }
    syncProfilePatch({ userAvatar: avatar });
  }, []);

  const setMarketBoardIds = useCallback((ids: string[]) => {
    setMarketBoardIdsState(ids);
    try {
      localStorage.setItem(SITE_CONFIG.storageKeys.marketBoardIds, JSON.stringify(ids));
    } catch {
      // Ignore storage failure
    }
    syncProfilePatch({ marketBoardIds: ids });
  }, []);

  const setMarketWatchlistIds = useCallback((ids: string[]) => {
    setMarketWatchlistIdsState(ids);
    try {
      localStorage.setItem(SITE_CONFIG.storageKeys.marketWatchlist, JSON.stringify(ids));
    } catch {
      // Ignore storage failure
    }
    syncProfilePatch({ marketWatchlistIds: ids });
  }, []);

  const toggleBookmark = useCallback((id: string) => {
    setBookmarks((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((item) => item !== id) : [id, ...prev];
      try {
        localStorage.setItem(SITE_CONFIG.storageKeys.bookmarks, JSON.stringify(next));
      } catch {
        // Ignore storage failure
      }
      setArticles((currentArticles) =>
        currentArticles.map((article) =>
          article.id === id
            ? {
                ...article,
                bookmarkCount: Math.max(0, article.bookmarkCount + (exists ? -1 : 1)),
              }
            : article
        )
      );
      return next;
    });

    void fetch("/api/user/bookmarks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ articleId: id }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { bookmarkCount?: number } | null) => {
        if (data && typeof data.bookmarkCount === "number") {
          setArticles((currentArticles) =>
            currentArticles.map((article) =>
              article.id === id
                ? { ...article, bookmarkCount: data.bookmarkCount as number }
                : article
            )
          );
        }
      })
      .catch(() => {});
  }, []);

  const clearBookmarks = useCallback(() => {
    setBookmarks([]);
    try {
      localStorage.setItem(SITE_CONFIG.storageKeys.bookmarks, "[]");
    } catch {
      // Ignore storage failure
    }
    void fetch("/api/user/bookmarks", { method: "DELETE" }).catch(() => {});
  }, []);

  const restoreBookmarks = useCallback((ids: string[]) => {
    setBookmarks(ids);
    try {
      localStorage.setItem(SITE_CONFIG.storageKeys.bookmarks, JSON.stringify(ids));
    } catch {
      // Ignore storage failure
    }
    void fetch("/api/user/bookmarks", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ articleIds: ids }),
    }).catch(() => {});
  }, []);

  const clearHistory = useCallback(() => {
    setHistoryIds([]);
    try {
      localStorage.setItem(SITE_CONFIG.storageKeys.history, "[]");
    } catch {
      // Ignore storage failure
    }
    void fetch("/api/user/history", { method: "DELETE" }).catch(() => {});
  }, []);

  const isBookmarked = useCallback((id: string) => bookmarks.includes(id), [bookmarks]);

  const isSourceEnabled = useCallback(
    (sourceId: string) => !disabledSourceIds.includes(sourceId),
    [disabledSourceIds]
  );

  const toggleSource = useCallback(
    (sourceId: string) => {
      setDisabledSourceIds((prev) => {
        const isDisabled = prev.includes(sourceId);
        const next = isDisabled
          ? prev.filter((id) => id !== sourceId)
          : [...prev, sourceId];
        persistDisabledSources(next);
        return next;
      });
    },
    [persistDisabledSources]
  );

  const enableAllSources = useCallback(() => {
    setDisabledSourceIds([]);
    persistDisabledSources([]);
  }, [persistDisabledSources]);

  const selectPrimarySourcesOnly = useCallback(() => {
    const mediaIds =
      sources.length > 0
        ? sources.filter((s) => s.tier === "media").map((s) => s.id)
        : MEDIA_SOURCE_IDS;
    setDisabledSourceIds(mediaIds);
    persistDisabledSources(mediaIds);
  }, [persistDisabledSources, sources]);

  const resetLocalData = useCallback(() => {
    setThemeState("light");
    applyResolvedTheme("light");
    setMarketColorState("cn");
    document.documentElement.dataset.marketColor = "cn";
    setFontSizeState("normal");
    setAutoSummaryState(true);
    setUserNameState(SITE_CONFIG.defaultUserName);
    setUserAvatarState(DEFAULT_AVATAR);
    setBookmarks([]);
    setHistoryIds([]);
    setDisabledSourceIds([]);
    setMarketBoardIdsState([]);
    setMarketWatchlistIdsState([]);
    try {
      Object.values(SITE_CONFIG.storageKeys).forEach((key) => localStorage.removeItem(key));
    } catch {
      // Ignore storage failure
    }
    void fetch("/api/user/state", { method: "DELETE" }).catch(() => {});
  }, [applyResolvedTheme]);

  const openArticle = useCallback((id: string) => {
    setActiveArticleId(id);
    setHistoryIds((prev) => {
      const next = [id, ...prev.filter((item) => item !== id)].slice(0, MAX_HISTORY_ITEMS);
      try {
        localStorage.setItem(SITE_CONFIG.storageKeys.history, JSON.stringify(next));
      } catch {
        // Ignore storage failure
      }
      return next;
    });
    void fetch("/api/user/history", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ articleId: id }),
    }).catch(() => {});
  }, []);

  const closeArticle = useCallback(() => {
    setActiveArticleId(null);
  }, []);

  return (
    <AppContext.Provider
      value={{
        articles,
        sources,
        getArticleById,
        getRelatedArticles,
        cloudSyncMode,
        theme,
        resolvedTheme,
        setTheme,
        toggleTheme,
        marketColor,
        setMarketColor,
        fontSize,
        setFontSize,
        autoSummary,
        setAutoSummary,
        userName,
        setUserName,
        userAvatar,
        setUserAvatar,
        bookmarks,
        isBookmarked,
        toggleBookmark,
        clearBookmarks,
        restoreBookmarks,
        historyIds,
        clearHistory,
        disabledSourceIds,
        isSourceEnabled,
        toggleSource,
        enableAllSources,
        selectPrimarySourcesOnly,
        marketBoardIds,
        setMarketBoardIds,
        marketWatchlistIds,
        setMarketWatchlistIds,
        resetLocalData,
        activeArticleId,
        openArticle,
        closeArticle,
        hydrated,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppState(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useAppState must be used within AppProviders");
  }
  return ctx;
}
