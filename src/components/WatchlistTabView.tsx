"use client";

import React, { useEffect, useMemo, useState } from "react";
import { EtfHoldingsView } from "@/components/EtfHoldingsView";
import { EtfRelatedNewsView } from "@/components/EtfRelatedNewsView";
import { venueLabel, watchVenue } from "@/lib/market-sessions";
import { useMarketPolling } from "@/components/useMarketPolling";
import type { InstrumentTrend } from "@/lib/market-holdings";
import { useAppState } from "@/components/AppProviders";
import {
  ALL_MARKET_BOARDS,
  ALL_WATCHLIST_CATALOG,
  DEFAULT_WATCHLIST_IDS,
  type MarketIndexData,
  type WatchlistGroup,
  type WatchlistItem,
} from "@/lib/market-data";

interface WatchlistTabViewProps {
  onJumpToBoard: (boardId?: string) => void;
  watchlistCatalog?: WatchlistItem[];
  boards?: MarketIndexData[];
}

type SortField = "default" | "price" | "changePct" | "changeVal";
type SortDir = "desc" | "asc";

const WATCHLIST_GROUPS: WatchlistGroup[] = [
  "全部",
  "ETF/基金",
  "A股",
  "美股",
  "港股/亚太",
  "红利低波",
];

function formatNum(val: number, decimals: number): string {
  if (val <= 0) return "—";
  if (val >= 1000) {
    return val.toLocaleString("en-US", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }
  return val.toFixed(decimals);
}

function formatSignedNum(val: number, decimals: number, suffix = ""): string {
  const sign = val > 0 ? "+" : "";
  return `${sign}${val.toFixed(decimals)}${suffix}`;
}

function RowSparkline({ values, color }: { values: number[]; color: string }) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, 0.0001);
  const w = 110;
  const h = 30;
  const d = values
    .map((v, i) => {
      const x = values.length <= 1 ? 0 : (i / (values.length - 1)) * w;
      const y = h - 3 - ((v - min) / span) * (h - 6);
      return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="shrink-0">
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function WatchlistInstrumentTrend({ item, color }: { item: WatchlistItem; color: string }) {
  const [trend, setTrend] = useState<InstrumentTrend>();
  useMarketPolling<InstrumentTrend>(
    item.id.startsWith("idx-") ? null : `/api/market/instrument?id=${encodeURIComponent(item.id)}`,
    setTrend,
  );
  if (!trend || trend.points.length < 2) return null;
  const first = trend.points[0];
  const last = trend.points[trend.points.length - 1];
  return (
    <div className="flex min-w-0 flex-col items-end" aria-label={`${item.name}分时走势`}>
      <RowSparkline values={trend.points.map(({ value }) => value)} color={color} />
      <span className="text-[10px] tabular-nums text-[var(--muted)]">
        {last.time?.slice(0, 10)} {first.label}–{last.label} · {trend.timeZoneLabel}
      </span>
    </div>
  );
}

function SortTriangles({ active, dir }: { active: boolean; dir: SortDir }) {
  return (
    <span className="inline-flex flex-col gap-[1.5px] ml-1 shrink-0" aria-hidden="true">
      <svg width="7" height="4.5" viewBox="0 0 8 5">
        <path
          d="M4 0L8 5H0L4 0Z"
          fill={active && dir === "asc" ? "var(--brand)" : "var(--border-strong)"}
        />
      </svg>
      <svg width="7" height="4.5" viewBox="0 0 8 5">
        <path
          d="M4 5L0 0H8L4 5Z"
          fill={active && dir === "desc" ? "var(--brand)" : "var(--border-strong)"}
        />
      </svg>
    </span>
  );
}

function WatchlistAddSheet({
  open,
  watchlistIds,
  catalog,
  onToggleItem,
  onClose,
}: {
  open: boolean;
  watchlistIds: string[];
  catalog: WatchlistItem[];
  onToggleItem: (id: string) => void;
  onClose: () => void;
}) {
  const [rendered, setRendered] = useState(false);
  const [visible, setVisible] = useState(false);
  const [query, setQuery] = useState("");
  const [filterGroup, setFilterGroup] = useState<WatchlistGroup>("全部");

  useEffect(() => {
    if (open) {
      setRendered(true);
      setQuery("");
      const frame = requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
      return () => cancelAnimationFrame(frame);
    }
    setVisible(false);
    const timer = window.setTimeout(() => setRendered(false), 400);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!rendered) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [rendered, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.filter((item) => {
      if (filterGroup !== "全部" && item.group !== filterGroup) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.sector.toLowerCase().includes(q)
      );
    });
  }, [query, filterGroup, catalog]);

  if (!rendered) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="添加自选"
      className="fixed inset-0 z-50 flex items-end justify-center"
    >
      <div
        onClick={onClose}
        aria-hidden="true"
        className="absolute inset-0 bg-black/35 backdrop-blur-[5px]"
        style={{
          opacity: visible ? 1 : 0,
          transition: "opacity 420ms var(--ease-apple-sheet)",
        }}
      />

      <div
        className="relative z-10 w-full md:max-w-[560px] h-[84dvh] rounded-t-[24px] overflow-hidden flex flex-col border-t md:border-x shadow-2xl"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          transform: visible ? "translate3d(0, 0, 0)" : "translate3d(0, 100%, 0)",
          transition: visible
            ? "transform 520ms var(--ease-apple-sheet)"
            : "transform 380ms var(--ease-apple-sheet)",
          willChange: "transform",
        }}
      >
        <div className="shrink-0 flex justify-center pt-2.5 pb-1">
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭添加自选"
            className="px-6 py-1.5 rounded-full cursor-pointer"
          >
            <span
              className="block w-10 h-1 rounded-full"
              style={{ backgroundColor: "var(--border-strong)" }}
            />
          </button>
        </div>

        <div className="shrink-0 px-5 pb-3 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="m-0 text-[18px] font-bold" style={{ color: "var(--text)" }}>
                添加自选
              </h2>
              <p className="m-0 mt-0.5 text-[12px]" style={{ color: "var(--muted)" }}>
                搜索股票、ETF 或全球指数加入自选列表
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3.5 rounded-full text-[12.5px] font-semibold cursor-pointer transition-transform active:scale-95"
              style={{ backgroundColor: "var(--chip-active-bg)", color: "var(--chip-active-fg)" }}
            >
              完成
            </button>
          </div>

          <div
            className="flex items-center h-10 px-3 rounded-full"
            style={{ backgroundColor: "var(--subtle)" }}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="shrink-0 mr-2"
              style={{ color: "var(--muted)" }}
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索名称、代码或板块（如 TSM / 红利）"
              className="w-full h-full bg-transparent border-0 outline-none text-[13.5px]"
              style={{ color: "var(--text)" }}
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {WATCHLIST_GROUPS.map((g) => {
              const active = g === filterGroup;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => setFilterGroup(g)}
                  className="h-7 px-3 rounded-full text-[12px] font-semibold whitespace-nowrap cursor-pointer"
                  style={{
                    backgroundColor: active ? "var(--chip-active-bg)" : "var(--subtle)",
                    color: active ? "var(--chip-active-fg)" : "var(--text-2)",
                  }}
                >
                  {g}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(28px+var(--safe-b))]">
          <div
            className="rounded-[14px] border overflow-hidden divide-y"
            style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
          >
            {filtered.length > 0 ? (
              filtered.map((item) => {
                const added = watchlistIds.includes(item.id);
                const up = item.changePct >= 0;
                return (
                  <div
                    key={item.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                    style={{ borderColor: "var(--border)" }}
                  >
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-semibold truncate" style={{ color: "var(--text)" }}>
                        {item.name}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px] tabular-nums">
                        {item.marketTag && (
                          <span
                            className="px-1 py-[1px] rounded text-[9.5px] font-semibold leading-none"
                            style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                          >
                            {item.marketTag}
                          </span>
                        )}
                        <span style={{ color: "var(--muted)" }}>{item.code}</span>
                        <span style={{ color: "var(--muted)" }}>· {item.sector}</span>
                        <span
                          className="font-semibold"
                          style={{ color: up ? "var(--bull-fg)" : "var(--bear-fg)" }}
                        >
                          {item.price > 0 ? formatSignedNum(item.changePct, 2, "%") : "—"}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleItem(item.id)}
                      className="h-8 px-3 rounded-full text-[12px] font-semibold shrink-0 cursor-pointer transition-transform active:scale-95"
                      style={
                        added
                          ? {
                              backgroundColor: "var(--surface)",
                              color: "var(--muted)",
                              border: "1px solid var(--border)",
                            }
                          : {
                              backgroundColor: "var(--brand-soft)",
                              color: "var(--brand)",
                            }
                      }
                    >
                      {added ? "已自选" : "+ 自选"}
                    </button>
                  </div>
                );
              })
            ) : (
              <div className="py-10 text-center text-[13px]" style={{ color: "var(--muted)" }}>
                未找到匹配的标的
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function WatchlistTabView({
  onJumpToBoard,
  watchlistCatalog = ALL_WATCHLIST_CATALOG,
  boards = ALL_MARKET_BOARDS,
}: WatchlistTabViewProps) {
  const { marketColor, resolvedTheme, marketWatchlistIds, setMarketWatchlistIds } = useAppState();
  const [activeGroup, setActiveGroup] = useState<WatchlistGroup>("全部");
  const [sortField, setSortField] = useState<SortField>("default");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [editMode, setEditMode] = useState(false);
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const watchlistIds = useMemo(() => {
    const valid = marketWatchlistIds.filter((id) =>
      watchlistCatalog.some((item) => item.id === id)
    );
    return valid.length > 0 ? valid : DEFAULT_WATCHLIST_IDS;
  }, [marketWatchlistIds, watchlistCatalog]);

  const updateWatchlist = (nextIds: string[]) => {
    setMarketWatchlistIds(nextIds);
  };

  const handleToggleItem = (id: string) => {
    if (watchlistIds.includes(id)) {
      updateWatchlist(watchlistIds.filter((item) => item !== id));
      if (expandedId === id) setExpandedId(null);
    } else {
      updateWatchlist([id, ...watchlistIds]);
    }
  };

  const handlePinTop = (id: string) => {
    updateWatchlist([id, ...watchlistIds.filter((item) => item !== id)]);
  };

  const handleSortClick = (field: Exclude<SortField, "default">) => {
    if (sortField !== field) {
      setSortField(field);
      setSortDir("desc");
      return;
    }
    if (sortDir === "desc") {
      setSortDir("asc");
      return;
    }
    setSortField("default");
  };

  const items = useMemo(() => {
    const base = watchlistIds
      .map((id) => watchlistCatalog.find((item) => item.id === id))
      .filter((item): item is WatchlistItem => Boolean(item))
      .filter((item) => (activeGroup === "全部" ? true : item.group === activeGroup));

    if (sortField === "default") return base;
    return [...base].sort((a, b) => {
      if (a.price <= 0 || b.price <= 0) return Number(b.price > 0) - Number(a.price > 0);
      const av = a[sortField];
      const bv = b[sortField];
      return sortDir === "desc" ? bv - av : av - bv;
    });
  }, [watchlistIds, watchlistCatalog, activeGroup, sortField, sortDir]);

  const redHex = resolvedTheme === "dark" ? "#f87171" : "#dc2626";
  const greenHex = resolvedTheme === "dark" ? "#4ade80" : "#16a34a";
  const bullHex = marketColor === "global" ? greenHex : redHex;
  const bearHex = marketColor === "global" ? redHex : greenHex;

  const macroStrip = boards.slice(0, 3);
  const upCount = items.filter((item) => item.changePct > 0).length;
  const downCount = items.filter((item) => item.changePct < 0).length;

  return (
    <div className="flex flex-col gap-3.5">
      {/* Compact Top Macro Ticker Bar (inspired by 同花顺自选 top index strip) */}
      <div
        className="anim-rise rounded-[14px] border px-3 py-2.5 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          boxShadow: "var(--shadow-card)",
        }}
      >
        <div className="flex items-center gap-3.5 shrink-0">
          {macroStrip.map((idx) => {
            const up = idx.change >= 0;
            return (
              <button
                key={idx.id}
                type="button"
                onClick={() => onJumpToBoard(idx.id)}
                className="flex items-baseline gap-1.5 text-left cursor-pointer transition-opacity active:opacity-70"
              >
                <span className="text-[12px] font-medium" style={{ color: "var(--muted)" }}>
                  {idx.shortName}
                </span>
                <span
                  className="text-[13.5px] font-bold tabular-nums"
                  style={{ color: up ? "var(--bull-fg)" : "var(--bear-fg)" }}
                >
                  {formatNum(idx.price, 2)}
                </span>
                <span
                  className="text-[11.5px] font-semibold tabular-nums"
                  style={{ color: up ? "var(--bull-fg)" : "var(--bear-fg)" }}
                >
                  {idx.price > 0 ? formatSignedNum(idx.changePct, 2, "%") : "—"}
                </span>
              </button>
            );
          })}
        </div>

        <span
          className="text-[11px] font-medium tabular-nums shrink-0 pl-2 border-l"
          style={{ color: "var(--muted)", borderColor: "var(--border)" }}
        >
          自选 {upCount}涨 / {downCount}跌
        </span>
      </div>

      {/* Group Tabs + Add / Edit Controls */}
      <div className="anim-rise flex items-center justify-between gap-2" style={{ animationDelay: "40ms" }}>
        <div
          className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5 pr-5"
          style={{
            WebkitMaskImage: "linear-gradient(to right, #000 84%, transparent 100%)",
            maskImage: "linear-gradient(to right, #000 84%, transparent 100%)",
          }}
        >
          {WATCHLIST_GROUPS.map((group) => {
            const active = group === activeGroup;
            return (
              <button
                key={group}
                type="button"
                onClick={() => setActiveGroup(group)}
                className="relative h-8 px-2.5 sm:px-3 rounded-full text-[12.5px] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? "var(--brand-soft)" : "transparent",
                  color: active ? "var(--brand)" : "var(--muted)",
                  fontWeight: active ? 600 : 500,
                }}
              >
                {group}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setAddSheetOpen(true)}
          className="h-8 px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-transform active:scale-95"
          style={{
            backgroundColor: "var(--chip-active-bg)",
            color: "var(--chip-active-fg)",
          }}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
          <span>添加</span>
        </button>
      </div>

      {/* Watchlist Financial List Card */}
      <section
        aria-label="自选列表"
        className="anim-rise rounded-[16px] border overflow-hidden"
        style={{
          animationDelay: "80ms",
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          boxShadow: "var(--shadow-card)",
        }}
      >
        {/* Table Column Header (Sortable) */}
        <div
          className="grid grid-cols-[minmax(0,1.25fr)_minmax(76px,0.94fr)_minmax(62px,0.76fr)_minmax(62px,0.76fr)] items-center px-3 sm:px-3.5 gap-2 h-10 border-b text-[12px] font-medium"
          style={{
            backgroundColor: "var(--bg)",
            borderColor: "var(--border)",
            color: "var(--muted)",
          }}
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditMode((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11.5px] font-semibold cursor-pointer transition-colors"
              style={{
                backgroundColor: editMode ? "var(--brand-soft)" : "var(--surface)",
                color: editMode ? "var(--brand)" : "var(--text-2)",
                border: "1px solid var(--border)",
              }}
            >
              <svg width="11.5" height="11.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
              <span>{editMode ? "完成" : "编辑"}</span>
            </button>
            <span className="truncate">名称</span>
          </div>

          <button
            type="button"
            onClick={() => handleSortClick("price")}
            className="flex items-center justify-end cursor-pointer hover:opacity-80"
            style={{ color: sortField === "price" ? "var(--text)" : "var(--muted)" }}
          >
            <span>最新</span>
            <SortTriangles active={sortField === "price"} dir={sortDir} />
          </button>

          <button
            type="button"
            onClick={() => handleSortClick("changePct")}
            className="flex items-center justify-end cursor-pointer hover:opacity-80"
            style={{ color: sortField === "changePct" ? "var(--text)" : "var(--muted)" }}
          >
            <span>涨幅</span>
            <SortTriangles active={sortField === "changePct"} dir={sortDir} />
          </button>

          <button
            type="button"
            onClick={() => handleSortClick("changeVal")}
            className="flex items-center justify-end cursor-pointer hover:opacity-80"
            style={{ color: sortField === "changeVal" ? "var(--text)" : "var(--muted)" }}
          >
            <span>{editMode ? "操作" : "涨跌"}</span>
            {!editMode && <SortTriangles active={sortField === "changeVal"} dir={sortDir} />}
          </button>
        </div>

        {/* Watchlist Rows */}
        {items.length > 0 ? (
          <div className="divide-y" style={{ borderColor: "var(--border)" }}>
            {items.map((item) => {
              const up = item.changePct >= 0;
              const colorVar = item.price > 0 ? (up ? "var(--bull-fg)" : "var(--bear-fg)") : "var(--muted)";
              const preUp = item.preMarket ? item.preMarket.changePct >= 0 : true;
              const expanded = expandedId === item.id && !editMode;
              const sparkHex = up ? bullHex : bearHex;
              const linkedBoard = item.id.startsWith("idx-")
                ? boards.find((board) => board.id === item.id.slice(4))
                : undefined;

              return (
                <div key={item.id} style={{ borderColor: "var(--border)" }}>
                  <div
                    role="button"
                    tabIndex={0}
                    aria-expanded={expanded}
                    onClick={() => {
                      if (!editMode) {
                        setExpandedId((prev) => (prev === item.id ? null : item.id));
                      }
                    }}
                    onKeyDown={(e) => {
                      if (!editMode && (e.key === "Enter" || e.key === " ")) {
                        e.preventDefault();
                        setExpandedId((prev) => (prev === item.id ? null : item.id));
                      }
                    }}
                    className="relative grid grid-cols-[minmax(0,1.25fr)_minmax(76px,0.94fr)_minmax(62px,0.76fr)_minmax(62px,0.76fr)] items-center px-3 sm:px-3.5 py-3 gap-2 cursor-pointer transition-colors hover:bg-[var(--bg)]"
                  >
                    {/* Subtle left accent bar matching 同花顺 featured/holding marker */}
                    {item.accentBar && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-2.5 bottom-2.5 w-[2.5px] rounded-r-full"
                        style={{ backgroundColor: colorVar, opacity: 0.85 }}
                      />
                    )}

                    {/* Col 1: Name + Code + Badges */}
                    <div className="flex items-center gap-2 min-w-0 pr-1">
                      {editMode && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleItem(item.id);
                          }}
                          aria-label={`移除 ${item.name}`}
                          className="w-5 h-5 rounded-full grid place-items-center shrink-0 cursor-pointer text-white"
                          style={{ backgroundColor: "#DC2626" }}
                        >
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
                            <path d="M5 12h14" />
                          </svg>
                        </button>
                      )}
                      <div className="min-w-0">
                        <div
                          className="text-[14px] leading-[19px] font-semibold truncate"
                          style={{ color: "var(--text)" }}
                        >
                          {item.name}
                        </div>
                        <div className="mt-1 flex items-center gap-1 flex-wrap">
                          {item.marketTag && (
                            <span
                              className="px-1 py-[1.5px] rounded-[4px] text-[9.5px] font-bold leading-none"
                              style={{
                                backgroundColor:
                                  item.marketTag === "US"
                                    ? "rgba(236, 72, 153, 0.14)"
                                    : item.marketTag === "HK"
                                      ? "rgba(245, 158, 11, 0.16)"
                                      : "var(--subtle)",
                                color:
                                  item.marketTag === "US"
                                    ? "#DB2777"
                                    : item.marketTag === "HK"
                                      ? "#D97706"
                                      : "var(--text-2)",
                              }}
                            >
                              {item.marketTag}
                            </span>
                          )}
                          <span
                            className="text-[11px] leading-none tabular-nums"
                            style={{ color: "var(--muted)" }}
                          >
                            {item.code}
                          </span>
                          <span
                            className="hidden sm:inline text-[10.5px] leading-none px-1.5 py-[2px] rounded-full"
                            style={{ backgroundColor: "var(--subtle)", color: "var(--muted)" }}
                          >
                            {item.sector}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Col 2: Latest Price (+ optional pre-market) */}
                    <div className="text-right tabular-nums min-w-0">
                      <div
                        className="text-[13.5px] sm:text-[14.5px] font-bold leading-tight whitespace-nowrap"
                        style={{ color: colorVar }}
                      >
                        {item.price > 0 ? formatNum(item.price, item.decimals) : "—"}
                      </div>
                      {!item.preMarket && (
                        <div className="text-[10px] text-[var(--muted)] mt-1">{item.updatedAt ? item.updatedAt.slice(5,16) : "暂无报价"}</div>
                      )}
                      {item.preMarket && (
                        <div
                          className="mt-1 text-[10px] sm:text-[10.5px] leading-none flex items-center justify-end gap-1 whitespace-nowrap"
                          style={{ color: "var(--muted)" }}
                        >
                          <span>{formatNum(item.preMarket.price, item.decimals)}</span>
                          <span
                            className="px-1 py-[1.5px] rounded text-[9px] whitespace-nowrap shrink-0"
                            style={{ backgroundColor: "var(--subtle)" }}
                          >
                            {item.preMarket.label}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Col 3: Change % */}
                    <div className="text-right tabular-nums min-w-0">
                      <div
                        className="text-[13.5px] sm:text-[14px] font-bold leading-tight whitespace-nowrap"
                        style={{ color: colorVar }}
                      >
                        {item.price > 0 ? formatSignedNum(item.changePct, 2, "%") : "—"}
                      </div>
                      {item.preMarket && (
                        <div
                          className="mt-1 text-[10px] sm:text-[10.5px] leading-none whitespace-nowrap"
                          style={{
                            color: preUp ? "var(--bull-fg)" : "var(--bear-fg)",
                            opacity: 0.78,
                          }}
                        >
                          {formatSignedNum(item.preMarket.changePct, 2, "%")}
                        </div>
                      )}
                    </div>

                    {/* Col 4: Change Value or Pin Action in Edit Mode */}
                    <div className="text-right tabular-nums min-w-0">
                      {editMode ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handlePinTop(item.id);
                          }}
                          className="px-2 py-1 rounded-full text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                          style={{
                            backgroundColor: "var(--brand-soft)",
                            color: "var(--brand)",
                          }}
                        >
                          置顶
                        </button>
                      ) : (
                        <>
                          <div
                            className="text-[13px] sm:text-[13.5px] font-semibold leading-tight whitespace-nowrap"
                            style={{ color: colorVar }}
                          >
                            {item.price > 0 ? formatSignedNum(item.changeVal, item.decimals) : "—"}
                          </div>
                          {item.preMarket ? (
                            <div
                              className="mt-1 text-[10.5px] leading-none"
                              style={{
                                color: preUp ? "var(--bull-fg)" : "var(--bear-fg)",
                                opacity: 0.78,
                              }}
                            >
                              {formatSignedNum(item.preMarket.changeVal, item.decimals)}
                            </div>
                          ) : (
                            <div
                              className="mt-1 text-[10.5px] leading-none truncate sm:hidden"
                              style={{ color: "var(--muted)" }}
                            >
                              {item.sector}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Expanded Inline Mini Detail Drawer */}
                  {expanded && (
                    <div
                      className="anim-fade-soft px-3.5 py-3 border-t flex flex-wrap items-center justify-between gap-3"
                      style={{
                        backgroundColor: "var(--bg)",
                        borderColor: "var(--border)",
                      }}
                    >
                      <div className="flex items-center gap-4 text-[11.5px] tabular-nums flex-wrap">
                        <div>
                          <span style={{ color: "var(--muted)" }}>今开 </span>
                          <span className="font-semibold" style={{ color: "var(--text)" }}>
                            {formatNum(item.open, item.decimals)}
                          </span>
                        </div>
                        <div>
                          <span style={{ color: "var(--muted)" }}>最高 </span>
                          <span className="font-semibold" style={{ color: "var(--text)" }}>
                            {formatNum(item.high, item.decimals)}
                          </span>
                        </div>
                        <div>
                          <span style={{ color: "var(--muted)" }}>最低 </span>
                          <span className="font-semibold" style={{ color: "var(--text)" }}>
                            {formatNum(item.low, item.decimals)}
                          </span>
                        </div>
                        <div>
                          <span style={{ color: "var(--muted)" }}>成交 </span>
                          <span className="font-semibold" style={{ color: "var(--text)" }}>
                            {item.turnover}
                          </span>
                        </div>
                        <div>
                          <span style={{ color: "var(--muted)" }}>关联板块 </span>
                          <span className="font-semibold" style={{ color: "var(--brand)" }}>
                            {item.sector}
                          </span>
                        </div>
                      </div>
                      {item.updatedAt && (
                        <div className="w-full text-[11px] tabular-nums text-[var(--muted)]">
                          {item.quoteSource} · {venueLabel(watchVenue(item))} {item.updatedAt}
                        </div>
                      )}
                      {linkedBoard && (
                        <button
                          type="button"
                          onClick={() => onJumpToBoard(linkedBoard.id)}
                          className="h-7 px-3 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-transform active:scale-95"
                          style={{
                            backgroundColor: "var(--brand-soft)",
                            color: "var(--brand)",
                          }}
                        >
                          <span>查看{linkedBoard.shortName}走势图</span>
                          <span aria-hidden="true">→</span>
                        </button>
                      )}
                      <WatchlistInstrumentTrend key={item.id} item={item} color={sparkHex} />
                      {item.id.startsWith("etf-") && (
                        <>
                          <EtfHoldingsView code={item.code} upColor={bullHex} downColor={bearHex} />
                          <EtfRelatedNewsView key={item.code} code={item.code} />
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-12 px-4 text-center space-y-3">
            <div className="text-[13.5px]" style={{ color: "var(--muted)" }}>
              当前分组暂无自选标的
            </div>
            <button
              type="button"
              onClick={() => setAddSheetOpen(true)}
              className="h-9 px-4 rounded-full text-[13px] font-semibold cursor-pointer"
              style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
            >
              + 添加自选标的
            </button>
          </div>
        )}
      </section>

      <WatchlistAddSheet
        open={addSheetOpen}
        watchlistIds={watchlistIds}
        catalog={watchlistCatalog}
        onToggleItem={handleToggleItem}
        onClose={() => setAddSheetOpen(false)}
      />
    </div>
  );
}
