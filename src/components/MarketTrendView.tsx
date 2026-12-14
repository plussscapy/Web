"use client";

import { MacroOverview } from "./MacroOverview";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAppState } from "@/components/AppProviders";
import { JapanKoreaTabView } from "@/components/JapanKoreaTabView";
import { MarketBoardEditorSheet } from "@/components/MarketBoardEditorSheet";
import { MarketFollowedBoardsSheet } from "@/components/MarketFollowedBoardsSheet";
import { MarketPriceChart } from "@/components/MarketPriceChart";
import { RollingPrice } from "@/components/RollingPrice";
import { SectorBoardTabView } from "@/components/SectorBoardTabView";
import { WatchlistTabView } from "@/components/WatchlistTabView";
import { useMarketPolling } from "@/components/useMarketPolling";
import type { LiveMarketPayload, MarketUpdate } from "@/lib/db/market-store";
import {
  DEFAULT_BOARD_IDS,
  FEATURED_MARKET_BOARD_COUNT,
  MARKET_RANGES,
  DESKTOP_FEATURED_MARKET_BOARD_COUNT,
  type MarketIndexData,
  type MarketRange,
  type TrendPoint,
} from "@/lib/market-data";
import { US_EXTENDED_ETFS, type UsExtendedMarket, type UsExtendedSymbol } from "@/lib/market-extended-contract";
import { getMarketSessions, toMarketLocalPoints } from "@/lib/market-sessions";
type MarketSubTab = "overview" | "watchlist" | "jk" | "sectors";
type UsExtendedBoardId = keyof typeof US_EXTENDED_ETFS;
type UsExtendedSessionId = keyof UsExtendedMarket["sessions"];
type ExtendedFetchStatus = "idle" | "loading" | "ready" | "error";

interface ExtendedBoardEntry {
  status: ExtendedFetchStatus;
  data?: UsExtendedMarket;
  pollFailed?: boolean;
}

interface IntradaySessionOption {
  id: string;
  label: string;
  hours: string;
  points: TrendPoint[];
  kind: "index" | "etf";
  etfSymbol?: UsExtendedSymbol;
  date?: string;
  status?: ExtendedFetchStatus;
}

const DEFAULT_PRE_HOURS = "04:00–09:30";
const DEFAULT_POST_HOURS = "16:00–20:00";

const QUICK_INDEX_SHORTCUT_IDS = ["spx", "ixic", "ndx", "dji", "rut", "hsi", "csi300"] as const;

function isUsExtendedBoardId(id: string): id is UsExtendedBoardId {
  return Object.prototype.hasOwnProperty.call(US_EXTENDED_ETFS, id);
}

function isUsExtendedSessionId(id: string): id is UsExtendedSessionId {
  return id === "pre" || id === "post";
}

const MARKET_SUB_TABS: {
  key: MarketSubTab;
  label: string;
  title: string;
  subtitle: string;
}[] = [
  {
    key: "overview",
    label: "大盘",
    title: "大盘走势",
    subtitle: "追踪 A 股、港股与美股核心宽基指数及板块走势",
  },
  {
    key: "watchlist",
    label: "自选",
    title: "我的自选",
    subtitle: "一站式追踪关注标的、ETF 与全球指数涨跌表现",
  },
  {
    key: "jk",
    label: "日韩",
    title: "日韩市场",
    subtitle: "追踪韩国 KOSPI、KOSDAQ 与日本日经 225、TOPIX",
  },
  {
    key: "sectors",
    label: "板块",
    title: "指数与板块",
    subtitle: "浏览全球主要市场指数、A 股行业板块及美股代表主题涨跌",
  },
];

const DESKTOP_MARKET_QUERY = "(min-width: 1024px) and (hover: hover) and (pointer: fine)";

function formatPrice(val: number): string {
  return val.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatUsd(val: number): string {
  return `$${formatPrice(val)}`;
}

function formatSigned(val: number, suffix = ""): string {
  const sign = val > 0 ? "+" : "";
  return `${sign}${val.toFixed(2)}${suffix}`;
}

function MiniSparkline({
  points,
  color,
}: {
  points: TrendPoint[];
  color: string;
}) {
  if (!points.length) {
    return <span className="w-[54px] h-[22px] shrink-0" aria-hidden="true" />;
  }
  const vals = points.map((p) => p.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = Math.max(max - min, 0.01);
  const w = 54;
  const h = 22;
  const d = points
    .map((p, i) => {
      const x = points.length <= 1 ? 0 : (i / (points.length - 1)) * w;
      const y = h - 2 - ((p.value - min) / span) * (h - 4);
      return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="shrink-0">
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MarketTrendView({ initialMarket }: { initialMarket: LiveMarketPayload }) {
  const { marketColor, resolvedTheme, marketBoardIds, setMarketBoardIds } = useAppState();
  const [liveMarket, setLiveMarket] = useState(initialMarket);
  const snapshotRef = useRef(initialMarket.snapshot);
  const [desktop, setDesktop] = useState(false);
  const [activeTab, setActiveTab] = useState<MarketSubTab>("overview");
  const [editorOpen, setEditorOpen] = useState(false);
  const [allFollowedOpen, setAllFollowedOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string>(DEFAULT_BOARD_IDS[0]);
  const [temporaryBoardId, setTemporaryBoardId] = useState<string | null>(null);
  const [range, setRange] = useState<MarketRange>("1d");
  const [sessionSelection, setSessionSelection] = useState<{ boardId: string; id: string }>({
    boardId: DEFAULT_BOARD_IDS[0],
    id: "all",
  });
  const [sessionMenuOpen, setSessionMenuOpen] = useState(false);
  const [extendedByBoard, setExtendedByBoard] = useState<
    Partial<Record<UsExtendedBoardId, ExtendedBoardEntry>>
  >({});
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [seriesUpdate, setSeriesUpdate] = useState<{
    key: string;
    points: TrendPoint[];
    officialClose?: MarketIndexData["officialClose"];
  }>();

  // Fullscreen & orientation state
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [nativeFullscreenActive, setNativeFullscreenActive] = useState(false);
  const [orientationLocked, setOrientationLocked] = useState(false);
  const [pendingFocus, setPendingFocus] = useState<{
    target: "enter" | "exit";
    seq: number;
  } | null>(null);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({
    width: 1024,
    height: 768,
  });

  const fullscreenHostRef = useRef<HTMLDivElement>(null);
  const trendAnchorRef = useRef<HTMLDivElement>(null);
  const pendingScrollToChartRef = useRef(false);
  const enterFullscreenBtnRef = useRef<HTMLButtonElement>(null);
  const exitFullscreenBtnRef = useRef<HTMLButtonElement>(null);
  const sessionMenuContainerRef = useRef<HTMLDivElement>(null);
  const isFullscreenRef = useRef(false);
  const nativeFullscreenRef = useRef(false);
  const sessionMenuOpenRef = useRef(false);
  const fullscreenSessionSeqRef = useRef(0);
  const focusRequestSeqRef = useRef(0);

  isFullscreenRef.current = isFullscreen;
  nativeFullscreenRef.current = nativeFullscreenActive;
  sessionMenuOpenRef.current = sessionMenuOpen;

  const requestFullscreenFocus = useCallback((target: "enter" | "exit") => {
    focusRequestSeqRef.current += 1;
    setPendingFocus({ target, seq: focusRequestSeqRef.current });
  }, []);

  useEffect(() => {
    const query = window.matchMedia(DESKTOP_MARKET_QUERY);
    const update = () => setDesktop(query.matches);
    update();
    if (query.addEventListener) {
      query.addEventListener("change", update);
      return () => query.removeEventListener("change", update);
    }
    query.addListener(update);
    return () => query.removeListener(update);
  }, []);

  // Track viewport geometry for native vs simulated landscape fullscreen
  useEffect(() => {
    const updateViewport = () => {
      const vv = window.visualViewport;
      setViewportSize({
        width: Math.round(vv?.width ?? window.innerWidth),
        height: Math.round(vv?.height ?? window.innerHeight),
      });
    };
    updateViewport();
    window.addEventListener("resize", updateViewport);
    window.addEventListener("orientationchange", updateViewport);
    window.visualViewport?.addEventListener("resize", updateViewport);
    return () => {
      window.removeEventListener("resize", updateViewport);
      window.removeEventListener("orientationchange", updateViewport);
      window.visualViewport?.removeEventListener("resize", updateViewport);
    };
  }, []);

  const finalizeExitFullscreen = useCallback(() => {
    if (!isFullscreenRef.current && !nativeFullscreenRef.current) return;
    isFullscreenRef.current = false;
    nativeFullscreenRef.current = false;
    fullscreenSessionSeqRef.current += 1;
    try {
      const orientation = screen.orientation as
        | (ScreenOrientation & { unlock?: () => void })
        | undefined;
      orientation?.unlock?.();
    } catch {
      // Ignore unsupported orientation unlock
    }
    setOrientationLocked(false);
    setNativeFullscreenActive(false);
    setSessionMenuOpen(false);
    setIsFullscreen(false);
    requestFullscreenFocus("enter");
  }, [requestFullscreenFocus]);

  const enterFullscreen = useCallback(async () => {
    if (isFullscreenRef.current) return;
    const sessionSeq = ++fullscreenSessionSeqRef.current;
    isFullscreenRef.current = true;
    const el = fullscreenHostRef.current as
      | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void })
      | null;
    setSessionMenuOpen(false);
    setIsFullscreen(true);
    requestFullscreenFocus("exit");

    let enteredNative = false;
    if (el) {
      try {
        if (typeof el.requestFullscreen === "function") {
          await el.requestFullscreen();
          enteredNative = true;
        } else if (typeof el.webkitRequestFullscreen === "function") {
          await el.webkitRequestFullscreen();
          enteredNative = true;
        }
      } catch {
        enteredNative = false;
      }
    }
    if (fullscreenSessionSeqRef.current !== sessionSeq) return;
    nativeFullscreenRef.current = enteredNative;
    setNativeFullscreenActive(enteredNative);

    const isMobileLike =
      window.matchMedia("(pointer: coarse)").matches ||
      Math.min(window.innerWidth, window.innerHeight) < 820;

    if (isMobileLike) {
      const orientation = screen.orientation as
        | (ScreenOrientation & { lock?: (orientation: string) => Promise<void> })
        | undefined;
      if (orientation && typeof orientation.lock === "function") {
        try {
          await orientation.lock("landscape");
          if (fullscreenSessionSeqRef.current !== sessionSeq) return;
          setOrientationLocked(true);
        } catch {
          if (fullscreenSessionSeqRef.current !== sessionSeq) return;
          setOrientationLocked(false);
        }
      } else {
        setOrientationLocked(false);
      }
    } else {
      setOrientationLocked(false);
    }

    if (fullscreenSessionSeqRef.current === sessionSeq) {
      requestFullscreenFocus("exit");
    }
  }, [requestFullscreenFocus]);

  const exitFullscreen = useCallback(async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const wasFullscreen = isFullscreenRef.current || nativeFullscreenRef.current;
    const startSessionSeq = fullscreenSessionSeqRef.current;
    try {
      if (doc.fullscreenElement && typeof doc.exitFullscreen === "function") {
        await doc.exitFullscreen();
      } else if (doc.webkitFullscreenElement && typeof doc.webkitExitFullscreen === "function") {
        await doc.webkitExitFullscreen();
      }
    } catch {
      // Continue cleanup even if native exit rejects
    }
    if (
      fullscreenSessionSeqRef.current === startSessionSeq &&
      (isFullscreenRef.current || nativeFullscreenRef.current)
    ) {
      finalizeExitFullscreen();
    } else if (wasFullscreen && !isFullscreenRef.current && !nativeFullscreenRef.current) {
      requestFullscreenFocus("enter");
    }
  }, [finalizeExitFullscreen, requestFullscreenFocus]);

  // Apply fullscreen enter/exit focus after React commits the target button and browser transitions settle
  useEffect(() => {
    if (!pendingFocus) return;
    if (pendingFocus.target === "exit" && !isFullscreen) return;
    if (pendingFocus.target === "enter" && isFullscreen) return;

    const getTargetButton = () =>
      pendingFocus.target === "exit"
        ? exitFullscreenBtnRef.current
        : enterFullscreenBtnRef.current;

    const focusTarget = (force: boolean) => {
      const btn = getTargetButton();
      if (!btn || !btn.isConnected) return false;
      const active = document.activeElement;
      if (active === btn) return true;
      if (
        !force &&
        active &&
        active !== document.body &&
        active !== document.documentElement &&
        active !== fullscreenHostRef.current
      ) {
        return false;
      }
      try {
        btn.focus({ preventScroll: true });
      } catch {
        btn.focus();
      }
      return document.activeElement === btn;
    };

    focusTarget(true);

    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      focusTarget(false);
      raf2 = window.requestAnimationFrame(() => {
        focusTarget(false);
      });
    });

    const timer1 = window.setTimeout(() => {
      focusTarget(false);
    }, 60);

    const timer2 = window.setTimeout(() => {
      focusTarget(false);
      setPendingFocus((current) =>
        current && current.seq === pendingFocus.seq ? null : current
      );
    }, 200);

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      window.clearTimeout(timer1);
      window.clearTimeout(timer2);
    };
  }, [pendingFocus, isFullscreen, nativeFullscreenActive, orientationLocked]);

  // Listen for browser/system exiting native fullscreen
  useEffect(() => {
    const handleFsChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      const fsEl = doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
      if (!fsEl && isFullscreenRef.current && nativeFullscreenRef.current) {
        finalizeExitFullscreen();
      }
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    document.addEventListener("webkitfullscreenchange", handleFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFsChange);
      document.removeEventListener("webkitfullscreenchange", handleFsChange);
    };
  }, [finalizeExitFullscreen]);

  // Lock body scroll and handle Escape in fullscreen mode
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (sessionMenuOpenRef.current) {
        e.preventDefault();
        setSessionMenuOpen(false);
        return;
      }
      e.preventDefault();
      void exitFullscreen();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isFullscreen, exitFullscreen]);

  // Close session popover on outside click or Escape (when not in fullscreen)
  useEffect(() => {
    if (!sessionMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      const container = sessionMenuContainerRef.current;
      if (container && !container.contains(target)) {
        setSessionMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isFullscreenRef.current) {
        e.preventDefault();
        setSessionMenuOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [sessionMenuOpen]);

  // Clean up orientation lock if component unmounts while fullscreen
  useEffect(() => {
    return () => {
      if (!isFullscreenRef.current) return;
      try {
        const orientation = screen.orientation as
          | (ScreenOrientation & { unlock?: () => void })
          | undefined;
        orientation?.unlock?.();
      } catch {
        // Ignore
      }
    };
  }, []);

  const allBoards = liveMarket.boards;

  const boardIds = useMemo(() => {
    const seen = new Set<string>();
    const valid = marketBoardIds.filter((id) => {
      if (seen.has(id) || !allBoards.some((b) => b.id === id)) return false;
      seen.add(id);
      return true;
    });
    return valid.length > 0 ? valid : DEFAULT_BOARD_IDS;
  }, [marketBoardIds, allBoards]);

  useEffect(() => {
    if (!boardIds.includes(selectedId)) {
      setSelectedId(boardIds[0]);
    }
  }, [boardIds, selectedId]);

  useEffect(() => {
    if (!temporaryBoardId) return;
    if (!allBoards.some((b) => b.id === temporaryBoardId)) {
      setTemporaryBoardId(null);
      return;
    }
    if (boardIds.includes(temporaryBoardId)) {
      setSelectedId(temporaryBoardId);
      setTemporaryBoardId(null);
    }
  }, [allBoards, boardIds, temporaryBoardId]);

  const handleChangeBoardIds = (nextIds: string[]) => {
    const seen = new Set<string>();
    const cleaned = nextIds.filter((id) => {
      if (seen.has(id) || !allBoards.some((b) => b.id === id)) return false;
      seen.add(id);
      return true;
    });
    if (cleaned.length === 0) return;
    setMarketBoardIds(cleaned);
    if (temporaryBoardId && cleaned.includes(temporaryBoardId)) {
      setTemporaryBoardId(null);
      setSelectedId(temporaryBoardId);
      return;
    }
    if (!cleaned.includes(selectedId)) {
      setSelectedId(cleaned[0]);
    }
  };

  const followedBoards = useMemo(
    () =>
      boardIds
        .map((id) => allBoards.find((item) => item.id === id))
        .filter((item): item is MarketIndexData => Boolean(item)),
    [boardIds, allBoards]
  );

  const featuredLimit = desktop ? DESKTOP_FEATURED_MARKET_BOARD_COUNT : FEATURED_MARKET_BOARD_COUNT;
  const featuredBoards = followedBoards.slice(0, featuredLimit);

  const quickShortcutBoards = useMemo(() => {
    const featuredSet = new Set(featuredBoards.map((item) => item.id));
    const boardMap = new Map(allBoards.map((item) => [item.id, item]));
    return QUICK_INDEX_SHORTCUT_IDS
      .filter((id) => !featuredSet.has(id))
      .map((id) => boardMap.get(id))
      .filter((item): item is MarketIndexData => Boolean(item));
  }, [allBoards, featuredBoards]);

  const temporaryBoard = useMemo(
    () =>
      temporaryBoardId
        ? allBoards.find((item) => item.id === temporaryBoardId) ?? null
        : null,
    [allBoards, temporaryBoardId]
  );

  const activeBoard = useMemo(
    () =>
      temporaryBoard ??
      followedBoards.find((item) => item.id === selectedId) ??
      followedBoards[0] ??
      allBoards[0],
    [temporaryBoard, followedBoards, selectedId, allBoards]
  );

  const makeMarketUrl = useCallback(() => (
    `/api/market?snapshot=${encodeURIComponent(snapshotRef.current)}&regions=${activeTab === "jk" ? "1" : "0"}`
  ), [activeTab]);

  useMarketPolling<MarketUpdate>(makeMarketUrl, (data) => {
    snapshotRef.current = data.snapshot;
    setLiveMarket((previous) => ({
      ...data,
      boards: data.boards.map((board) => {
        const saved = previous.boards.find((item) => item.id === board.id);
        if (!saved) {
          return {
            ...board,
            series: board.series ?? { "1d": [], "5d": [], "1m": [], "1y": [], "1M": [] },
          };
        }
        const quote = saved.updatedAt !== "—" && (board.updatedAt === "—" || saved.updatedAt > board.updatedAt)
          ? saved : board;
        return { ...quote, series: board.series ?? saved.series };
      }),
      watchlist: data.watchlist.map((item) => {
        const saved = previous.watchlist.find((entry) => entry.id === item.id);
        if (!saved) return item;
        return saved.updatedAt && saved.updatedAt > (item.updatedAt ?? "") ? saved : item;
      }),
    }));
    setRefreshFailed(data.mode !== "source");
  }, () => setRefreshFailed(true));

  const seriesKey = `${activeBoard.id}-${range}`;
  const seriesUrl = `/api/market/series?board=${encodeURIComponent(activeBoard.id)}&range=${range}`;
  useMarketPolling<{ points: TrendPoint[]; officialClose?: MarketIndexData["officialClose"] }>(
    activeTab === "overview" ? seriesUrl : null,
    (data) => setSeriesUpdate({ ...data, key: seriesKey }),
  );
  const activeIndex = useMemo(() => {
    if (seriesUpdate?.key !== seriesKey) return activeBoard;
    return {
      ...activeBoard,
      series: { ...activeBoard.series, [range]: seriesUpdate.points },
      officialClose: seriesUpdate.officialClose ?? activeBoard.officialClose,
    };
  }, [activeBoard, range, seriesKey, seriesUpdate]);

  const sessionId = sessionSelection.boardId === activeIndex.id ? sessionSelection.id : "all";
  const setSessionId = useCallback(
    (nextId: string) => {
      setSessionSelection({ boardId: activeIndex.id, id: nextId });
    },
    [activeIndex.id],
  );

  // Reset intraday session selection when switching index
  useEffect(() => {
    setSessionSelection({ boardId: activeIndex.id, id: "all" });
    setSessionMenuOpen(false);
  }, [activeIndex.id]);

  // Close session popover when leaving intraday range
  useEffect(() => {
    if (range !== "1d") {
      setSessionMenuOpen(false);
    }
  }, [range]);

  const usExtendedBoardId = isUsExtendedBoardId(activeIndex.id) ? activeIndex.id : null;
  const usExtendedSymbol = usExtendedBoardId ? US_EXTENDED_ETFS[usExtendedBoardId] : null;
  const activeExtendedEntry = usExtendedBoardId ? extendedByBoard[usExtendedBoardId] : undefined;
  const activeExtendedData = activeExtendedEntry?.data;
  const activeExtendedSessionId =
    range === "1d" && usExtendedBoardId && isUsExtendedSessionId(sessionId) ? sessionId : null;
  const isExtendedSession = activeExtendedSessionId !== null;
  const extendedSymbol = activeExtendedData?.symbol ?? usExtendedSymbol;
  const extendedSource = activeExtendedData?.source ?? "Yahoo Finance";

  const shouldPollExtended =
    activeTab === "overview" && isExtendedSession && Boolean(usExtendedBoardId);
  const extendedPollUrl =
    shouldPollExtended && usExtendedBoardId
      ? `/api/market/extended?id=${encodeURIComponent(usExtendedBoardId)}`
      : null;

  useEffect(() => {
    if (!shouldPollExtended || !usExtendedBoardId) return;
    setExtendedByBoard((prev) => {
      const current = prev[usExtendedBoardId];
      if (current?.data || current?.status === "loading") return prev;
      return {
        ...prev,
        [usExtendedBoardId]: { ...current, status: "loading", pollFailed: false },
      };
    });
  }, [shouldPollExtended, usExtendedBoardId]);

  useMarketPolling<UsExtendedMarket>(
    extendedPollUrl,
    (raw) => {
      if (!usExtendedBoardId) return;
      if (raw.symbol !== US_EXTENDED_ETFS[usExtendedBoardId]) {
        setExtendedByBoard((prev) => {
          const current = prev[usExtendedBoardId];
          if (current?.data) {
            return {
              ...prev,
              [usExtendedBoardId]: { ...current, pollFailed: true },
            };
          }
          return {
            ...prev,
            [usExtendedBoardId]: { status: "error", pollFailed: true },
          };
        });
        return;
      }
      setExtendedByBoard((prev) => ({
        ...prev,
        [usExtendedBoardId]: { status: "ready", data: raw, pollFailed: false },
      }));
    },
    () => {
      if (!usExtendedBoardId) return;
      setExtendedByBoard((prev) => {
        const current = prev[usExtendedBoardId];
        if (current?.data) {
          return {
            ...prev,
            [usExtendedBoardId]: { ...current, pollFailed: true },
          };
        }
        return {
          ...prev,
          [usExtendedBoardId]: { status: "error", pollFailed: true },
        };
      });
    },
  );

  // Prefetch US extended sessions once when opening the intraday menu so status & hours stay accurate
  useEffect(() => {
    if (
      activeTab !== "overview" ||
      range !== "1d" ||
      !sessionMenuOpen ||
      !usExtendedBoardId ||
      shouldPollExtended
    ) {
      return;
    }
    const targetBoardId = usExtendedBoardId;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8_000);
    let cancelled = false;

    setExtendedByBoard((prev) => {
      const current = prev[targetBoardId];
      if (current?.data || current?.status === "loading") return prev;
      return {
        ...prev,
        [targetBoardId]: { ...current, status: "loading", pollFailed: false },
      };
    });

    (async () => {
      try {
        const response = await fetch(
          `/api/market/extended?id=${encodeURIComponent(targetBoardId)}`,
          { cache: "no-store", signal: controller.signal },
        );
        if (!response.ok) throw new Error(`Extended market HTTP ${response.status}`);
        const raw: UsExtendedMarket = await response.json();
        if (cancelled) return;
        if (raw.symbol !== US_EXTENDED_ETFS[targetBoardId]) throw new Error("Invalid extended market payload");
        setExtendedByBoard((prev) => ({
          ...prev,
          [targetBoardId]: { status: "ready", data: raw, pollFailed: false },
        }));
      } catch {
        if (cancelled) return;
        setExtendedByBoard((prev) => {
          const current = prev[targetBoardId];
          if (current?.data) {
            return {
              ...prev,
              [targetBoardId]: { ...current, pollFailed: true },
            };
          }
          return {
            ...prev,
            [targetBoardId]: { status: "error", pollFailed: true },
          };
        });
      } finally {
        window.clearTimeout(timeout);
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [activeTab, range, sessionMenuOpen, usExtendedBoardId, shouldPollExtended]);

  const marketSessions = useMemo(() => getMarketSessions(activeIndex), [activeIndex]);
  const sessionOptions = useMemo<IntradaySessionOption[]>(() => {
    const indexOptions: IntradaySessionOption[] = marketSessions.options.map((opt) => ({
      ...opt,
      kind: "index",
    }));
    if (!usExtendedSymbol) return indexOptions;
    const status: ExtendedFetchStatus = activeExtendedEntry?.status ?? "idle";
    const preSession = activeExtendedData?.sessions.pre;
    const postSession = activeExtendedData?.sessions.post;
    const symbol = activeExtendedData?.symbol ?? usExtendedSymbol;
    return [
      ...indexOptions,
      {
        id: "pre",
        label: "盘前",
        hours: preSession?.hours ?? DEFAULT_PRE_HOURS,
        points: preSession?.points ?? [],
        kind: "etf",
        etfSymbol: symbol,
        date: preSession?.date,
        status,
      },
      {
        id: "post",
        label: "盘后",
        hours: postSession?.hours ?? DEFAULT_POST_HOURS,
        points: postSession?.points ?? [],
        kind: "etf",
        etfSymbol: symbol,
        date: postSession?.date,
        status,
      },
    ];
  }, [marketSessions.options, usExtendedSymbol, activeExtendedEntry?.status, activeExtendedData]);

  const canSelectSession = sessionOptions.length > 1;
  const indexSessionOptions = useMemo(
    () => sessionOptions.filter((opt) => opt.kind === "index"),
    [sessionOptions],
  );
  const etfSessionOptions = useMemo(
    () => sessionOptions.filter((opt) => opt.kind === "etf"),
    [sessionOptions],
  );
  const activeSession = useMemo(
    () => sessionOptions.find((opt) => opt.id === sessionId) ?? sessionOptions[0],
    [sessionOptions, sessionId],
  );
  const activeTimeZoneLabel = isExtendedSession
    ? activeExtendedData?.timeZoneLabel ?? marketSessions.timeZoneLabel
    : marketSessions.timeZoneLabel;

  const activeBoardRank = followedBoards.findIndex((item) => item.id === activeIndex.id);
  const isTemporarySelected = activeBoardRank === -1;
  const isOverflowSelected = activeBoardRank >= featuredLimit;

  const redHex = resolvedTheme === "dark" ? "#f87171" : "#dc2626";
  const greenHex = resolvedTheme === "dark" ? "#4ade80" : "#16a34a";
  const bullHex = marketColor === "global" ? greenHex : redHex;
  const bearHex = marketColor === "global" ? redHex : greenHex;
  const etfBadgeStyle = useMemo<React.CSSProperties>(
    () =>
      resolvedTheme === "dark"
        ? {
            backgroundColor: "rgba(245, 158, 11, 0.16)",
            borderColor: "rgba(251, 191, 36, 0.34)",
            color: "#fcd34d",
          }
        : {
            backgroundColor: "#fef3c7",
            borderColor: "rgba(217, 119, 6, 0.28)",
            color: "#92400e",
          },
    [resolvedTheme],
  );

  const points = useMemo(() => {
    if (range === "1d") {
      return activeSession?.points ?? [];
    }
    if (range === "5d") {
      return toMarketLocalPoints(activeIndex, activeIndex.series["5d"] ?? []);
    }
    return activeIndex.series[range] ?? [];
  }, [activeIndex, activeSession, range]);

  const hasQuote = activeIndex.quoteMode !== "unavailable" && activeIndex.price > 0;
  const isUp = activeIndex.change >= 0;
  const first = points[0];
  const last = points[points.length - 1];
  const sessionPrevClose =
    !isExtendedSession &&
    range === "1d" &&
    first?.time?.slice(0, 10) === activeIndex.updatedAt.slice(0, 10)
      ? activeIndex.prevClose
      : 0;
  const etfSessionDelta =
    isExtendedSession && first && last ? last.value - first.value : null;
  const etfSessionDeltaPct =
    isExtendedSession && first && last && first.value > 0
      ? ((last.value - first.value) / first.value) * 100
      : null;

  const intradayEmptyMessage = useMemo(() => {
    if (range !== "1d" || points.length > 0) return undefined;
    if (isExtendedSession && activeSession && extendedSymbol) {
      const dateSuffix = activeSession.date ? ` ${activeSession.date}` : "";
      if (!activeExtendedEntry || activeExtendedEntry.status === "loading" || activeExtendedEntry.status === "idle") {
        return `正在加载 ${extendedSymbol}（${activeIndex.name}跟踪 ETF，美元报价）${activeSession.label}分时数据（${activeTimeZoneLabel} ${activeSession.hours}）…`;
      }
      if (activeExtendedEntry?.status === "error") {
        return `暂未获取到 ${extendedSymbol}（${activeIndex.name}跟踪 ETF，美元报价）${activeSession.label}分时数据（${extendedSource} · ${activeTimeZoneLabel} ${activeSession.hours}），请稍后重试`;
      }
      return `${extendedSource} 暂无 ${extendedSymbol}（${activeIndex.name}跟踪 ETF，美元报价）${activeSession.label}分时数据（${activeTimeZoneLabel}${dateSuffix} ${activeSession.hours}）`;
    }
    if (activeSession && activeSession.id !== "all") {
      return `当前数据源暂未提供「${activeSession.label}」（${marketSessions.timeZoneLabel} ${activeSession.hours}）分时数据`;
    }
    return `当前数据源暂未提供「${activeIndex.name}」分时数据（${marketSessions.timeZoneLabel}）`;
  }, [
    range,
    points.length,
    isExtendedSession,
    activeSession,
    extendedSymbol,
    activeExtendedEntry?.status,
    activeIndex.name,
    activeTimeZoneLabel,
    extendedSource,
    marketSessions.timeZoneLabel,
  ]);

  const isPortrait = viewportSize.height > viewportSize.width;
  const simulatedLandscape = isFullscreen && isPortrait && !orientationLocked;

  const fullscreenInnerStyle = useMemo<React.CSSProperties | undefined>(() => {
    if (!isFullscreen) return undefined;
    if (simulatedLandscape) {
      return {
        position: "absolute",
        top: "50%",
        left: "50%",
        width: `${viewportSize.height}px`,
        height: `${viewportSize.width}px`,
        transform: "translate(-50%, -50%) rotate(90deg)",
        transformOrigin: "center center",
        backgroundColor: "var(--surface)",
        paddingTop: "max(10px, env(safe-area-inset-right, 0px))",
        paddingBottom: "max(10px, env(safe-area-inset-left, 0px))",
        paddingLeft: "max(14px, env(safe-area-inset-top, 0px))",
        paddingRight: "max(14px, env(safe-area-inset-bottom, 0px))",
      };
    }
    return {
      width: "100%",
      height: "100%",
      backgroundColor: "var(--surface)",
      paddingTop: "max(12px, env(safe-area-inset-top, 0px))",
      paddingBottom: "max(12px, env(safe-area-inset-bottom, 0px))",
      paddingLeft: "max(16px, env(safe-area-inset-left, 0px))",
      paddingRight: "max(16px, env(safe-area-inset-right, 0px))",
    };
  }, [isFullscreen, simulatedLandscape, viewportSize.height, viewportSize.width]);

  const breadthTotal = activeIndex.breadth.up + activeIndex.breadth.flat + activeIndex.breadth.down;
  const upWidth = (activeIndex.breadth.up / (breadthTotal || 1)) * 100;
  const flatWidth = (activeIndex.breadth.flat / (breadthTotal || 1)) * 100;
  const downWidth = (activeIndex.breadth.down / (breadthTotal || 1)) * 100;

  const handleOpenBoardChart = useCallback(
    (boardId?: string, options?: { scrollToChart?: boolean }) => {
      if (boardId && allBoards.some((b) => b.id === boardId)) {
        if (boardIds.includes(boardId)) {
          setTemporaryBoardId(null);
          setSelectedId(boardId);
        } else {
          setTemporaryBoardId(boardId);
        }
        if (options?.scrollToChart) {
          pendingScrollToChartRef.current = true;
        }
      }
      setActiveTab("overview");
    },
    [allBoards, boardIds],
  );

  const openedFromSearch = useRef(false);
  useEffect(() => {
    if (openedFromSearch.current) return;
    const params = new URLSearchParams(location.search);
    const board = params.get("board");
    const tab = params.get("tab");
    if (board) handleOpenBoardChart(board, { scrollToChart: true });
    if (tab === "sectors" || tab === "jk") setActiveTab(tab);
    openedFromSearch.current = true;
  }, [handleOpenBoardChart]);

  useEffect(() => {
    if (activeTab !== "overview" || !pendingScrollToChartRef.current) return;
    pendingScrollToChartRef.current = false;
    const frame = window.requestAnimationFrame(() => {
      const anchor = trendAnchorRef.current;
      if (anchor) {
        anchor.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeTab, activeIndex.id]);

  const activeTabMeta =
    MARKET_SUB_TABS.find((t) => t.key === activeTab) ?? MARKET_SUB_TABS[0];
  const activeTabIdx = Math.max(
    0,
    MARKET_SUB_TABS.findIndex((t) => t.key === activeTab)
  );

  const intradayButtonLabel =
    range === "1d" && activeSession && activeSession.id !== "all"
      ? activeSession.kind === "etf" && activeSession.etfSymbol
        ? `${activeSession.label}·${activeSession.etfSymbol}`
        : activeSession.label
      : "分时";

  const officialClose = activeIndex.officialClose;
  const chartInstrumentKey = isExtendedSession && extendedSymbol ? `etf-${extendedSymbol}` : "index";
  const chartName =
    isExtendedSession && extendedSymbol && activeSession
      ? `${extendedSymbol} 跟踪 ETF（${activeIndex.name}${activeSession.label}，美元报价）`
      : activeIndex.name;
  const chartTimeZoneLabel =
    isExtendedSession && extendedSymbol
      ? `${extendedSymbol} 跟踪 ETF 美元报价 · ${activeTimeZoneLabel}`
      : marketSessions.timeZoneLabel;
  const quoteTime = activeIndex.updatedAt.replace(/^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}):\d{2}$/, "$1");
  const closeLabel = isExtendedSession ? "指数收盘" : "正式收盘";
  const closeSummary = officialClose ? (
    <span className="tabular-nums" title={`${officialClose.date} · ${officialClose.source}`}>
      {closeLabel} <b className="font-semibold text-[var(--text)]">{formatPrice(officialClose.price)}</b>
    </span>
  ) : <span>暂无已确认收盘价</span>;

  return (
    <main className="app-shell pt-4 lg:pt-6 page-bottom-clearance flex flex-col gap-4 market-shell">
      {/* Page Title & Top Sub-Tab Switcher (大盘 / 自选 / 日韩 / 板块) */}
      <header className="anim-rise flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1
            className="m-0 text-[23px] lg:text-[26px] font-bold tracking-[-0.02em]"
            style={{ color: "var(--text)" }}
          >
            {activeTabMeta.title}
          </h1>
          <p className="m-0 mt-0.5 text-[12.5px]" style={{ color: "var(--muted)" }}>
            {activeTabMeta.subtitle}
          </p>
        </div>

        {/* Apple-Spring 4-Tab Switcher */}
        <div
          role="tablist"
          aria-label="走势子栏目"
          className="relative grid grid-cols-4 p-[3px] h-[38px] w-full sm:w-[296px] rounded-full shrink-0 border"
          style={{
            backgroundColor: "var(--subtle)",
            borderColor: "var(--border)",
          }}
        >
          <div
            aria-hidden="true"
            className="absolute top-[3px] left-[3px] bottom-[3px] rounded-full pointer-events-none shadow-sm"
            style={{
              width: "calc((100% - 6px) / 4)",
              backgroundColor: "var(--surface)",
              transform: `translate3d(${activeTabIdx * 100}%, 0, 0)`,
              transition: "transform 420ms var(--ease-apple-spring)",
            }}
          />
          {MARKET_SUB_TABS.map((tab) => {
            const selected = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.key)}
                className="relative z-10 h-[30px] rounded-full text-[13px] cursor-pointer transition-colors duration-200"
                style={{
                  color: selected ? "var(--text)" : "var(--muted)",
                  fontWeight: selected ? 600 : 500,
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {activeTab === "overview" ? (
        <>
          <MacroOverview />
          {/* Followed Boards Section Header + 全部关注 + 编辑 */}
          <div className="anim-rise flex flex-col gap-2" style={{ animationDelay: "40ms" }}>
            <div className="flex items-center justify-between gap-2 px-0.5 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-semibold" style={{ color: "var(--text-2)" }}>
                  关注板块
                </span>
                <span
                  className="text-[11.5px] font-medium tabular-nums"
                  style={{ color: "var(--muted)" }}
                >
                  首页 {featuredBoards.length}/{featuredLimit} · 共 {followedBoards.length} 项
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAllFollowedOpen(true)}
                  className="h-7 px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer border transition-transform active:scale-95"
                  style={{
                    backgroundColor: isOverflowSelected ? "var(--brand-soft)" : "var(--surface)",
                    borderColor: isOverflowSelected ? "var(--brand)" : "var(--border)",
                    color: isOverflowSelected ? "var(--brand)" : "var(--text-2)",
                  }}
                >
                  <span>全部关注</span>
                  <span
                    className="px-1.5 py-0.2 rounded-full text-[10.5px] tabular-nums"
                    style={{
                      backgroundColor: isOverflowSelected ? "var(--surface)" : "var(--subtle)",
                      color: isOverflowSelected ? "var(--brand)" : "var(--muted)",
                    }}
                  >
                    {followedBoards.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setEditorOpen(true)}
                  className="h-7 px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer border transition-transform active:scale-95"
                  style={{
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--border)",
                    color: "var(--brand)",
                  }}
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                  </svg>
                  <span>编辑</span>
                </button>
              </div>
            </div>

            {/* Featured indices grid */}
            <section
              aria-label="核心宽基指数"
              className={`grid gap-2.5 ${desktop ? "grid-cols-4" : "grid-cols-2"}`}
            >
              {featuredBoards.map((item) => {
                const selected = item.id === activeIndex.id;
                const up = item.change >= 0;
                const itemHasQuote = item.quoteMode !== "unavailable" && item.price > 0;
                const sparkHex = up ? bullHex : bearHex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setTemporaryBoardId(null);
                      setSelectedId(item.id);
                    }}
                    className="rounded-[14px] border p-3 text-left cursor-pointer transition-all duration-200 active:scale-[0.98]"
                    style={{
                      backgroundColor: selected ? "var(--brand-soft)" : "var(--surface)",
                      borderColor: selected ? "var(--brand)" : "var(--border)",
                      boxShadow: selected
                        ? "0 4px 14px rgba(23, 78, 166, 0.08)"
                        : "var(--shadow-card)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className="text-[13.5px] font-semibold truncate"
                        style={{ color: "var(--text)" }}
                      >
                        {item.name}
                      </span>
                      <span
                        className="text-[10.5px] px-1.5 py-0.5 rounded-full font-medium shrink-0"
                        style={{
                          backgroundColor: selected ? "var(--surface)" : "var(--subtle)",
                          color: "var(--muted)",
                        }}
                      >
                        {item.market}
                      </span>
                    </div>

                    <div className="mt-2 flex items-end justify-between gap-1.5">
                      <div className="min-w-0">
                        <div
                          className="text-[16.5px] font-bold leading-tight"
                          style={{ color: "var(--text)" }}
                        >
                          <RollingPrice
                            value={itemHasQuote ? formatPrice(item.price) : "—"}
                            identityKey={item.id}
                          />
                        </div>
                        <div
                          className="mt-0.5 text-[12px] font-semibold tabular-nums"
                          style={{ color: itemHasQuote ? (up ? "var(--bull-fg)" : "var(--bear-fg)") : "var(--muted)" }}
                        >
                          {itemHasQuote ? formatSigned(item.changePct, "%") : "—"}
                        </div>
                      </div>
                      <MiniSparkline points={item.series["1d"]} color={sparkHex} />
                    </div>
                  </button>
                );
              })}

              {/* Keep original Quick Add Slot when fewer than 4 featured boards */}
              {featuredBoards.length < featuredLimit && (
                <button
                  type="button"
                  onClick={() => setEditorOpen(true)}
                  className="rounded-[14px] border border-dashed p-3 flex flex-col items-center justify-center gap-1 min-h-[88px] cursor-pointer transition-colors hover:opacity-85 active:scale-[0.98]"
                  style={{
                    backgroundColor: "transparent",
                    borderColor: "var(--border-strong)",
                    color: "var(--muted)",
                  }}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                  <span className="text-[12px] font-medium">添加板块</span>
                </button>
              )}
            </section>

            {/* Quick shortcut strip for key unfeatured real indices (e.g. S&P 500) + full index/sector catalog */}
            {(quickShortcutBoards.length > 0 || allBoards.length > featuredBoards.length) && (
              <div
                aria-label="快捷查看市场指数"
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5"
              >
                <span
                  className="text-[11px] font-medium shrink-0 pr-0.5"
                  style={{ color: "var(--muted)" }}
                >
                  快捷查看
                </span>
                {quickShortcutBoards.map((board) => {
                  const isSelected = board.id === activeIndex.id;
                  const shortcutHasQuote = board.quoteMode !== "unavailable" && board.price > 0;
                  const shortcutUp = board.change >= 0;
                  return (
                    <button
                      key={board.id}
                      type="button"
                      data-quick-board-id={board.id}
                      aria-pressed={isSelected}
                      onClick={() => handleOpenBoardChart(board.id)}
                      className="h-7 px-2.5 rounded-full border inline-flex items-center gap-1.5 text-[11.5px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors active:scale-95"
                      style={{
                        backgroundColor: isSelected ? "var(--brand-soft)" : "var(--surface)",
                        borderColor: isSelected ? "var(--brand)" : "var(--border)",
                        color: isSelected ? "var(--brand)" : "var(--text-2)",
                      }}
                    >
                      <span>{board.shortName}</span>
                      <span
                        className="tabular-nums text-[11px]"
                        style={{
                          color: shortcutHasQuote
                            ? shortcutUp
                              ? "var(--bull-fg)"
                              : "var(--bear-fg)"
                            : "var(--muted)",
                        }}
                      >
                        {shortcutHasQuote ? formatSigned(board.changePct, "%") : "—"}
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setActiveTab("sectors")}
                  className="h-7 px-2.5 rounded-full border inline-flex items-center gap-1 text-[11.5px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors active:scale-95"
                  style={{
                    backgroundColor: "var(--subtle)",
                    borderColor: "var(--border)",
                    color: "var(--brand)",
                  }}
                >
                  <span>全部指数与板块</span>
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            )}

            {/* Anchor for scrolling directly to active chart when jumping from 板块 / 自选 */}
            <div ref={trendAnchorRef} className="masthead-scroll-anchor space-y-2">
              {/* Indicator when temporarily viewing an unfollowed board */}
              {isTemporarySelected && (
                <div
                  role="status"
                  className="rounded-[12px] border px-3 py-2 flex items-center justify-between gap-2 text-[12px] flex-wrap"
                  style={{
                    backgroundColor: "var(--brand-soft)",
                    borderColor: "var(--brand-ring)",
                    color: "var(--brand)",
                  }}
                >
                  <span className="min-w-0 truncate font-medium">
                    临时查看：
                    {isExtendedSession && extendedSymbol && activeSession
                      ? `${activeIndex.name} · ${activeSession.label} ${extendedSymbol} ETF`
                      : `${activeIndex.name}（${activeIndex.code}）`}
                    · 未加入关注列表
                  </span>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveTab("sectors")}
                      className="font-semibold underline underline-offset-2 cursor-pointer"
                    >
                      返回板块
                    </button>
                    <button
                      type="button"
                      onClick={() => setTemporaryBoardId(null)}
                      className="font-semibold underline underline-offset-2 cursor-pointer"
                    >
                      切回关注
                    </button>
                  </div>
                </div>
              )}

              {/* Indicator when active chart board is outside the top 4 featured grid */}
              {!isTemporarySelected && isOverflowSelected && (
                <div
                  className="rounded-[12px] border px-3 py-2 flex items-center justify-between gap-2 text-[12px]"
                  style={{
                    backgroundColor: "var(--brand-soft)",
                    borderColor: "var(--brand-ring)",
                    color: "var(--brand)",
                  }}
                >
                  <span className="truncate font-medium">
                    当前走势图：{isExtendedSession && extendedSymbol && activeSession
                      ? `${activeIndex.name} · ${activeSession.label} ${extendedSymbol} ETF`
                      : activeIndex.name}（关注列表第 {activeBoardRank + 1} 位）
                  </span>
                  <button
                    type="button"
                    onClick={() => setAllFollowedOpen(true)}
                    className="shrink-0 font-semibold underline underline-offset-2 cursor-pointer"
                  >
                    切换其他
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Main Interactive Trend Card (omit anim-rise transform while fullscreen so fixed covers viewport) */}
          <section
            aria-label="指数走势详情"
            className={`${isFullscreen ? "" : "anim-rise"} rounded-[16px] border p-4 md:p-5 space-y-4`}
            style={{
              animationDelay: isFullscreen ? undefined : "90ms",
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              boxShadow: "var(--shadow-card)",
            }}
          >
            {/* Persistent Fullscreen Host -> Inner Stage (never unmounts MarketPriceChart) */}
            <div
              ref={fullscreenHostRef}
              role={isFullscreen ? "dialog" : undefined}
              aria-modal={isFullscreen ? true : undefined}
              aria-label={isFullscreen ? `${chartName} 全屏走势图` : undefined}
              className={isFullscreen ? "fixed inset-0 z-[90] overflow-hidden" : ""}
              style={isFullscreen ? { backgroundColor: "var(--surface)" } : undefined}
            >
              <div
                className={
                  isFullscreen
                    ? "flex flex-col gap-2 overflow-x-hidden overflow-y-auto overscroll-contain"
                    : "space-y-3.5"
                }
                style={fullscreenInnerStyle}
              >
              {/* Selected Index Readout + Fullscreen Exit / Sync Meta */}
              <div
                className={
                  isFullscreen
                    ? "flex items-center justify-between gap-3 shrink-0 border-b pb-2"
                    : "flex items-start justify-between gap-3"
                }
                style={isFullscreen ? { borderColor: "var(--border)" } : undefined}
              >
                <div className={isFullscreen ? "flex items-baseline gap-2.5 flex-wrap min-w-0" : "min-w-0"}>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={isFullscreen ? "text-[15.5px] font-bold" : "text-[17px] font-bold"}
                      style={{ color: "var(--text)" }}
                    >
                      {activeIndex.name}
                    </span>
                    <span
                      className="text-[11.5px] font-medium tabular-nums"
                      style={{ color: "var(--muted)" }}
                    >
                      {activeIndex.code}
                    </span>
                    {isExtendedSession && (
                      <span
                        title="顶部为现货指数常规盘行情，下方走势图为跟踪 ETF 实际美元报价"
                        className="px-1.5 py-0.5 rounded-md text-[10.5px] font-semibold"
                        style={{
                          backgroundColor: "var(--subtle)",
                          color: "var(--text-2)",
                        }}
                      >
                        现货指数
                      </span>
                    )}
                  </div>
                  <div
                    className={
                      isFullscreen
                        ? "flex items-baseline gap-2 flex-wrap"
                        : "mt-1.5 flex items-baseline gap-2.5 flex-wrap"
                    }
                  >
                    <span
                      className={
                        isFullscreen
                          ? "text-[22px] leading-none font-extrabold tracking-[-0.02em]"
                          : "text-[30px] leading-none font-extrabold tracking-[-0.02em]"
                      }
                      style={{ color: hasQuote ? (isUp ? "var(--bull-fg)" : "var(--bear-fg)") : "var(--muted)" }}
                    >
                      <RollingPrice
                        value={hasQuote ? formatPrice(activeIndex.price) : "—"}
                        identityKey={activeIndex.id}
                      />
                    </span>
                    <span
                      className="px-2.5 py-0.5 rounded-full text-[12px] font-semibold tabular-nums"
                      style={{
                        backgroundColor: hasQuote ? (isUp ? "var(--bull-bg)" : "var(--bear-bg)") : "var(--subtle)",
                        color: hasQuote ? (isUp ? "var(--bull-fg)" : "var(--bear-fg)") : "var(--muted)",
                      }}
                    >
                      {hasQuote
                        ? `${formatSigned(activeIndex.change)} (${formatSigned(activeIndex.changePct, "%")})`
                        : "—"}
                    </span>
                  </div>
                </div>

                {isFullscreen ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className="text-right text-[11.5px] tabular-nums"
                      style={{ color: "var(--muted)" }}
                    >
                      <span className="hidden sm:inline">{marketSessions.timeZoneLabel} · </span>{quoteTime}
                    </span>
                    <button
                      ref={exitFullscreenBtnRef}
                      type="button"
                      onClick={() => void exitFullscreen()}
                      aria-label="退出全屏"
                      className="h-8 px-3 rounded-full border inline-flex items-center gap-1.5 text-[12px] font-semibold cursor-pointer transition-transform active:scale-95"
                      style={{
                        backgroundColor: "var(--subtle)",
                        borderColor: "var(--border-strong)",
                        color: "var(--text)",
                      }}
                    >
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M8 3v3a2 2 0 0 1-2 2H3" />
                        <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
                        <path d="M3 16h3a2 2 0 0 1 2 2v3" />
                        <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
                      </svg>
                      <span>退出全屏</span>
                    </button>
                  </div>
                ) : (
                  <div
                    className="text-right text-[11.5px] tabular-nums shrink-0"
                    style={{ color: "var(--muted)" }}
                  >
                    <div title={activeIndex.quoteSource}>{marketSessions.timeZoneLabel} · 更新</div>
                    <div className="mt-0.5 font-medium" style={{ color: "var(--text-2)" }}>
                      {quoteTime}
                    </div>
                  </div>
                )}
              </div>

              {/* Range Bar with Intraday Session Switcher Menu */}
              <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div
                  className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0"
                  role="group"
                  aria-label="走势周期"
                >
                  {MARKET_RANGES.map(({ key, label }) => {
                    const isSelectedRange = key === range;

                    if (key === "1d" && canSelectSession) {
                      return (
                        <div key={key} ref={sessionMenuContainerRef} className="relative flex-1 md:flex-none">
                          <button
                            type="button"
                            aria-pressed={isSelectedRange}
                            aria-haspopup="menu"
                            aria-expanded={isSelectedRange && sessionMenuOpen}
                            onClick={() => {
                              if (range !== "1d") {
                                setRange("1d");
                                setSessionMenuOpen(true);
                              } else {
                                setSessionMenuOpen((prev) => !prev);
                              }
                            }}
                            className={`w-full ${
                              isFullscreen ? "min-h-9 px-3" : "min-h-11 px-2.5 md:px-4"
                            } rounded-lg text-[12.5px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap`}
                            style={{
                              color: isSelectedRange ? "var(--brand)" : "var(--muted)",
                              backgroundColor: isSelectedRange ? "var(--brand-soft)" : "var(--subtle)",
                            }}
                          >
                            <span className="truncate max-w-[104px]">{intradayButtonLabel}</span>
                            <svg
                              width="12"
                              height="12"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.4"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                              className="shrink-0 transition-transform duration-200"
                              style={{
                                transform: isSelectedRange && sessionMenuOpen ? "rotate(180deg)" : "rotate(0deg)",
                              }}
                            >
                              <path d="m6 9 6 6 6-6" />
                            </svg>
                          </button>

                          {isSelectedRange && sessionMenuOpen && (
                            <div
                              role="menu"
                              aria-label={`${activeIndex.name}分时时段选择`}
                              className="absolute left-0 top-full mt-1.5 z-40 w-[288px] max-w-[calc(100vw-32px)] rounded-[14px] border p-1.5 shadow-xl"
                              style={{
                                backgroundColor: "var(--surface)",
                                borderColor: "var(--border-strong)",
                                boxShadow: "0 14px 36px rgba(15, 23, 42, 0.16)",
                              }}
                            >
                              <div
                                className="px-2.5 py-1.5 flex items-center justify-between text-[11px] border-b mb-1"
                                style={{ borderColor: "var(--border)", color: "var(--muted)" }}
                              >
                                <span className="font-semibold truncate" style={{ color: "var(--text-2)" }}>
                                  {activeIndex.name} · 分时时段
                                </span>
                                <span className="shrink-0">{activeTimeZoneLabel}</span>
                              </div>
                              <div
                                className={`space-y-0.5 overflow-y-auto overscroll-contain ${
                                  isFullscreen ? "max-h-[200px]" : "max-h-[290px]"
                                }`}
                              >
                                {indexSessionOptions.map((option) => {
                                  const checked = option.id === activeSession?.id;
                                  const hasOptionPoints = option.points.length > 0;
                                  return (
                                    <button
                                      key={option.id}
                                      type="button"
                                      role="menuitemradio"
                                      aria-checked={checked}
                                      onClick={() => {
                                        setSessionId(option.id);
                                        setSessionMenuOpen(false);
                                      }}
                                      className="w-full rounded-[10px] px-2.5 py-2 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
                                      style={{
                                        backgroundColor: checked ? "var(--brand-soft)" : "transparent",
                                        color: checked ? "var(--brand)" : "var(--text)",
                                      }}
                                    >
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-1.5">
                                          <span className="text-[12.5px] font-semibold leading-tight">
                                            {option.label}
                                          </span>
                                          {etfSessionOptions.length > 0 && (
                                            <span
                                              className="text-[10px] px-1.5 py-0.2 rounded font-medium"
                                              style={{
                                                backgroundColor: checked ? "var(--surface)" : "var(--subtle)",
                                                color: "var(--muted)",
                                              }}
                                            >
                                              指数
                                            </span>
                                          )}
                                        </div>
                                        <div
                                          className="mt-0.5 text-[11px] tabular-nums"
                                          style={{ color: checked ? "var(--brand)" : "var(--muted)" }}
                                        >
                                          {option.hours}
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-1.5 shrink-0">
                                        {!hasOptionPoints && (
                                          <span
                                            className="text-[10px] px-1.5 py-0.5 rounded-full font-medium"
                                            style={{
                                              backgroundColor: "var(--subtle)",
                                              color: "var(--muted)",
                                            }}
                                          >
                                            无数据
                                          </span>
                                        )}
                                        {checked && (
                                          <svg
                                            width="14"
                                            height="14"
                                            viewBox="0 0 24 24"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="2.5"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            aria-hidden="true"
                                          >
                                            <path d="M20 6 9 17l-5-5" />
                                          </svg>
                                        )}
                                      </div>
                                    </button>
                                  );
                                })}

                                {etfSessionOptions.length > 0 && extendedSymbol && (
                                  <>
                                    <div
                                      className="mt-1.5 pt-1.5 px-2.5 pb-1 border-t flex items-center justify-between gap-2 text-[10.5px]"
                                      style={{ borderColor: "var(--border)", color: "var(--muted)" }}
                                    >
                                      <span className="font-medium truncate">
                                        盘前/盘后 · 跟踪 ETF 美元报价
                                      </span>
                                      <span
                                        className="px-1.5 py-0.5 rounded border font-semibold shrink-0 tabular-nums"
                                        style={etfBadgeStyle}
                                      >
                                        {extendedSymbol} · USD
                                      </span>
                                    </div>
                                    {etfSessionOptions.map((option) => {
                                      const checked = option.id === activeSession?.id;
                                      const optionLast = option.points[option.points.length - 1];
                                      const optionStatus = option.status ?? "idle";
                                      const isLoadingOption =
                                        !optionLast && (optionStatus === "loading" || optionStatus === "idle");
                                      const isErrorOption = !optionLast && optionStatus === "error";
                                      const isEmptyOption = !optionLast && optionStatus === "ready";
                                      return (
                                        <button
                                          key={option.id}
                                          type="button"
                                          role="menuitemradio"
                                          aria-checked={checked}
                                          onClick={() => {
                                            setSessionId(option.id);
                                            setSessionMenuOpen(false);
                                          }}
                                          className="w-full rounded-[10px] px-2.5 py-2 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
                                          style={{
                                            backgroundColor: checked ? "var(--brand-soft)" : "transparent",
                                            color: checked ? "var(--brand)" : "var(--text)",
                                          }}
                                        >
                                          <div className="min-w-0">
                                            <div className="flex items-center gap-1.5">
                                              <span className="text-[12.5px] font-semibold leading-tight">
                                                {option.label}
                                              </span>
                                              <span
                                                className="text-[10px] px-1.5 py-0.2 rounded border font-semibold tabular-nums"
                                                style={etfBadgeStyle}
                                              >
                                                {option.etfSymbol} ETF
                                              </span>
                                            </div>
                                            <div
                                              className="mt-0.5 text-[11px] tabular-nums"
                                              style={{ color: checked ? "var(--brand)" : "var(--muted)" }}
                                            >
                                              {option.hours}
                                            </div>
                                          </div>

                                          <div className="flex items-center gap-1.5 shrink-0">
                                            {optionLast ? (
                                              <span
                                                className="text-[11.5px] font-semibold tabular-nums"
                                                style={{ color: checked ? "var(--brand)" : "var(--text-2)" }}
                                              >
                                                {formatUsd(optionLast.value)}
                                              </span>
                                            ) : isLoadingOption ? (
                                              <span
                                                className="text-[10px] px-1.5 py-0.5 rounded-full font-medium"
                                                style={{
                                                  backgroundColor: "var(--subtle)",
                                                  color: "var(--muted)",
                                                }}
                                              >
                                                加载中
                                              </span>
                                            ) : isErrorOption ? (
                                              <span
                                                className="text-[10px] px-1.5 py-0.5 rounded-full font-medium"
                                                style={{
                                                  backgroundColor: "var(--subtle)",
                                                  color: "var(--muted)",
                                                }}
                                              >
                                                暂不可用
                                              </span>
                                            ) : isEmptyOption ? (
                                              <span
                                                className="text-[10px] px-1.5 py-0.5 rounded-full font-medium"
                                                style={{
                                                  backgroundColor: "var(--subtle)",
                                                  color: "var(--muted)",
                                                }}
                                              >
                                                暂无
                                              </span>
                                            ) : null}
                                            {checked && (
                                              <svg
                                                width="14"
                                                height="14"
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                stroke="currentColor"
                                                strokeWidth="2.5"
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                aria-hidden="true"
                                              >
                                                <path d="M20 6 9 17l-5-5" />
                                              </svg>
                                            )}
                                          </div>
                                        </button>
                                      );
                                    })}
                                  </>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    }

                      return (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={isSelectedRange}
                          onClick={() => setRange(key)}
                          className={`${
                            isFullscreen ? "min-h-9 px-3" : "min-h-11 px-1 md:px-4"
                          } flex-auto whitespace-nowrap rounded-lg text-[12.5px] font-semibold cursor-pointer transition-colors md:flex-none`}
                          style={{
                            color: isSelectedRange ? "var(--brand)" : "var(--muted)",
                            backgroundColor: isSelectedRange ? "var(--brand-soft)" : "var(--subtle)",
                          }}
                        >
                          {label}
                        </button>
                      );
                    })}
                </div>

                {!isFullscreen && (
                  <button
                    ref={enterFullscreenBtnRef}
                    type="button"
                    onClick={() => void enterFullscreen()}
                    aria-label="全屏查看走势图"
                    className="min-h-11 px-3 rounded-lg border inline-flex items-center gap-1.5 text-[12px] font-semibold shrink-0 cursor-pointer transition-colors hover:opacity-85 active:scale-95"
                    style={{
                      backgroundColor: "var(--bg)",
                      borderColor: "var(--border)",
                      color: "var(--text-2)",
                    }}
                  >
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M8 3H5a2 2 0 0 0-2 2v3" />
                      <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
                      <path d="M3 16v3a2 2 0 0 0 2 2h3" />
                      <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
                    </svg>
                    <span className="max-[359px]:sr-only">全屏</span>
                  </button>
                )}
              </div>

              {/* Trading hours remain available in the session menu. */}
              <div className="flex flex-wrap items-center gap-2 text-[11.5px] empty:hidden">
                {range === "1d" && activeSession && activeSession.points.length === 0 && (
                  isExtendedSession ? (
                    <span
                      className="px-1.5 py-0.5 rounded text-[10.5px] font-semibold"
                      style={
                        !activeExtendedEntry || activeExtendedEntry.status === "loading" || activeExtendedEntry.status === "idle"
                          ? { backgroundColor: "var(--subtle)", color: "var(--muted)" }
                          : { backgroundColor: "var(--bear-bg)", color: "var(--bear-fg)" }
                      }
                    >
                      {!activeExtendedEntry || activeExtendedEntry.status === "loading" || activeExtendedEntry.status === "idle"
                        ? `正在获取 ${extendedSymbol} 数据…`
                        : activeExtendedEntry?.status === "error"
                          ? "暂未获取到扩展时段数据"
                          : `暂无${activeSession.label}数据`}
                    </span>
                  ) : (
                    <span
                      className="px-1.5 py-0.5 rounded text-[10.5px] font-semibold"
                      style={{ backgroundColor: "var(--bear-bg)", color: "var(--bear-fg)" }}
                    >
                      数据源暂无该时段数据
                    </span>
                  )
                )}

                {isExtendedSession && activeSession && activeSession.points.length > 0 && activeExtendedEntry?.pollFailed && (
                  <span
                    className="px-1.5 py-0.5 rounded text-[10.5px] font-medium"
                    style={{ backgroundColor: "var(--subtle)", color: "var(--muted)" }}
                  >
                    同步延迟
                  </span>
                )}
              </div>

              {/* Dedicated Tracking-ETF Chart Identity & USD Readout Strip (Pre/Post Market Only) */}
              {isExtendedSession && extendedSymbol && activeSession && (
                <div
                  aria-label={`${extendedSymbol} 跟踪 ETF ${activeSession.label}美元报价说明`}
                  className={`rounded-[11px] border ${
                    isFullscreen ? "px-2.5 py-1.5" : "px-3 py-2"
                  } flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 shrink-0`}
                  style={{
                    backgroundColor:
                      resolvedTheme === "dark"
                        ? "rgba(245, 158, 11, 0.08)"
                        : "rgba(254, 243, 199, 0.45)",
                    borderColor:
                      resolvedTheme === "dark"
                        ? "rgba(251, 191, 36, 0.24)"
                        : "rgba(217, 119, 6, 0.24)",
                  }}
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                    <span
                      className="px-2 py-0.5 rounded-md border text-[11px] font-bold tracking-[0.01em] shrink-0 tabular-nums"
                      style={etfBadgeStyle}
                    >
                      {extendedSymbol} 跟踪 ETF · USD
                    </span>
                    <span
                      className="text-[12px] font-semibold truncate"
                      style={{ color: "var(--text)" }}
                    >
                      {extendedSymbol} {activeSession.label}美元报价
                    </span>
                    <span className="text-[11px]" style={{ color: "var(--muted)" }}>
                      行情来源 {extendedSource}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] tabular-nums shrink-0">
                    {last ? (
                      <>
                        <span style={{ color: "var(--muted)" }}>
                          最新{" "}
                          <b className="font-bold text-[12.5px]" style={{ color: "var(--text)" }}>
                            {formatUsd(last.value)}
                          </b>
                        </span>
                        {etfSessionDelta !== null && etfSessionDeltaPct !== null && points.length >= 2 ? (
                          <span
                            className="px-2 py-0.5 rounded-full text-[11px] font-semibold"
                            style={{
                              backgroundColor:
                                etfSessionDelta >= 0 ? "var(--bull-bg)" : "var(--bear-bg)",
                              color:
                                etfSessionDelta >= 0 ? "var(--bull-fg)" : "var(--bear-fg)",
                            }}
                          >
                            较时段首点 {formatSigned(etfSessionDelta)} ({formatSigned(etfSessionDeltaPct, "%")})
                          </span>
                        ) : first ? (
                          <span style={{ color: "var(--muted)" }}>
                            基准：时段首点 {formatUsd(first.value)}
                          </span>
                        ) : null}
                        {!isFullscreen && first && points.length >= 2 && (
                          <span className="hidden sm:inline text-[11px]" style={{ color: "var(--muted)" }}>
                            基准 {formatUsd(first.value)}
                          </span>
                        )}
                      </>
                    ) : null}
                  </div>
                </div>
              )}

              <MarketPriceChart
                key={`${activeIndex.id}-${range}-${chartInstrumentKey}`}
                name={chartName}
                range={range}
                points={points}
                prevClose={sessionPrevClose}
                upColor={bullHex}
                downColor={bearHex}
                theme={resolvedTheme}
                timeZoneLabel={chartTimeZoneLabel}
                sessionKey={range === "1d" ? activeSession?.id ?? "all" : range}
                closeSummary={closeSummary}
                quoteSource={activeIndex.quoteSource}
                emptyMessage={intradayEmptyMessage}
                emptyActionLabel={
                  range === "1d" && activeSession && activeSession.id !== "all"
                    ? isExtendedSession
                      ? "切回指数全日分时"
                      : "切回全日分时"
                    : undefined
                }
                onEmptyAction={
                  range === "1d" && activeSession && activeSession.id !== "all"
                    ? () => setSessionId("all")
                    : undefined
                }
                isFullscreen={isFullscreen}
                simulatedLandscape={simulatedLandscape}
              />
              </div>
            </div>

            {/* Session Key Metrics */}
            {isExtendedSession && extendedSymbol && (
              <p className="m-0 pt-1 text-[11px]" style={{ color: "var(--muted)" }}>
                以下为 {activeIndex.name}（{activeIndex.code}）现货指数常规盘指标
              </p>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              {[
                { label: "今开", value: activeIndex.open > 0 ? formatPrice(activeIndex.open) : "—" },
                { label: "昨收", value: activeIndex.prevClose > 0 ? formatPrice(activeIndex.prevClose) : "—" },
                { label: "最高", value: activeIndex.high > 0 ? formatPrice(activeIndex.high) : "—" },
                { label: "最低", value: activeIndex.low > 0 ? formatPrice(activeIndex.low) : "—" },
                { label: "成交额", value: activeIndex.turnover },
                { label: "振幅", value: activeIndex.amplitude },
                { label: "换手率", value: activeIndex.turnoverRate },
                { label: "市盈率 (TTM)", value: activeIndex.peTtm },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-[12px] px-3 py-2.5 border"
                  style={{
                    backgroundColor: "var(--bg)",
                    borderColor: "var(--border)",
                  }}
                >
                  <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                    {stat.label}
                  </div>
                  <div
                    className="mt-0.5 text-[13.5px] font-semibold tabular-nums truncate"
                    style={{ color: "var(--text)" }}
                  >
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {breadthTotal > 0 && (
          <section
            aria-label="盘面宽度与热点"
            className="anim-rise rounded-[16px] border p-4 md:p-5 space-y-3"
            style={{
              animationDelay: "140ms",
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[14px] font-semibold" style={{ color: "var(--text)" }}>
                {activeIndex.breadth.title}
              </span>
              <span className="text-[12.5px] tabular-nums" style={{ color: "var(--muted)" }}>
                总成交 {activeIndex.breadth.totalTurnover}
              </span>
            </div>

            {/* Proportional Breadth Bar */}
            <div className="h-2.5 w-full rounded-full overflow-hidden flex gap-0.5">
              <div
                style={{
                  width: `${upWidth}%`,
                  backgroundColor: bullHex,
                  transition: "width 420ms var(--ease-apple)",
                }}
              />
              <div
                style={{
                  width: `${flatWidth}%`,
                  backgroundColor: "var(--border-strong)",
                  transition: "width 420ms var(--ease-apple)",
                }}
              />
              <div
                style={{
                  width: `${downWidth}%`,
                  backgroundColor: bearHex,
                  transition: "width 420ms var(--ease-apple)",
                }}
              />
            </div>

            <div className="flex items-center justify-between text-[12.5px] font-semibold tabular-nums">
              <span style={{ color: "var(--bull-fg)" }}>上涨 {activeIndex.breadth.up}</span>
              <span style={{ color: "var(--muted)" }}>平盘 {activeIndex.breadth.flat}</span>
              <span style={{ color: "var(--bear-fg)" }}>下跌 {activeIndex.breadth.down}</span>
            </div>

          </section>
          )}
        </>
      ) : activeTab === "watchlist" ? (
        <WatchlistTabView
          onJumpToBoard={(boardId) => handleOpenBoardChart(boardId, { scrollToChart: true })}
          watchlistCatalog={liveMarket.watchlist}
          boards={allBoards}
        />
      ) : activeTab === "jk" ? (
        <JapanKoreaTabView
          koreaIndices={liveMarket.koreaIndices}
          japanIndices={liveMarket.japanIndices}
        />
      ) : (
        <SectorBoardTabView
          sectors={liveMarket.globalSectors}
          boards={allBoards}
          followedBoardIds={boardIds}
          activeBoardId={activeIndex.id}
          onSelectBoard={(boardId) => handleOpenBoardChart(boardId, { scrollToChart: true })}
          onOpenBoardEditor={() => setEditorOpen(true)}
        />
      )}

      <MarketFollowedBoardsSheet
        open={allFollowedOpen}
        boards={followedBoards}
        selectedId={activeIndex.id}
        featuredLimit={featuredLimit}
        bullHex={bullHex}
        bearHex={bearHex}
        onSelect={(id) => {
          setTemporaryBoardId(null);
          setSelectedId(id);
        }}
        onOpenEditor={() => setEditorOpen(true)}
        onBrowseAll={() => setActiveTab("sectors")}
        onClose={() => setAllFollowedOpen(false)}
      />

      <MarketBoardEditorSheet
        open={editorOpen}
        selectedIds={boardIds}
        featuredLimit={featuredLimit}
        boards={allBoards}
        onChangeIds={handleChangeBoardIds}
        onClose={() => setEditorOpen(false)}
      />

      <p
        className="anim-rise m-0 text-[11.5px] leading-[18px] text-center"
        style={{ animationDelay: "180ms", color: "var(--muted)" }}
      >
        {refreshFailed && "部分或全部行情暂未同步，请查看各标的时间。"}
        页面每秒请求行情，报价与分时以来源返回的时间为准。
      </p>
    </main>
  );
}
