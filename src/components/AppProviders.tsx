"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { recentArticleIds } from "@/lib/reading-history";
import { getAllArticles } from "@/lib/news-repository";
import { clearNewsPosition } from "@/lib/news-position";
import type { CloudUserState } from "@/lib/db/user-store";
import {
  decodeWatchlist, defaultWatchlist, parseWatchlistOperation, readWatchlist, updateWatchlist,
  watchlistKey, type Watchlist, type WatchlistEntry, type WatchlistOperation,
} from "@/lib/watchlist";
import {
  SITE_CONFIG,
  type MarketColorScheme,
  type ReaderFontSize,
  type ResolvedTheme,
  type ThemeMode,
  type UserAvatarConfig,
} from "@/lib/site-config";
import type { Article } from "@/lib/types";
import type { AuthAccount, AuthActionResult, AuthMeta, AuthStatus } from "@/components/auth/types";

interface CloudStatePayload {
  sourceMode?: "cloudflare-d1" | "local-only";
  authenticated?: boolean;
  state?: CloudUserState;
}

interface BootstrapResult {
  auth: AuthMeta | null;
  cloud: CloudStatePayload | null;
}

interface LocalUserSnapshot {
  userName: string;
  userAvatar: UserAvatarConfig;
  theme: ThemeMode;
  marketColor: MarketColorScheme;
  fontSize: ReaderFontSize;
  autoSummary: boolean;
  marketBoardIds: string[];
  marketWatchlist: Watchlist | null;
  bookmarks: string[];
  historyIds: string[];
}

export type SaveProfileResult =
  | {
      ok: true;
      mode: "cloud" | "local";
      userName: string;
      userAvatar: UserAvatarConfig;
    }
  | {
      ok: false;
      error: string;
      code: string;
    };

interface AppContextValue {
  articles: Article[];
  getArticleById: (id: string) => Article | undefined;
  getRelatedArticles: (article: Article, limit?: number) => Article[];
  cloudSyncMode: "cloudflare-d1" | "local-only";
  authStatus: AuthStatus;
  account: AuthAccount | null;
  accountAvailable: boolean;
  turnstileSiteKey: string | null;
  passwordResetAvailable: boolean;
  syncingState: boolean;
  authRevision: number;
  refreshAuth: () => Promise<AuthMeta | null>;
  login: (params: { email: string; password: string }) => Promise<AuthActionResult>;
  register: (params: {
    email: string;
    password: string;
    turnstileToken?: string;
  }) => Promise<AuthActionResult>;
  forgotPassword: (params: {
    email: string;
    turnstileToken?: string;
  }) => Promise<AuthActionResult>;
  resetPassword: (params: {
    email: string;
    code: string;
    newPassword: string;
  }) => Promise<AuthActionResult>;
  changePassword: (params: {
    currentPassword: string;
    newPassword: string;
  }) => Promise<AuthActionResult>;
  changeEmail: (params: {
    currentPassword: string;
    newEmail: string;
  }) => Promise<AuthActionResult>;
  logout: () => Promise<AuthActionResult>;
  logoutOthers: () => Promise<AuthActionResult>;
  deleteAccount: (params: {
    currentPassword: string;
    confirm: true;
  }) => Promise<AuthActionResult>;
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
  saveProfile: (params: {
    userName: string;
    userAvatar: UserAvatarConfig;
  }) => Promise<SaveProfileResult>;
  bookmarks: string[];
  isBookmarked: (id: string) => boolean;
  toggleBookmark: (id: string) => void;
  clearBookmarks: () => void;
  restoreBookmarks: (ids: string[]) => void;
  historyIds: string[];
  clearHistory: () => void;
  recordRead: (id: string) => void;
  bookmarkCounts: ReadonlyMap<string, number>;
  marketBoardIds: string[];
  setMarketBoardIds: (ids: string[]) => void;
  watchlistEntries: WatchlistEntry[];
  changeWatchlist: (operation: WatchlistOperation) => void;
  watchlistIssue: string;
  retryWatchlist: () => void;
  resetLocalData: () => void;
  activeArticleId: string | null;
  openArticle: (id: string) => void;
  closeArticle: () => void;
  hydrated: boolean;
}

const AppContext = createContext<AppContextValue | null>(null);


const DEFAULT_AVATAR: UserAvatarConfig = { type: "preset", presetId: "cobalt" };
const STORAGE_SCOPE_KEY = "stock-news:storage-scope";
const STORAGE_OWNER_KEY = "stock-news:storage-owner";
const WATCHLIST_PENDING_KEY = "stock-news:watchlist-pending";
const GUEST_WATCHLIST_DIRTY_KEY = "stock-news:guest-watchlist-dirty";

interface PendingWatchlist {
  owner: string;
  operations: WatchlistOperation[];
}

function readPendingWatchlist(owner: string): PendingWatchlist {
  try {
    const saved = JSON.parse(localStorage.getItem(WATCHLIST_PENDING_KEY) ?? "null");
    if (saved?.owner === owner && Array.isArray(saved.operations)) {
      const operations = saved.operations.flatMap((value: unknown) => {
        const operation = parseWatchlistOperation(value);
        return operation ? [operation] : [];
      });
      return { owner, operations };
    }
  } catch {
    // Invalid or unavailable account cache.
  }
  return { owner, operations: [] };
}

function persistPendingWatchlist(pending: PendingWatchlist) {
  try {
    if (pending.operations.length) localStorage.setItem(WATCHLIST_PENDING_KEY, JSON.stringify(pending));
    else localStorage.removeItem(WATCHLIST_PENDING_KEY);
  } catch {
    // Pending operations remain in memory.
  }
}

const USER_DATA_STORAGE_KEYS = [
  SITE_CONFIG.storageKeys.theme,
  SITE_CONFIG.storageKeys.bookmarks,
  SITE_CONFIG.storageKeys.userName,
  SITE_CONFIG.storageKeys.userAvatar,
  SITE_CONFIG.storageKeys.marketColor,
  SITE_CONFIG.storageKeys.fontSize,
  SITE_CONFIG.storageKeys.autoSummary,
  SITE_CONFIG.storageKeys.history,
  SITE_CONFIG.storageKeys.marketBoardIds,
  SITE_CONFIG.storageKeys.marketWatchlist,
  WATCHLIST_PENDING_KEY,
  GUEST_WATCHLIST_DIRTY_KEY,
] as const;

type StorageScope = "account" | "guest";

// Module-level coordination keeps Strict Mode from minting duplicate sessions
// and serializes writes so pre-auth guest changes finish before auth transitions.
let initialBootstrapRequest: Promise<BootstrapResult> | undefined;
let userWrites = Promise.resolve();
let writeRevision = 0;
let pendingWrites = 0;
let sessionEpoch = 0;

function readStorageScope(): StorageScope | null {
  try {
    const raw = localStorage.getItem(STORAGE_SCOPE_KEY);
    return raw === "account" || raw === "guest" ? raw : null;
  } catch {
    return null;
  }
}

function readStorageOwner(): string | null {
  try {
    const raw = localStorage.getItem(STORAGE_OWNER_KEY);
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

function writeStorageOwnership(scope: StorageScope, ownerUserId?: string | null) {
  try {
    localStorage.setItem(STORAGE_SCOPE_KEY, scope);
    if (ownerUserId) {
      localStorage.setItem(STORAGE_OWNER_KEY, ownerUserId);
    } else if (ownerUserId === null) {
      localStorage.removeItem(STORAGE_OWNER_KEY);
    }
  } catch {
    // Ignore storage failure in restricted modes.
  }
}

function clearLocalUserData(nextScope: StorageScope, nextOwnerUserId: string | null = null) {
  clearNewsPosition();
  try {
    for (const key of USER_DATA_STORAGE_KEYS) {
      localStorage.removeItem(key);
    }
    localStorage.setItem(STORAGE_SCOPE_KEY, nextScope);
    if (nextOwnerUserId) {
      localStorage.setItem(STORAGE_OWNER_KEY, nextOwnerUserId);
    } else {
      localStorage.removeItem(STORAGE_OWNER_KEY);
    }
  } catch {
    // Ignore storage failure in restricted modes.
  }
}

function hasNonDefaultGuestData(snapshot: LocalUserSnapshot): boolean {
  return (
    snapshot.bookmarks.length > 0 ||
    snapshot.historyIds.length > 0 ||
    snapshot.marketBoardIds.length > 0 ||
    snapshot.marketWatchlist !== null ||
    snapshot.userName !== SITE_CONFIG.defaultUserName ||
    snapshot.theme !== "light" ||
    snapshot.marketColor !== "cn" ||
    snapshot.fontSize !== "normal" ||
    !snapshot.autoSummary ||
    snapshot.userAvatar.type !== "preset" ||
    snapshot.userAvatar.presetId !== "cobalt"
  );
}

async function readCloudState(): Promise<CloudStatePayload | null> {
  try {
    const response = await fetch("/api/user/state", {
      cache: "no-store",
      credentials: "same-origin",
    });
    return response.ok ? ((await response.json()) as CloudStatePayload) : null;
  } catch {
    return null;
  }
}

async function readAuthMeta(): Promise<AuthMeta | null> {
  try {
    const response = await fetch("/api/auth", {
      cache: "no-store",
      credentials: "same-origin",
    });
    if (!response.ok) return null;
    const data = (await response.json()) as Partial<AuthMeta> | null;
    if (!data || typeof data !== "object") return null;
    const account =
      data.account && typeof data.account.maskedEmail === "string"
        ? { maskedEmail: data.account.maskedEmail }
        : null;
    return {
      account,
      turnstileSiteKey:
        typeof data.turnstileSiteKey === "string" && data.turnstileSiteKey.trim()
          ? data.turnstileSiteKey.trim()
          : null,
      passwordResetAvailable: Boolean(data.passwordResetAvailable),
      accountAvailable:
        typeof data.accountAvailable === "boolean" ? data.accountAvailable : true,
    };
  } catch {
    return null;
  }
}

async function postAuthAction(
  action: string,
  body: Record<string, unknown>
): Promise<AuthActionResult> {
  try {
    const response = await fetch(`/api/auth/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify(body),
    });
    const payload = (await response.json().catch(() => null)) as {
      ok?: boolean;
      account?: AuthAccount | null;
      retryAfter?: number;
      error?: string;
      code?: string;
    } | null;

    if (response.ok && payload?.ok) {
      return {
        ok: true,
        account:
          payload.account === null
            ? null
            : payload.account && typeof payload.account.maskedEmail === "string"
              ? { maskedEmail: payload.account.maskedEmail }
              : undefined,
        retryAfter: typeof payload.retryAfter === "number" ? payload.retryAfter : undefined,
      };
    }

    return {
      ok: false,
      error:
        typeof payload?.error === "string" && payload.error.trim()
          ? payload.error
          : "请求未完成，请稍后重试。",
      code:
        typeof payload?.code === "string" && payload.code
          ? payload.code
          : `http_${response.status}`,
      retryAfter: typeof payload?.retryAfter === "number" ? payload.retryAfter : undefined,
      status: response.status,
    };
  } catch {
    return {
      ok: false,
      error: "网络连接失败，请检查网络后重试。",
      code: "network_error",
    };
  }
}

function queueUserWrite<T>(work: () => Promise<T>, expectedEpoch = sessionEpoch): Promise<T | null> {
  pendingWrites += 1;
  writeRevision += 1;
  const result = userWrites
    .then(async () => {
      if (initialBootstrapRequest) {
        await initialBootstrapRequest.catch(() => null);
      }
      if (expectedEpoch !== sessionEpoch) {
        return null;
      }
      return work();
    })
    .finally(() => {
      pendingWrites -= 1;
    });
  userWrites = result.then(
    () => {},
    () => {}
  );
  return result;
}

async function drainUserWrites() {
  if (initialBootstrapRequest) {
    await initialBootstrapRequest.catch(() => null);
  }
  await userWrites;
}

function hasCjkText(text: string): boolean {
  return /[\u4e00-\u9fff]/.test(text);
}

function formatProfileSaveError(
  status: number,
  payload: { error?: string; code?: string } | null
): { code: string; error: string } {
  const rawError = typeof payload?.error === "string" ? payload.error.trim() : "";
  const code =
    typeof payload?.code === "string" && payload.code.trim()
      ? payload.code.trim()
      : status === 409
        ? "identity_conflict"
        : status === 401
          ? "unauthenticated"
          : status === 413
            ? "payload_too_large"
            : `http_${status}`;

  if (status === 409) {
    return {
      code,
      error:
        rawError && hasCjkText(rawError)
          ? rawError
          : "当前登录身份已变更，已同步最新状态，请确认后再保存。",
    };
  }
  if (status === 401) {
    return {
      code,
      error:
        rawError && hasCjkText(rawError)
          ? rawError
          : "登录状态已失效，请重新登录后再保存。",
    };
  }
  if (status === 413) {
    return {
      code,
      error:
        rawError && hasCjkText(rawError)
          ? rawError
          : "头像数据超出服务器大小限制，请更换图片后重试。",
    };
  }
  if (status === 400) {
    return {
      code,
      error:
        rawError && hasCjkText(rawError)
          ? rawError
          : "头像或资料格式不符合要求，请检查后重试。",
    };
  }
  if (status === 403) {
    return {
      code,
      error:
        rawError && hasCjkText(rawError)
          ? rawError
          : "请求来源校验失败，请刷新页面后重试。",
    };
  }
  if (status === 429) {
    return {
      code,
      error:
        rawError && hasCjkText(rawError)
          ? rawError
          : "保存过于频繁，请稍后重试。",
    };
  }
  return {
    code,
    error:
      rawError && hasCjkText(rawError)
        ? rawError
        : "云端保存失败，请稍后重试。",
  };
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [articles, setArticles] = useState<Article[]>(() => getAllArticles());
  const [cloudSyncMode, setCloudSyncMode] = useState<"cloudflare-d1" | "local-only">("local-only");
  const [authStatus, setAuthStatus] = useState<AuthStatus>("loading");
  const [account, setAccount] = useState<AuthAccount | null>(null);
  const [accountAvailable, setAccountAvailable] = useState<boolean>(true);
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string | null>(null);
  const [passwordResetAvailable, setPasswordResetAvailable] = useState<boolean>(false);
  const [syncingState, setSyncingState] = useState<boolean>(false);
  const [authRevision, setAuthRevision] = useState<number>(0);

  const [theme, setThemeState] = useState<ThemeMode>("light");
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>("light");
  const [marketColor, setMarketColorState] = useState<MarketColorScheme>("cn");
  const [fontSize, setFontSizeState] = useState<ReaderFontSize>("normal");
  const [autoSummary, setAutoSummaryState] = useState<boolean>(true);
  const [userName, setUserNameState] = useState<string>(SITE_CONFIG.defaultUserName);
  const [userAvatar, setUserAvatarState] = useState<UserAvatarConfig>(DEFAULT_AVATAR);
  const [bookmarkCounts, setBookmarkCounts] = useState(new Map<string, number>());
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const [historyIds, setHistoryIds] = useState<string[]>([]);
  const [marketBoardIds, setMarketBoardIdsState] = useState<string[]>([]);
  const [marketWatchlist, setMarketWatchlist] = useState<Watchlist | null>(null);
  const [watchlistIssue, setWatchlistIssue] = useState("");
  const watchlistPending = useRef<PendingWatchlist | null>(null);
  const watchlistFlushing = useRef<number | null>(null);
  const [activeArticleId, setActiveArticleId] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const accountRef = useRef<AuthAccount | null>(null);
  accountRef.current = account;

  const activeUserIdRef = useRef<string | null>(null);

  const cloudSyncModeRef = useRef<"cloudflare-d1" | "local-only">("local-only");
  cloudSyncModeRef.current = cloudSyncMode;

  const guestDirtyOfflineRef = useRef<boolean>(false);
  const guestWatchlistDirty = useRef(false);
  const guestSyncedToCloudRef = useRef<boolean>(false);
  const authTransitioningRef = useRef<boolean>(false);
  const reconcilingRef = useRef<boolean>(false);

  const stateSnapshotRef = useRef<LocalUserSnapshot>({
    userName: SITE_CONFIG.defaultUserName,
    userAvatar: DEFAULT_AVATAR,
    theme: "light",
    marketColor: "cn",
    fontSize: "normal",
    autoSummary: true,
    marketBoardIds: [],
    marketWatchlist: null,
    bookmarks: [],
    historyIds: [],
  });
  stateSnapshotRef.current = {
    userName,
    userAvatar,
    theme,
    marketColor,
    fontSize,
    autoSummary,
    marketBoardIds,
    marketWatchlist,
    bookmarks,
    historyIds,
  };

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

  const resetStateToDefaults = useCallback(() => {
    setThemeState("light");
    applyResolvedTheme("light");
    setMarketColorState("cn");
    document.documentElement.dataset.marketColor = "cn";
    setFontSizeState("normal");
    setAutoSummaryState(true);
    setUserNameState(SITE_CONFIG.defaultUserName);
    setUserAvatarState(DEFAULT_AVATAR);
    setBookmarkCounts(new Map());
    setBookmarks([]);
    setHistoryIds([]);
    setMarketBoardIdsState([]);
    setMarketWatchlist(null);
    setWatchlistIssue("");
    watchlistPending.current = null;
    guestWatchlistDirty.current = false;
    setActiveArticleId(null);
    stateSnapshotRef.current = {
      userName: SITE_CONFIG.defaultUserName,
      userAvatar: DEFAULT_AVATAR,
      theme: "light",
      marketColor: "cn",
      fontSize: "normal",
      autoSummary: true,
      marketBoardIds: [],
      marketWatchlist: null,
      bookmarks: [],
      historyIds: [],
    };
  }, [applyResolvedTheme]);

  const applyCloudState = useCallback(
    (remote: CloudUserState, scope: StorageScope) => {
      if (remote.userId) {
        activeUserIdRef.current = remote.userId;
      }
      setThemeState(remote.theme);
      applyResolvedTheme(remote.theme);
      setMarketColorState(remote.marketColor);
      document.documentElement.dataset.marketColor = remote.marketColor;
      setFontSizeState(remote.fontSize);
      setAutoSummaryState(remote.autoSummary);
      setUserNameState(remote.userName);
      setUserAvatarState(remote.userAvatar);
      setBookmarkCounts(new Map());
      setBookmarks(remote.bookmarks);
      setHistoryIds(remote.historyIds);
      setMarketBoardIdsState(remote.marketBoardIds);
      const pending = scope === "account"
        ? (watchlistPending.current?.owner === remote.userId ? watchlistPending.current : readPendingWatchlist(remote.userId))
        : null;
      watchlistPending.current = pending;
      const remoteWatchlist = scope === "guest" && guestWatchlistDirty.current && stateSnapshotRef.current.marketWatchlist
        ? stateSnapshotRef.current.marketWatchlist
        : remote.marketWatchlist === undefined ? readWatchlist(remote.marketWatchlistIds) : remote.marketWatchlist;
      const watchlist = pending?.operations.reduce<Watchlist | null>(
        (current, operation) => updateWatchlist(current, operation) ?? current, remoteWatchlist,
      ) ?? remoteWatchlist;
      setMarketWatchlist(watchlist);
      setWatchlistIssue(pending?.operations.length ? "自选有待同步的更改。" : "");

      stateSnapshotRef.current = {
        userName: remote.userName,
        userAvatar: remote.userAvatar,
        theme: remote.theme,
        marketColor: remote.marketColor,
        fontSize: remote.fontSize,
        autoSummary: remote.autoSummary,
        marketBoardIds: remote.marketBoardIds,
        marketWatchlist: watchlist,
        bookmarks: remote.bookmarks,
        historyIds: remote.historyIds,
      };

      try {
        const localValues = {
          theme: remote.theme,
          marketColor: remote.marketColor,
          fontSize: remote.fontSize,
          autoSummary: String(remote.autoSummary),
          userName: remote.userName,
          userAvatar: JSON.stringify(remote.userAvatar),
          bookmarks: JSON.stringify(remote.bookmarks),
          history: JSON.stringify(remote.historyIds),
          marketBoardIds: JSON.stringify(remote.marketBoardIds),
          marketWatchlist: JSON.stringify(watchlist),
        };
        for (const key of Object.keys(localValues) as (keyof typeof localValues)[]) {
          localStorage.setItem(SITE_CONFIG.storageKeys[key], localValues[key]);
        }
        writeStorageOwnership(scope, remote.userId || undefined);
      } catch {
        // Ignore cache write errors.
      }
    },
    [applyResolvedTheme]
  );

  const applyAuthMeta = useCallback((meta: AuthMeta) => {
    setAccount(meta.account);
    accountRef.current = meta.account;
    setAccountAvailable(meta.accountAvailable);
    setTurnstileSiteKey(meta.turnstileSiteKey);
    setPasswordResetAvailable(meta.passwordResetAvailable);
    setAuthStatus(meta.account ? "authenticated" : "guest");
  }, []);

  const reconcileIdentityFromServer = useCallback(async () => {
    if (reconcilingRef.current || authTransitioningRef.current) return;
    reconcilingRef.current = true;
    try {
      const [freshAuth, freshCloud] = await Promise.all([readAuthMeta(), readCloudState()]);
      if (!freshAuth || authTransitioningRef.current) return;

      const prevAccount = accountRef.current;
      const prevUserId = activeUserIdRef.current;
      const nextAccount = freshAuth.account;
      const nextAuthenticated =
        typeof freshCloud?.authenticated === "boolean"
          ? freshCloud.authenticated
          : nextAccount !== null;
      const nextUserId = freshCloud?.state?.userId ?? null;
      const isD1 = freshCloud?.sourceMode === "cloudflare-d1";

      setCloudSyncMode(isD1 ? "cloudflare-d1" : "local-only");
      cloudSyncModeRef.current = isD1 ? "cloudflare-d1" : "local-only";

      const identityChanged =
        Boolean(prevAccount) !== nextAuthenticated ||
        (prevUserId !== null && nextUserId !== null && prevUserId !== nextUserId);

      if (!nextAuthenticated && (prevAccount !== null || identityChanged)) {
        sessionEpoch += 1;
        applyAuthMeta({ ...freshAuth, account: null });
        activeUserIdRef.current = nextUserId;
        clearLocalUserData("guest", nextUserId);
        guestWatchlistDirty.current = false;
        guestDirtyOfflineRef.current = false;
        guestSyncedToCloudRef.current = false;
        if (isD1 && freshCloud?.state?.existsInCloud) {
          applyCloudState(freshCloud.state, "guest");
          guestSyncedToCloudRef.current = true;
        } else {
          resetStateToDefaults();
        }
        setAuthRevision((rev) => rev + 1);
        return;
      }

      if (nextAuthenticated && (prevAccount === null || identityChanged)) {
        sessionEpoch += 1;
        applyAuthMeta(freshAuth);
        guestDirtyOfflineRef.current = false;
        guestSyncedToCloudRef.current = false;
        if (nextUserId) activeUserIdRef.current = nextUserId;
        if (isD1 && freshCloud?.state) {
          applyCloudState(freshCloud.state, "account");
        } else {
          writeStorageOwnership("account", nextUserId ?? undefined);
        }
        setAuthRevision((rev) => rev + 1);
        return;
      }

      applyAuthMeta(freshAuth);
      if (nextUserId) activeUserIdRef.current = nextUserId;
      if (nextAuthenticated) {
        if (isD1 && freshCloud?.state) {
          applyCloudState(freshCloud.state, "account");
        }
      } else if (isD1 && freshCloud?.state?.existsInCloud) {
        guestSyncedToCloudRef.current = true;
        applyCloudState(freshCloud.state, "guest");
      }
    } finally {
      reconcilingRef.current = false;
    }
  }, [applyAuthMeta, applyCloudState, resetStateToDefaults]);

  const sendUserWrite = useCallback(
    (url: string, init: RequestInit): Promise<Response | null> => {
      // Capture epoch and expected userId BEFORE queueing so cross-tab identity switches
      // reject stale writes with 409 instead of mutating the new session.
      const epoch = sessionEpoch;
      const expectedUserId = activeUserIdRef.current;
      const isGuestAtCall = accountRef.current === null;

      return queueUserWrite(async () => {
        try {
          const headers = new Headers(init.headers);
          if (expectedUserId) {
            headers.set("X-Expected-User-Id", expectedUserId);
          }

          const response = await fetch(url, {
            ...init,
            headers,
            credentials: "same-origin",
            cache: "no-store",
          });

          if (response.status === 409) {
            // Identity changed in another tab; drop stale writes and reconcile from server.
            sessionEpoch += 1;
            void reconcileIdentityFromServer();
            return response;
          }

          if (epoch === sessionEpoch && isGuestAtCall && accountRef.current === null) {
            if (response.ok) {
              guestSyncedToCloudRef.current = true;
            } else {
              guestDirtyOfflineRef.current = true;
            }
          }
          return response;
        } catch {
          if (epoch === sessionEpoch && isGuestAtCall && accountRef.current === null) {
            guestDirtyOfflineRef.current = true;
          }
          return null;
        }
      }, epoch);
    },
    [reconcileIdentityFromServer]
  );

  const syncProfilePatch = useCallback(
    (patch: Record<string, unknown>) => {
      void sendUserWrite("/api/user/state", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
    },
    [sendUserWrite]
  );

  const syncGuestWatchlist = useCallback(async (watchlist: Watchlist) => {
    const epoch = sessionEpoch;
    guestWatchlistDirty.current = true;
    try { localStorage.setItem(GUEST_WATCHLIST_DIRTY_KEY, "1"); } catch { /* Guest state remains in memory. */ }
    const response = await sendUserWrite("/api/user/state", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ marketWatchlist: watchlist }),
    });
    if (!response?.ok || epoch !== sessionEpoch || accountRef.current || stateSnapshotRef.current.marketWatchlist !== watchlist) return;
    const payload = await response.json().catch(() => null) as CloudStatePayload | null;
    if (epoch !== sessionEpoch || accountRef.current || stateSnapshotRef.current.marketWatchlist !== watchlist ||
        payload?.sourceMode !== "cloudflare-d1" || payload.authenticated) return;
    guestWatchlistDirty.current = false;
    try { localStorage.removeItem(GUEST_WATCHLIST_DIRTY_KEY); } catch { /* Ignore storage restriction. */ }
  }, [sendUserWrite]);

  const persistLocalField = useCallback(
    (key: keyof typeof SITE_CONFIG.storageKeys, value: string) => {
      try {
        localStorage.setItem(SITE_CONFIG.storageKeys[key], value);
        writeStorageOwnership(
          accountRef.current ? "account" : "guest",
          activeUserIdRef.current ?? undefined
        );
      } catch {
        // Ignore storage failure
      }
    },
    []
  );

  const flushGuestDataBeforeAuth = useCallback(async () => {
    await drainUserWrites();

    // Only upload genuine local guest data; never upload cached data from an old account.
    if (accountRef.current !== null || readStorageScope() === "account") {
      return;
    }

    const snapshot = stateSnapshotRef.current;
    if (!hasNonDefaultGuestData(snapshot)) {
      return;
    }

    const needsFullUpload =
      guestDirtyOfflineRef.current ||
      !guestSyncedToCloudRef.current ||
      cloudSyncModeRef.current !== "cloudflare-d1";

    if (!needsFullUpload) {
      return;
    }

    const expectedUserId = activeUserIdRef.current;
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (expectedUserId) {
      headers["X-Expected-User-Id"] = expectedUserId;
    }

    try {
      const response = await fetch("/api/user/state", {
        method: "PATCH",
        headers,
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({
          userName: snapshot.userName,
          userAvatar: snapshot.userAvatar,
          theme: snapshot.theme,
          marketColor: snapshot.marketColor,
          fontSize: snapshot.fontSize,
          autoSummary: snapshot.autoSummary,
          marketBoardIds: snapshot.marketBoardIds,
          marketWatchlist: snapshot.marketWatchlist ?? undefined,
          bookmarks: snapshot.bookmarks,
          historyIds: snapshot.historyIds,
        }),
      });
      if (response.ok) {
        guestDirtyOfflineRef.current = false;
        guestSyncedToCloudRef.current = true;
        const payload = (await response.json().catch(() => null)) as CloudStatePayload | null;
        if (payload?.sourceMode === "cloudflare-d1") {
          setCloudSyncMode("cloudflare-d1");
          cloudSyncModeRef.current = "cloudflare-d1";
          guestWatchlistDirty.current = false;
          try { localStorage.removeItem(GUEST_WATCHLIST_DIRTY_KEY); } catch { /* Ignore storage restriction. */ }
        }
        if (payload?.state?.userId) {
          activeUserIdRef.current = payload.state.userId;
          writeStorageOwnership("guest", payload.state.userId);
        }
      }
    } catch {
      // If offline, the subsequent auth request will surface the network error while preserving local guest data.
    }
  }, []);

  const reloadAuthenticatedState = useCallback(
    async (fallbackAccount: AuthAccount | null, guestWatchlist: Watchlist | null) => {
      const [freshAuth, freshCloud] = await Promise.all([readAuthMeta(), readCloudState()]);

      if (freshAuth) {
        applyAuthMeta(freshAuth);
      } else if (fallbackAccount) {
        setAccount(fallbackAccount);
        accountRef.current = fallbackAccount;
        setAuthStatus("authenticated");
      }

      if (freshCloud?.sourceMode === "cloudflare-d1") {
        setCloudSyncMode("cloudflare-d1");
        cloudSyncModeRef.current = "cloudflare-d1";
      } else if (freshCloud?.sourceMode === "local-only") {
        setCloudSyncMode("local-only");
        cloudSyncModeRef.current = "local-only";
      }

      if (freshCloud?.state) {
        if (guestWatchlist && freshCloud.sourceMode === "cloudflare-d1") {
          const alreadyCopied = JSON.stringify(freshCloud.state.marketWatchlist) === JSON.stringify(guestWatchlist);
          if (!alreadyCopied) {
            const pending = readPendingWatchlist(freshCloud.state.userId);
            pending.operations.push({ action: "merge", watchlist: guestWatchlist });
            watchlistPending.current = pending;
            persistPendingWatchlist(pending);
          }
        }
        applyCloudState(freshCloud.state, "account");
      } else {
        writeStorageOwnership("account", activeUserIdRef.current ?? undefined);
      }
    },
    [applyAuthMeta, applyCloudState]
  );

  const finalizeAccountExitToGuest = useCallback(async () => {
    // Immediately isolate & wipe old account's local state, bookmarks, history, and reading cache.
    sessionEpoch += 1;
    activeUserIdRef.current = null;
    clearLocalUserData("guest", null);
    resetStateToDefaults();
    guestDirtyOfflineRef.current = false;
    guestSyncedToCloudRef.current = false;
    setAccount(null);
    accountRef.current = null;
    setAuthStatus("guest");

    const [freshAuth, freshCloud] = await Promise.all([readAuthMeta(), readCloudState()]);
    if (freshAuth) {
      applyAuthMeta(freshAuth);
    }
    if (freshCloud?.state?.userId) {
      activeUserIdRef.current = freshCloud.state.userId;
      writeStorageOwnership("guest", freshCloud.state.userId);
    }
    if (freshCloud?.sourceMode === "cloudflare-d1") {
      setCloudSyncMode("cloudflare-d1");
      cloudSyncModeRef.current = "cloudflare-d1";
      if (freshCloud.state?.existsInCloud) {
        applyCloudState(freshCloud.state, "guest");
        guestSyncedToCloudRef.current = true;
      }
    } else if (freshCloud?.sourceMode === "local-only") {
      setCloudSyncMode("local-only");
      cloudSyncModeRef.current = "local-only";
    }

    setAuthRevision((rev) => rev + 1);
  }, [applyAuthMeta, applyCloudState, resetStateToDefaults]);

  const refreshAuth = useCallback(async (): Promise<AuthMeta | null> => {
    const meta = await readAuthMeta();
    if (!meta) {
      setAuthStatus((prev) => (prev === "authenticated" ? prev : "offline"));
      return null;
    }

    const prevAccount = accountRef.current;
    applyAuthMeta(meta);

    // If a previously signed-in session was invalidated externally, isolate & wipe old local cache.
    if (prevAccount && !meta.account) {
      await finalizeAccountExitToGuest();
      return meta;
    }

    // If signed-in identity changed or userId hasn't been hydrated yet, sync cloud state & userId.
    const switchedMaskedEmail =
      prevAccount !== null &&
      meta.account !== null &&
      prevAccount.maskedEmail !== meta.account.maskedEmail;

    if (meta.account && (!prevAccount || switchedMaskedEmail || !activeUserIdRef.current)) {
      const freshCloud = await readCloudState();
      if (freshCloud?.sourceMode === "cloudflare-d1") {
        setCloudSyncMode("cloudflare-d1");
        cloudSyncModeRef.current = "cloudflare-d1";
      } else if (freshCloud?.sourceMode === "local-only") {
        setCloudSyncMode("local-only");
        cloudSyncModeRef.current = "local-only";
      }

      const prevUserId = activeUserIdRef.current;
      const nextUserId = freshCloud?.state?.userId ?? null;
      const userIdChanged =
        prevUserId !== null && nextUserId !== null && prevUserId !== nextUserId;

      if (nextUserId) {
        activeUserIdRef.current = nextUserId;
      }
      if (freshCloud?.sourceMode === "cloudflare-d1" && freshCloud.state) {
        applyCloudState(freshCloud.state, "account");
      } else {
        writeStorageOwnership("account", nextUserId ?? undefined);
      }
      if (!prevAccount || switchedMaskedEmail || userIdChanged) {
        sessionEpoch += 1;
        setAuthRevision((rev) => rev + 1);
      }
    }

    return meta;
  }, [applyAuthMeta, applyCloudState, finalizeAccountExitToGuest]);

  const login = useCallback(
    async ({ email, password }: { email: string; password: string }): Promise<AuthActionResult> => {
      authTransitioningRef.current = true;
      setSyncingState(true);
      try {
        const guestWatchlist = accountRef.current || readStorageScope() === "account" ? null : stateSnapshotRef.current.marketWatchlist;
        await flushGuestDataBeforeAuth();
        const result = await postAuthAction("login", { email, password });
        if (!result.ok) {
          if (result.code === "already_signed_in") {
            void reconcileIdentityFromServer();
          }
          return result;
        }

        sessionEpoch += 1;
        guestDirtyOfflineRef.current = false;
        guestSyncedToCloudRef.current = false;

        await reloadAuthenticatedState(result.account ?? null, guestWatchlist);
        setAuthRevision((rev) => rev + 1);
        return {
          ...result,
          account: accountRef.current ?? result.account ?? null,
        };
      } finally {
        authTransitioningRef.current = false;
        setSyncingState(false);
      }
    },
    [flushGuestDataBeforeAuth, reconcileIdentityFromServer, reloadAuthenticatedState]
  );

  const register = useCallback(
    async ({
      email,
      password,
      turnstileToken,
    }: {
      email: string;
      password: string;
      turnstileToken?: string;
    }): Promise<AuthActionResult> => {
      authTransitioningRef.current = true;
      setSyncingState(true);
      try {
        const guestWatchlist = accountRef.current || readStorageScope() === "account" ? null : stateSnapshotRef.current.marketWatchlist;
        await flushGuestDataBeforeAuth();
        const body: Record<string, unknown> = { email, password };
        if (turnstileToken) body.turnstileToken = turnstileToken;

        const result = await postAuthAction("register", body);
        if (!result.ok) {
          if (result.code === "already_signed_in") {
            void reconcileIdentityFromServer();
          }
          return result;
        }

        sessionEpoch += 1;
        guestDirtyOfflineRef.current = false;
        guestSyncedToCloudRef.current = false;

        await reloadAuthenticatedState(result.account ?? null, guestWatchlist);
        setAuthRevision((rev) => rev + 1);
        return {
          ...result,
          account: accountRef.current ?? result.account ?? null,
        };
      } finally {
        authTransitioningRef.current = false;
        setSyncingState(false);
      }
    },
    [flushGuestDataBeforeAuth, reconcileIdentityFromServer, reloadAuthenticatedState]
  );

  const forgotPassword = useCallback(
    async ({
      email,
      turnstileToken,
    }: {
      email: string;
      turnstileToken?: string;
    }): Promise<AuthActionResult> => {
      const body: Record<string, unknown> = { email };
      if (turnstileToken) body.turnstileToken = turnstileToken;
      return postAuthAction("forgot-password", body);
    },
    []
  );

  const resetPassword = useCallback(
    async ({
      email,
      code,
      newPassword,
    }: {
      email: string;
      code: string;
      newPassword: string;
    }): Promise<AuthActionResult> => {
      const result = await postAuthAction("reset-password", { email, code, newPassword });
      if (result.ok && accountRef.current !== null) {
        // Target account's old sessions are invalidated on reset; re-check if this browser was signed in.
        await refreshAuth();
      }
      return result;
    },
    [refreshAuth]
  );

  const changePassword = useCallback(
    async ({
      currentPassword,
      newPassword,
    }: {
      currentPassword: string;
      newPassword: string;
    }): Promise<AuthActionResult> => {
      const result = await postAuthAction("change-password", { currentPassword, newPassword });
      if (!result.ok && result.code === "unauthenticated") {
        void refreshAuth();
      }
      return result;
    },
    [refreshAuth]
  );

  const changeEmail = useCallback(
    async ({
      currentPassword,
      newEmail,
    }: {
      currentPassword: string;
      newEmail: string;
    }): Promise<AuthActionResult> => {
      const result = await postAuthAction("change-email", { currentPassword, newEmail });
      if (result.ok) {
        if (result.account) {
          setAccount(result.account);
          accountRef.current = result.account;
        } else {
          await refreshAuth();
        }
      } else if (result.code === "unauthenticated") {
        void refreshAuth();
      }
      return result;
    },
    [refreshAuth]
  );

  const logoutOthers = useCallback(async (): Promise<AuthActionResult> => {
    const result = await postAuthAction("logout-others", {});
    if (!result.ok && result.code === "unauthenticated") {
      void refreshAuth();
    }
    return result;
  }, [refreshAuth]);

  const logout = useCallback(async (): Promise<AuthActionResult> => {
    authTransitioningRef.current = true;
    setSyncingState(true);
    try {
      await drainUserWrites();
      const result = await postAuthAction("logout", {});
      if (!result.ok) {
        return result;
      }

      await finalizeAccountExitToGuest();
      return { ok: true, account: null };
    } finally {
      authTransitioningRef.current = false;
      setSyncingState(false);
    }
  }, [finalizeAccountExitToGuest]);

  const deleteAccount = useCallback(
    async ({
      currentPassword,
      confirm,
    }: {
      currentPassword: string;
      confirm: true;
    }): Promise<AuthActionResult> => {
      authTransitioningRef.current = true;
      setSyncingState(true);
      let shouldReconcileAfter = false;
      try {
        if (initialBootstrapRequest) {
          await initialBootstrapRequest.catch(() => null);
        }

        const expectedEpoch = sessionEpoch;
        const expectedUserId = activeUserIdRef.current;

        if (!accountRef.current || !expectedUserId) {
          shouldReconcileAfter = true;
          return {
            ok: false,
            code: "session_not_ready",
            error: "账号状态尚未同步完成，请刷新页面确认当前账号后再试。",
          };
        }

        await drainUserWrites();

        if (
          expectedEpoch !== sessionEpoch ||
          !accountRef.current ||
          activeUserIdRef.current !== expectedUserId
        ) {
          shouldReconcileAfter = true;
          return {
            ok: false,
            code: "conflict",
            error: "当前账号状态已变更，请重新确认后再试。",
          };
        }

        const result = await postAuthAction("delete-account", {
          currentPassword,
          confirm,
          expectedUserId,
        });

        if (!result.ok) {
          if (
            result.status === 409 ||
            result.code === "conflict" ||
            result.code === "unauthenticated"
          ) {
            shouldReconcileAfter = true;
          }
          return result;
        }

        await finalizeAccountExitToGuest();
        return { ok: true, account: null };
      } finally {
        authTransitioningRef.current = false;
        setSyncingState(false);
        if (shouldReconcileAfter) {
          void reconcileIdentityFromServer();
        }
      }
    },
    [finalizeAccountExitToGuest, reconcileIdentityFromServer]
  );

  useEffect(() => {
    let localTheme: ThemeMode = "light";
    let localColor: MarketColorScheme = "cn";
    let localFont: ReaderFontSize = "normal";
    let localAutoSummary = true;
    let localUserName: string = SITE_CONFIG.defaultUserName;
    let localAvatar: UserAvatarConfig = DEFAULT_AVATAR;
    let localBookmarks: string[] = [];
    let localHistory: string[] = [];
    let localBoards: string[] = [];
    let localWatchlist: Watchlist | null = null;
    const initialStorageScope = readStorageScope();
    const initialStorageOwner = readStorageOwner();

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
          localHistory = recentArticleIds(parsed);
          // Never expose a previous account's reading list before session verification.
          if (initialStorageScope !== "account") setHistoryIds(localHistory);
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

      if (initialStorageScope !== "account") {
        localWatchlist = decodeWatchlist(localStorage.getItem(SITE_CONFIG.storageKeys.marketWatchlist));
        if (localWatchlist && localStorage.getItem(GUEST_WATCHLIST_DIRTY_KEY) === "1") {
          guestWatchlistDirty.current = true;
          guestDirtyOfflineRef.current = true;
        }
        setMarketWatchlist(localWatchlist);
      }
    } catch {
      // Ignore storage failures in restricted browser modes
    } finally {
      stateSnapshotRef.current = {
        userName: localUserName,
        userAvatar: localAvatar,
        theme: localTheme,
        marketColor: localColor,
        fontSize: localFont,
        autoSummary: localAutoSummary,
        marketBoardIds: localBoards,
        marketWatchlist: localWatchlist,
        bookmarks: localBookmarks,
        historyIds: localHistory,
      };
      setHydrated(true);
    }

    let cancelled = false;

    // 1. 拉取 Cloudflare D1 最新文章
    void fetch("/api/articles", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { items?: Article[] } | null) => {
        if (!cancelled && data && Array.isArray(data.items) && data.items.length > 0) {
          setArticles(data.items);
        }
      })
      .catch(() => {});

    // 2. 拉取认证状态与云端用户状态（复用单次初始化请求，避免 Strict Mode 重复签发 cookie）
    const initialRevision = writeRevision;
    const initialEpoch = sessionEpoch;
    initialBootstrapRequest ??= Promise.all([readAuthMeta(), readCloudState()]).then(
      ([auth, cloud]) => ({ auth, cloud })
    );

    void initialBootstrapRequest.then(({ auth, cloud }) => {
      if (cancelled || initialEpoch !== sessionEpoch) return;

      const remote = cloud?.state;
      const remoteUserId = remote?.userId ?? null;
      if (remoteUserId) {
        activeUserIdRef.current = remoteUserId;
      }

      if (!auth) {
        setAuthStatus("offline");
        if (cloud?.sourceMode === "cloudflare-d1") {
          setCloudSyncMode("cloudflare-d1");
          cloudSyncModeRef.current = "cloudflare-d1";
        }
        return;
      }

      applyAuthMeta(auth);

      const isD1 = cloud?.sourceMode === "cloudflare-d1";
      setCloudSyncMode(isD1 ? "cloudflare-d1" : "local-only");
      cloudSyncModeRef.current = isD1 ? "cloudflare-d1" : "local-only";

      const isAuthenticated =
        typeof cloud?.authenticated === "boolean"
          ? cloud.authenticated
          : auth.account !== null;

      if (isAuthenticated && auth.account !== null) {
        // Logged-in account: cloud is authoritative.
        const switchedAccount =
          initialStorageOwner !== null &&
          remoteUserId !== null &&
          initialStorageOwner !== remoteUserId;

        if (isD1 && remote && (initialRevision === writeRevision || switchedAccount)) {
          applyCloudState(remote, "account");
        } else {
          if (initialStorageScope === "account" && remoteUserId && initialStorageOwner === remoteUserId) {
            setHistoryIds(localHistory);
          }
          writeStorageOwnership("account", remoteUserId ?? undefined);
        }
        return;
      }

      // Guest session: if localStorage belonged to a previous logged-in account
      // (or a different userId owner), clear it immediately so stale account data
      // is never uploaded as guest data.
      const isStaleAccountCache =
        initialStorageScope === "account" ||
        (initialStorageOwner !== null &&
          remoteUserId !== null &&
          initialStorageOwner !== remoteUserId);

      if (isStaleAccountCache) {
        sessionEpoch += 1;
        clearLocalUserData("guest", remoteUserId);
        guestWatchlistDirty.current = false;
        guestDirtyOfflineRef.current = false;
        guestSyncedToCloudRef.current = false;
        if (isD1 && remote?.existsInCloud) {
          applyCloudState(remote, "guest");
          guestSyncedToCloudRef.current = true;
        } else {
          resetStateToDefaults();
        }
        setAuthRevision((rev) => rev + 1);
        return;
      }

      if (!isD1 || !remote || initialRevision !== writeRevision) {
        return;
      }

      if (remote.existsInCloud) {
        guestSyncedToCloudRef.current = true;
        applyCloudState(remote, "guest");
        if (guestWatchlistDirty.current && localWatchlist) void syncGuestWatchlist(localWatchlist);
      } else {
        const localSnapshot: LocalUserSnapshot = {
          userName: localUserName,
          userAvatar: localAvatar,
          theme: localTheme,
          marketColor: localColor,
          fontSize: localFont,
          autoSummary: localAutoSummary,
          marketBoardIds: localBoards,
          marketWatchlist: localWatchlist,
          bookmarks: localBookmarks,
          historyIds: localHistory,
        };

        if (hasNonDefaultGuestData(localSnapshot)) {
          syncProfilePatch({
            userName: localUserName,
            userAvatar: localAvatar,
            theme: localTheme,
            marketColor: localColor,
            fontSize: localFont,
            autoSummary: localAutoSummary,
            marketBoardIds: localBoards,
            marketWatchlist: localWatchlist ?? undefined,
            bookmarks: localBookmarks,
            historyIds: localHistory,
          });
        } else {
          writeStorageOwnership("guest", remoteUserId ?? undefined);
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [applyAuthMeta, applyCloudState, applyResolvedTheme, resetStateToDefaults, syncGuestWatchlist, syncProfilePatch]);

  useEffect(() => {
    let reading = false;
    let disposed = false;
    let lastReadAt = 0;

    const refresh = async () => {
      if (
        disposed ||
        document.hidden ||
        reading ||
        pendingWrites > 0 ||
        authTransitioningRef.current ||
        Date.now() - lastReadAt < 500
      ) {
        return;
      }
      lastReadAt = Date.now();
      reading = true;
      const revision = writeRevision;
      const epoch = sessionEpoch;
      try {
        const [freshAuth, freshCloud] = await Promise.all([readAuthMeta(), readCloudState()]);
        if (
          disposed ||
          revision !== writeRevision ||
          epoch !== sessionEpoch ||
          authTransitioningRef.current
        ) {
          return;
        }

        if (!freshAuth) return;

        const prevAccount = accountRef.current;
        const prevUserId = activeUserIdRef.current;
        const nextAccount = freshAuth.account;
        const nextAuthenticated =
          typeof freshCloud?.authenticated === "boolean"
            ? freshCloud.authenticated
            : nextAccount !== null;
        const nextUserId = freshCloud?.state?.userId ?? null;
        const isD1 = freshCloud?.sourceMode === "cloudflare-d1";

        setCloudSyncMode(isD1 ? "cloudflare-d1" : "local-only");
        cloudSyncModeRef.current = isD1 ? "cloudflare-d1" : "local-only";

        const userIdChanged =
          prevUserId !== null && nextUserId !== null && prevUserId !== nextUserId;

        // Case 1: Logged out or session revoked externally (another tab / logout-others / password reset)
        if (prevAccount && !nextAuthenticated) {
          sessionEpoch += 1;
          applyAuthMeta({ ...freshAuth, account: null });
          activeUserIdRef.current = nextUserId;
          clearLocalUserData("guest", nextUserId);
          guestWatchlistDirty.current = false;
          guestDirtyOfflineRef.current = false;
          guestSyncedToCloudRef.current = false;
          if (isD1 && freshCloud?.state?.existsInCloud) {
            applyCloudState(freshCloud.state, "guest");
            guestSyncedToCloudRef.current = true;
          } else {
            resetStateToDefaults();
          }
          setAuthRevision((rev) => rev + 1);
          return;
        }

        // Case 2: Signed in or switched account in another tab
        if (nextAuthenticated && (!prevAccount || userIdChanged)) {
          sessionEpoch += 1;
          applyAuthMeta(freshAuth);
          guestDirtyOfflineRef.current = false;
          guestSyncedToCloudRef.current = false;
          if (nextUserId) activeUserIdRef.current = nextUserId;
          if (isD1 && freshCloud?.state) {
            applyCloudState(freshCloud.state, "account");
          } else {
            writeStorageOwnership("account", nextUserId ?? undefined);
          }
          setAuthRevision((rev) => rev + 1);
          return;
        }

        // Case 3: Same auth status — sync latest metadata & cloud state
        applyAuthMeta(freshAuth);
        if (nextUserId) activeUserIdRef.current = nextUserId;
        if (nextAuthenticated) {
          if (isD1 && freshCloud?.state) {
            applyCloudState(freshCloud.state, "account");
          }
        } else if (isD1 && freshCloud?.state?.existsInCloud) {
          guestSyncedToCloudRef.current = true;
          applyCloudState(freshCloud.state, "guest");
        }
      } catch {
        // Retain the browser's last available state while offline.
      } finally {
        reading = false;
      }
    };

    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      disposed = true;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [applyAuthMeta, applyCloudState, resetStateToDefaults]);

  useEffect(() => {
    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyResolvedTheme("system");
    applyResolvedTheme("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme, applyResolvedTheme]);

  const articleIndex = React.useMemo(
    () => new Map(articles.map((article) => [article.id, article])),
    [articles]
  );
  const getArticleById = useCallback(
    (id: string) => articleIndex.get(id),
    [articleIndex]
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

  const setTheme = useCallback(
    (mode: ThemeMode) => {
      setThemeState(mode);
      stateSnapshotRef.current.theme = mode;
      applyResolvedTheme(mode);
      persistLocalField("theme", mode);
      syncProfilePatch({ theme: mode });
    },
    [applyResolvedTheme, persistLocalField, syncProfilePatch]
  );

  const toggleTheme = useCallback(() => {
    setTheme(resolvedTheme === "light" ? "dark" : "light");
  }, [resolvedTheme, setTheme]);

  const setMarketColor = useCallback(
    (scheme: MarketColorScheme) => {
      setMarketColorState(scheme);
      stateSnapshotRef.current.marketColor = scheme;
      document.documentElement.dataset.marketColor = scheme;
      persistLocalField("marketColor", scheme);
      syncProfilePatch({ marketColor: scheme });
    },
    [persistLocalField, syncProfilePatch]
  );

  const setFontSize = useCallback(
    (size: ReaderFontSize) => {
      setFontSizeState(size);
      stateSnapshotRef.current.fontSize = size;
      persistLocalField("fontSize", size);
      syncProfilePatch({ fontSize: size });
    },
    [persistLocalField, syncProfilePatch]
  );

  const setAutoSummary = useCallback(
    (enabled: boolean) => {
      setAutoSummaryState(enabled);
      stateSnapshotRef.current.autoSummary = enabled;
      persistLocalField("autoSummary", String(enabled));
      syncProfilePatch({ autoSummary: enabled });
    },
    [persistLocalField, syncProfilePatch]
  );

  const setUserName = useCallback(
    (name: string) => {
      const clean = name.trim() || SITE_CONFIG.defaultUserName;
      setUserNameState(clean);
      stateSnapshotRef.current.userName = clean;
      persistLocalField("userName", clean);
      syncProfilePatch({ userName: clean });
    },
    [persistLocalField, syncProfilePatch]
  );

  const setUserAvatar = useCallback(
    (avatar: UserAvatarConfig) => {
      setUserAvatarState(avatar);
      stateSnapshotRef.current.userAvatar = avatar;
      persistLocalField("userAvatar", JSON.stringify(avatar));
      syncProfilePatch({ userAvatar: avatar });
    },
    [persistLocalField, syncProfilePatch]
  );

  const saveProfile = useCallback(
    async ({
      userName: nextName,
      userAvatar: nextAvatar,
    }: {
      userName: string;
      userAvatar: UserAvatarConfig;
    }): Promise<SaveProfileResult> => {
      const cleanName = nextName.trim().slice(0, 24) || SITE_CONFIG.defaultUserName;
      const cleanAvatar: UserAvatarConfig =
        nextAvatar.type === "image" && nextAvatar.imageDataUrl
          ? {
              type: "image",
              presetId: nextAvatar.presetId || "cobalt",
              imageDataUrl: nextAvatar.imageDataUrl,
            }
          : {
              type: "preset",
              presetId: nextAvatar.presetId || "cobalt",
            };

      if (initialBootstrapRequest) {
        await initialBootstrapRequest.catch(() => null);
      }

      const epochAtCall = sessionEpoch;
      const wasSignedIn = accountRef.current !== null;

      const commitClientProfile = (
        confirmedName: string,
        confirmedAvatar: UserAvatarConfig,
        ownerUserId?: string | null
      ) => {
        if (ownerUserId) {
          activeUserIdRef.current = ownerUserId;
        }
        setUserNameState(confirmedName);
        setUserAvatarState(confirmedAvatar);
        stateSnapshotRef.current.userName = confirmedName;
        stateSnapshotRef.current.userAvatar = confirmedAvatar;
        persistLocalField("userName", confirmedName);
        persistLocalField("userAvatar", JSON.stringify(confirmedAvatar));
      };

      const response = await sendUserWrite("/api/user/state", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userName: cleanName,
          userAvatar: cleanAvatar,
        }),
      });

      if (epochAtCall !== sessionEpoch) {
        return {
          ok: false,
          code: "identity_changed",
          error: "当前账号状态已变更，已同步最新信息，请确认后再保存。",
        };
      }

      const isSignedInNow = wasSignedIn || accountRef.current !== null;
      const isAccountContext = isSignedInNow || readStorageScope() === "account";

      if (!response) {
        if (!isAccountContext) {
          guestDirtyOfflineRef.current = true;
          commitClientProfile(cleanName, cleanAvatar);
          return {
            ok: true,
            mode: "local",
            userName: cleanName,
            userAvatar: cleanAvatar,
          };
        }
        return {
          ok: false,
          code: "network_error",
          error: "网络连接失败，资料未能保存到云端，请检查网络后重试。",
        };
      }

      if (response.status === 409) {
        const errPayload = (await response.json().catch(() => null)) as {
          error?: string;
          code?: string;
        } | null;
        return { ok: false, ...formatProfileSaveError(409, errPayload) };
      }

      if (!response.ok) {
        const errPayload = (await response.json().catch(() => null)) as {
          error?: string;
          code?: string;
        } | null;

        if (response.status === 401 && isSignedInNow) {
          void reconcileIdentityFromServer();
        }

        if (!isAccountContext && response.status >= 500) {
          guestDirtyOfflineRef.current = true;
          commitClientProfile(cleanName, cleanAvatar);
          return {
            ok: true,
            mode: "local",
            userName: cleanName,
            userAvatar: cleanAvatar,
          };
        }

        return { ok: false, ...formatProfileSaveError(response.status, errPayload) };
      }

      const payload = (await response.json().catch(() => null)) as CloudStatePayload | null;

      if (epochAtCall !== sessionEpoch) {
        return {
          ok: false,
          code: "identity_changed",
          error: "当前账号状态已变更，已同步最新信息，请确认后再保存。",
        };
      }

      if (typeof payload?.authenticated === "boolean" && payload.authenticated !== isSignedInNow) {
        void reconcileIdentityFromServer();
        return {
          ok: false,
          code: "identity_conflict",
          error: "当前登录身份已变更，已同步最新状态，请确认后再保存。",
        };
      }

      if (payload?.sourceMode === "cloudflare-d1") {
        setCloudSyncMode("cloudflare-d1");
        cloudSyncModeRef.current = "cloudflare-d1";
      } else if (payload?.sourceMode === "local-only") {
        setCloudSyncMode("local-only");
        cloudSyncModeRef.current = "local-only";
      }

      if (isSignedInNow && payload?.sourceMode === "local-only") {
        return {
          ok: false,
          code: "cloud_unavailable",
          error: "云端存储暂不可用，资料未能保存到账号，请稍后重试。",
        };
      }

      const confirmedName = payload?.state?.userName || cleanName;
      const confirmedAvatar = payload?.state?.userAvatar || cleanAvatar;
      commitClientProfile(confirmedName, confirmedAvatar, payload?.state?.userId);

      if (!isSignedInNow && payload?.sourceMode === "cloudflare-d1") {
        guestDirtyOfflineRef.current = false;
        guestSyncedToCloudRef.current = true;
      }

      return {
        ok: true,
        mode: payload?.sourceMode === "cloudflare-d1" ? "cloud" : "local",
        userName: confirmedName,
        userAvatar: confirmedAvatar,
      };
    },
    [persistLocalField, reconcileIdentityFromServer, sendUserWrite]
  );

  const setMarketBoardIds = useCallback(
    (ids: string[]) => {
      setMarketBoardIdsState(ids);
      stateSnapshotRef.current.marketBoardIds = ids;
      persistLocalField("marketBoardIds", JSON.stringify(ids));
      syncProfilePatch({ marketBoardIds: ids });
    },
    [persistLocalField, syncProfilePatch]
  );

  const commitWatchlist = useCallback((watchlist: Watchlist | null) => {
    stateSnapshotRef.current.marketWatchlist = watchlist;
    setMarketWatchlist(watchlist);
    persistLocalField("marketWatchlist", JSON.stringify(watchlist));
  }, [persistLocalField]);

  const flushWatchlist = useCallback(async () => {
    const owner = activeUserIdRef.current;
    const epoch = sessionEpoch;
    const pending = watchlistPending.current;
    if (!owner || !accountRef.current || pending?.owner !== owner ||
        !pending.operations.length || watchlistFlushing.current === epoch) return;
    watchlistFlushing.current = epoch;
    try {
      while (pending.operations.length && epoch === sessionEpoch) {
        const operation = pending.operations[0];
        const response = await sendUserWrite("/api/user/state", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ watchlistOperation: operation }),
        });
        if (epoch !== sessionEpoch || activeUserIdRef.current !== owner) return;
        const payload = await response?.json().catch(() => null) as CloudStatePayload | null | undefined;
        if (epoch !== sessionEpoch || activeUserIdRef.current !== owner) return;
        if (!response?.ok || payload?.sourceMode !== "cloudflare-d1" || payload.state?.userId !== owner) {
          setWatchlistIssue(response?.status === 422 ? "合并后的自选超过 500 项。" : "自选同步失败，请重试。");
          return;
        }
        pending.operations.splice(pending.operations.indexOf(operation), 1);
        persistPendingWatchlist(pending);
        const watchlist = pending.operations.reduce<Watchlist | null>(
          (current, change) => updateWatchlist(current, change) ?? current, payload.state.marketWatchlist,
        );
        commitWatchlist(watchlist);
      }
      setWatchlistIssue("");
    } finally {
      if (watchlistFlushing.current === epoch) watchlistFlushing.current = null;
    }
  }, [commitWatchlist, sendUserWrite]);

  useEffect(() => {
    void flushWatchlist();
    const pending = () => {
      const guest = stateSnapshotRef.current.marketWatchlist;
      if (authStatus === "guest" && guestWatchlistDirty.current && guest) void syncGuestWatchlist(guest);
      else void flushWatchlist();
    };
    window.addEventListener("online", pending);
    return () => window.removeEventListener("online", pending);
  }, [authRevision, authStatus, flushWatchlist, syncGuestWatchlist]);

  const changeWatchlist = useCallback((operation: WatchlistOperation) => {
    if (authStatus === "loading" || authTransitioningRef.current ||
        (!activeUserIdRef.current && (accountRef.current || readStorageScope() === "account"))) {
      setWatchlistIssue("账号正在同步，请稍后再试。");
      return;
    }
    const next = updateWatchlist(stateSnapshotRef.current.marketWatchlist, operation);
    if (!next) {
      setWatchlistIssue("自选最多可保存 500 项。");
      return;
    }
    commitWatchlist(next);
    if (!accountRef.current || !activeUserIdRef.current) {
      void syncGuestWatchlist(next);
      setWatchlistIssue("");
      return;
    }
    const owner = activeUserIdRef.current;
    const pending = watchlistPending.current?.owner === owner
      ? watchlistPending.current : readPendingWatchlist(owner);
    watchlistPending.current = pending;
    const pendingMerge = pending.operations.findIndex(change => change.action === "merge");
    const merge = pending.operations[pendingMerge];
    if (operation.action === "remove" && merge?.action === "merge" && watchlistFlushing.current === null) {
      merge.watchlist = { ...merge.watchlist, entries: merge.watchlist.entries.filter(entry => watchlistKey(entry) !== operation.key) };
      pending.operations.splice(pendingMerge, 0, operation);
    } else {
      pending.operations.push(operation);
    }
    persistPendingWatchlist(pending);
    void flushWatchlist();
  }, [authStatus, commitWatchlist, flushWatchlist, syncGuestWatchlist]);

  const toggleBookmark = useCallback(
    (id: string) => {
      const epoch = sessionEpoch;
      const bookmarks = stateSnapshotRef.current.bookmarks;
      const exists = bookmarks.includes(id);
      const next = exists ? bookmarks.filter((item) => item !== id) : [id, ...bookmarks];
      setBookmarks(next);
      stateSnapshotRef.current.bookmarks = next;
      persistLocalField("bookmarks", JSON.stringify(next));
      const initialCount = articleIndex.get(id)?.bookmarkCount ?? 0;
      setBookmarkCounts((current) => new Map(current).set(
        id, Math.max(exists ? 0 : 1, (current.get(id) ?? initialCount) + (exists ? -1 : 1))
      ));

      void sendUserWrite("/api/user/bookmarks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ articleId: id, bookmarked: !exists }),
      })
        .then((res) => {
          if (res?.ok) return res.json();
          if (epoch === sessionEpoch && accountRef.current && stateSnapshotRef.current.bookmarks === next) {
            setBookmarks(bookmarks);
            stateSnapshotRef.current.bookmarks = bookmarks;
            persistLocalField("bookmarks", JSON.stringify(bookmarks));
            setBookmarkCounts((current) => {
              const restored = new Map(current);
              restored.set(id, Math.max(0, (current.get(id) ?? initialCount) + (exists ? 1 : -1)));
              return restored;
            });
          }
          return null;
        })
        .then((data: { bookmarkCount?: number } | null) => {
          const count = data?.bookmarkCount;
          if (typeof count === "number" && epoch === sessionEpoch &&
              stateSnapshotRef.current.bookmarks.includes(id) === !exists) {
            setBookmarkCounts((current) => new Map(current).set(id, count));
          }
        })
        .catch(() => {});
    },
    [articleIndex, persistLocalField, sendUserWrite]
  );

  const clearBookmarks = useCallback(() => {
    setBookmarkCounts(new Map());
    setBookmarks([]);
    stateSnapshotRef.current.bookmarks = [];
    persistLocalField("bookmarks", "[]");
    void sendUserWrite("/api/user/bookmarks", { method: "DELETE" });
  }, [persistLocalField, sendUserWrite]);

  const restoreBookmarks = useCallback(
    (ids: string[]) => {
      setBookmarks(ids);
      stateSnapshotRef.current.bookmarks = ids;
      persistLocalField("bookmarks", JSON.stringify(ids));
      void sendUserWrite("/api/user/bookmarks", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ articleIds: ids }),
      });
    },
    [persistLocalField, sendUserWrite]
  );

  const clearHistory = useCallback(() => {
    setHistoryIds([]);
    stateSnapshotRef.current.historyIds = [];
    persistLocalField("history", "[]");
    void sendUserWrite("/api/user/history", { method: "DELETE" });
  }, [persistLocalField, sendUserWrite]);

  const isBookmarked = useCallback((id: string) => bookmarks.includes(id), [bookmarks]);

  const resetLocalData = useCallback(() => {
    const scope: StorageScope = accountRef.current ? "account" : "guest";
    resetStateToDefaults();
    clearLocalUserData(scope, activeUserIdRef.current);
    if (scope === "guest") {
      guestDirtyOfflineRef.current = false;
    }
    void sendUserWrite("/api/user/state", { method: "DELETE" });
  }, [resetStateToDefaults, sendUserWrite]);

  const recordRead = useCallback(
    (id: string) => {
      const epoch = sessionEpoch;
      const previousBookmarks = stateSnapshotRef.current.bookmarks;
      const next = recentArticleIds([id, ...stateSnapshotRef.current.historyIds]);
      stateSnapshotRef.current.historyIds = next;
      setHistoryIds(next);
      persistLocalField("history", JSON.stringify(next));
      void sendUserWrite("/api/user/history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ articleId: id }),
      }).then(async (res) => {
        if (!res?.ok) return;
        const data = await res.json();
        if (epoch !== sessionEpoch || data.sourceMode !== "cloudflare-d1") return;
        if (stateSnapshotRef.current.historyIds === next && Array.isArray(data.historyIds)) {
          const ids = recentArticleIds(data.historyIds);
          stateSnapshotRef.current.historyIds = ids;
          setHistoryIds(ids);
          persistLocalField("history", JSON.stringify(ids));
        }
        if (previousBookmarks === stateSnapshotRef.current.bookmarks && typeof data.bookmarkCount === "number") {
          setBookmarkCounts((current) => new Map(current).set(id, data.bookmarkCount));
        }
      }).catch(() => {});
    },
    [persistLocalField, sendUserWrite]
  );

  const openArticle = useCallback((id: string) => {
    setActiveArticleId(id);
  }, []);

  // Wait for account hydration before recording deep links or an early tap.
  const recordedArticle = useRef<string | null>(null);
  useEffect(() => {
    if (!activeArticleId) {
      recordedArticle.current = null;
    } else if (authStatus !== "loading" && recordedArticle.current !== activeArticleId) {
      recordedArticle.current = activeArticleId;
      recordRead(activeArticleId);
    }
  }, [activeArticleId, authStatus, recordRead]);

  const closeArticle = useCallback(() => {
    setActiveArticleId(null);
  }, []);

  return (
    <AppContext.Provider
      value={{
        articles,
        getArticleById,
        getRelatedArticles,
        cloudSyncMode,
        authStatus,
        account,
        accountAvailable,
        turnstileSiteKey,
        passwordResetAvailable,
        syncingState,
        authRevision,
        refreshAuth,
        login,
        register,
        forgotPassword,
        resetPassword,
        changePassword,
        changeEmail,
        logout,
        logoutOthers,
        deleteAccount,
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
        saveProfile,
        bookmarks,
        isBookmarked,
        toggleBookmark,
        clearBookmarks,
        restoreBookmarks,
        historyIds,
        clearHistory,
        recordRead,
        bookmarkCounts,
        marketBoardIds,
        setMarketBoardIds,
        watchlistEntries: marketWatchlist?.entries ?? defaultWatchlist,
        changeWatchlist,
        watchlistIssue,
        retryWatchlist: flushWatchlist,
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
