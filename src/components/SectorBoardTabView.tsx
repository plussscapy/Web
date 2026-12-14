"use client";

import React, { useMemo, useState } from "react";
import { ALL_MARKET_BOARDS, type MarketIndexData } from "@/lib/market-data";
import { GLOBAL_PREMARKET_SECTORS, type GlobalSectorTile } from "@/lib/market-extra-data";

type SectorSort = "default" | "gainers" | "losers";
type IndexRegionFilter = "all" | "us" | "cn" | "hk-apac";
type IndustryFilter = "all" | "unfollowed";

interface SectorBoardTabViewProps {
  sectors?: GlobalSectorTile[];
  boards?: MarketIndexData[];
  followedBoardIds?: string[];
  activeBoardId?: string;
  onSelectBoard?: (boardId: string) => void;
  onOpenBoardEditor?: () => void;
}

const US_INDEX_PRIORITY = ["spx", "ixic", "ndx", "dji", "rut"] as const;
const CN_INDEX_PRIORITY = ["csi300", "sse", "szse", "chinext", "star50", "csidiv"] as const;
const HK_APAC_INDEX_PRIORITY = ["hsi", "hstech", "n225", "ks11"] as const;

function isSectorBoard(board: MarketIndexData): boolean {
  return (
    board.market === "板块" ||
    board.category === "热门板块" ||
    board.id.startsWith("sec-")
  );
}

function sortByPriority(
  boards: MarketIndexData[],
  priority: readonly string[],
): MarketIndexData[] {
  const rank = new Map(priority.map((id, idx) => [id, idx]));
  return [...boards].sort((a, b) => {
    const ra = rank.get(a.id);
    const rb = rank.get(b.id);
    if (ra != null && rb != null) return ra - rb;
    if (ra != null) return -1;
    if (rb != null) return 1;
    return 0;
  });
}

function formatIndexPrice(val: number): string {
  return val.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatBoardPct(board: MarketIndexData) {
  const hasQuote = board.quoteMode !== "unavailable" && board.price > 0;
  if (!hasQuote) {
    return { hasQuote: false, symbol: "", text: "—", color: "var(--muted)" };
  }
  if (Math.abs(board.changePct) < 0.005) {
    return { hasQuote: true, symbol: "", text: "0.00%", color: "var(--muted)" };
  }
  if (board.changePct > 0) {
    return {
      hasQuote: true,
      symbol: "▲",
      text: `+${board.changePct.toFixed(2)}%`,
      color: "var(--bull-fg)",
    };
  }
  return {
    hasQuote: true,
    symbol: "▼",
    text: `${board.changePct.toFixed(2)}%`,
    color: "var(--bear-fg)",
  };
}

function formatSectorPct(val?: number) {
  if (val == null) return { symbol: "", text: "—", color: "var(--muted)" };
  if (Math.abs(val) < 0.005) {
    return { symbol: "—", text: "0.00%", color: "var(--muted)" };
  }
  if (val > 0) {
    return { symbol: "▲", text: `+${val.toFixed(2)}%`, color: "var(--bull-fg)" };
  }
  return { symbol: "▼", text: `${val.toFixed(2)}%`, color: "var(--bear-fg)" };
}

function BoardIndexTile({
  board,
  isFollowed,
  isActive,
  onSelect,
}: {
  board: MarketIndexData;
  isFollowed: boolean;
  isActive: boolean;
  onSelect?: (boardId: string) => void;
}) {
  const pct = formatBoardPct(board);
  return (
    <button
      type="button"
      data-board-id={board.id}
      aria-label={`${board.name}（${board.code}），点击查看走势图`}
      onClick={() => onSelect?.(board.id)}
      className="rounded-[12px] border px-3 py-2.5 text-left flex flex-col justify-between gap-2 min-h-[78px] cursor-pointer transition-all duration-200 active:scale-[0.98]"
      style={{
        backgroundColor: isActive ? "var(--brand-soft)" : "var(--bg)",
        borderColor: isActive ? "var(--brand)" : "var(--border)",
      }}
    >
      <div className="space-y-0.5 min-w-0">
        <div className="flex items-center justify-between gap-1.5">
          <span
            className="text-[13px] sm:text-[13.5px] font-semibold truncate"
            style={{ color: "var(--text)" }}
          >
            {board.name}
          </span>
          {isActive ? (
            <span
              className="px-1.5 py-[1px] rounded-full text-[9.5px] font-semibold shrink-0"
              style={{ backgroundColor: "var(--surface)", color: "var(--brand)" }}
            >
              当前
            </span>
          ) : isFollowed ? (
            <span
              className="px-1.5 py-[1px] rounded-full text-[9.5px] font-medium shrink-0"
              style={{ backgroundColor: "var(--subtle)", color: "var(--muted)" }}
            >
              已关注
            </span>
          ) : (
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
              className="shrink-0 opacity-50"
              style={{ color: "var(--muted)" }}
            >
              <path d="m9 18 6-6-6-6" />
            </svg>
          )}
        </div>
        <div
          className="text-[11px] tabular-nums truncate"
          style={{ color: "var(--muted)" }}
        >
          {board.code}
        </div>
      </div>

      <div className="flex items-baseline justify-between gap-1.5 tabular-nums">
        <span
          className="text-[13.5px] sm:text-[14px] font-bold leading-tight truncate"
          style={{ color: pct.hasQuote ? "var(--text)" : "var(--muted)" }}
        >
          {pct.hasQuote ? formatIndexPrice(board.price) : "—"}
        </span>
        <span
          className="inline-flex items-center gap-0.5 text-[12px] sm:text-[12.5px] font-bold whitespace-nowrap shrink-0"
          style={{ color: pct.color }}
        >
          {pct.symbol && (
            <span className="text-[8px]" aria-hidden="true">
              {pct.symbol}
            </span>
          )}
          <span>{pct.text}</span>
        </span>
      </div>
    </button>
  );
}

export function SectorBoardTabView({
  sectors: inputSectors = GLOBAL_PREMARKET_SECTORS,
  boards = ALL_MARKET_BOARDS,
  followedBoardIds = [],
  activeBoardId,
  onSelectBoard,
  onOpenBoardEditor,
}: SectorBoardTabViewProps = {}) {
  const [indexRegion, setIndexRegion] = useState<IndexRegionFilter>("all");
  const [industryFilter, setIndustryFilter] = useState<IndustryFilter>("all");
  const [sortBy, setSortBy] = useState<SectorSort>("default");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const followedSet = useMemo(() => new Set(followedBoardIds), [followedBoardIds]);

  const { indexGroups, allIndexBoards, sectorBoards } = useMemo(() => {
    const marketIndices = boards.filter((board) => !isSectorBoard(board));
    const industries = boards.filter((board) => isSectorBoard(board));

    const usIndices = sortByPriority(
      marketIndices.filter((board) => board.market === "美股"),
      US_INDEX_PRIORITY,
    );
    const cnIndices = sortByPriority(
      marketIndices.filter((board) => board.market === "A股"),
      CN_INDEX_PRIORITY,
    );
    const hkApacIndices = sortByPriority(
      marketIndices.filter(
        (board) => board.market === "港股" || board.market === "亚太",
      ),
      HK_APAC_INDEX_PRIORITY,
    );
    const otherIndices = marketIndices.filter(
      (board) =>
        board.market !== "美股" &&
        board.market !== "A股" &&
        board.market !== "港股" &&
        board.market !== "亚太",
    );

    const groups: {
      key: Exclude<IndexRegionFilter, "all">;
      label: string;
      shortLabel: string;
      items: MarketIndexData[];
    }[] = [
      { key: "us", label: "美股指数", shortLabel: "美股", items: usIndices },
      { key: "cn", label: "A股指数", shortLabel: "A股", items: cnIndices },
      {
        key: "hk-apac",
        label: "港股与亚太",
        shortLabel: "港股/亚太",
        items: [...hkApacIndices, ...otherIndices],
      },
    ];

    return {
      indexGroups: groups.filter((group) => group.items.length > 0),
      allIndexBoards: groups.flatMap((group) => group.items),
      sectorBoards: industries,
    };
  }, [boards]);

  const visibleIndexGroups = useMemo(() => {
    if (indexRegion === "all") return indexGroups;
    return indexGroups.filter((group) => group.key === indexRegion);
  }, [indexGroups, indexRegion]);

  const quotedIndexCount = useMemo(
    () =>
      allIndexBoards.filter(
        (board) => board.quoteMode !== "unavailable" && board.price > 0,
      ).length,
    [allIndexBoards],
  );

  const unfollowedSectorBoards = useMemo(
    () => sectorBoards.filter((board) => !followedSet.has(board.id)),
    [sectorBoards, followedSet],
  );

  const visibleSectorBoards = useMemo(() => {
    if (industryFilter === "unfollowed" && unfollowedSectorBoards.length > 0) {
      return unfollowedSectorBoards;
    }
    return sectorBoards;
  }, [industryFilter, sectorBoards, unfollowedSectorBoards]);

  const quotedSectorCount = useMemo(
    () =>
      sectorBoards.filter(
        (board) => board.quoteMode !== "unavailable" && board.price > 0,
      ).length,
    [sectorBoards],
  );

  const sectors = useMemo(() => {
    if (sortBy === "gainers") {
      return [...inputSectors].sort(
        (a, b) => (b.changePct ?? -Infinity) - (a.changePct ?? -Infinity),
      );
    }
    if (sortBy === "losers") {
      return [...inputSectors].sort(
        (a, b) => (a.changePct ?? Infinity) - (b.changePct ?? Infinity),
      );
    }
    return inputSectors;
  }, [sortBy, inputSectors]);

  const upCount = inputSectors.filter((s) => (s.changePct ?? 0) > 0).length;
  const downCount = inputSectors.filter((s) => (s.changePct ?? 0) < 0).length;
  const selectedSector =
    inputSectors.find((s) => s.id === selectedId) ?? null;

  return (
    <div className="flex flex-col gap-3.5">
      {/* Group 1: Real Market Indices (strictly separated from ETFs & US sample themes) */}
      {allIndexBoards.length > 0 && (
        <section
          aria-label="真实市场指数"
          className="anim-rise rounded-[16px] border p-3.5 sm:p-4 space-y-3"
          style={{
            animationDelay: "20ms",
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="w-[3px] h-4 rounded-full shrink-0"
                style={{ backgroundColor: "var(--brand)" }}
              />
              <h2 className="m-0 text-[15px] font-bold" style={{ color: "var(--text)" }}>
                市场指数
              </h2>
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                style={{
                  backgroundColor: "var(--brand-soft)",
                  color: "var(--brand)",
                }}
              >
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: "var(--brand)" }}
                />
                <span>真实指数</span>
              </span>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <button
                type="button"
                aria-pressed={indexRegion === "all"}
                onClick={() => setIndexRegion("all")}
                className="h-7 px-2.5 rounded-full text-[11.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors"
                style={{
                  backgroundColor: indexRegion === "all" ? "var(--brand-soft)" : "var(--bg)",
                  color: indexRegion === "all" ? "var(--brand)" : "var(--muted)",
                  border: `1px solid ${indexRegion === "all" ? "var(--brand-ring)" : "var(--border)"}`,
                }}
              >
                全部
              </button>
              {indexGroups.map((group) => {
                const active = indexRegion === group.key;
                return (
                  <button
                    key={group.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setIndexRegion(group.key)}
                    className="h-7 px-2.5 rounded-full text-[11.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? "var(--brand-soft)" : "var(--bg)",
                      color: active ? "var(--brand)" : "var(--muted)",
                      border: `1px solid ${active ? "var(--brand-ring)" : "var(--border)"}`,
                    }}
                  >
                    {group.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11.5px] px-0.5 flex-wrap">
            <span style={{ color: "var(--muted)" }}>
              点击指数查看走势图
            </span>
            <span className="shrink-0 tabular-nums font-medium" style={{ color: "var(--muted)" }}>
              {quotedIndexCount}/{allIndexBoards.length} 项有报价
            </span>
          </div>

          <div className="space-y-3">
            {visibleIndexGroups.map((group) => (
              <div key={group.key} className="space-y-2">
                {indexRegion === "all" && (
                  <div className="flex items-center justify-between px-0.5">
                    <h3
                      className="m-0 text-[12px] font-semibold tracking-[0.01em]"
                      style={{ color: "var(--text-2)" }}
                    >
                      {group.label}
                    </h3>
                    <span
                      className="text-[11px] tabular-nums"
                      style={{ color: "var(--muted)" }}
                    >
                      {group.items.length} 项
                    </span>
                  </div>
                )}
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
                  {group.items.map((board) => (
                    <BoardIndexTile
                      key={board.id}
                      board={board}
                      isFollowed={followedSet.has(board.id)}
                      isActive={board.id === activeBoardId}
                      onSelect={onSelectBoard}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Group 2: A-Share Industry Sector Boards from allBoards (including unfollowed entries) */}
      {sectorBoards.length > 0 && (
        <section
          aria-label="A股行业板块"
          className="anim-rise rounded-[16px] border p-3.5 sm:p-4 space-y-3"
          style={{
            animationDelay: "45ms",
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="w-[3px] h-4 rounded-full shrink-0"
                style={{ backgroundColor: "var(--accent)" }}
              />
              <h2 className="m-0 text-[15px] font-bold" style={{ color: "var(--text)" }}>
                A股行业板块
              </h2>
              <span
                className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums"
                style={{
                  backgroundColor: "var(--subtle)",
                  color: "var(--text-2)",
                }}
              >
                {sectorBoards.length} 项
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {unfollowedSectorBoards.length > 0 &&
                unfollowedSectorBoards.length < sectorBoards.length && (
                  <>
                    <button
                      type="button"
                      aria-pressed={industryFilter === "all"}
                      onClick={() => setIndustryFilter("all")}
                      className="h-7 px-2.5 rounded-full text-[11.5px] font-semibold cursor-pointer transition-colors"
                      style={{
                        backgroundColor:
                          industryFilter === "all" ? "var(--brand-soft)" : "var(--bg)",
                        color:
                          industryFilter === "all" ? "var(--brand)" : "var(--muted)",
                        border: `1px solid ${
                          industryFilter === "all" ? "var(--brand-ring)" : "var(--border)"
                        }`,
                      }}
                    >
                      全部
                    </button>
                    <button
                      type="button"
                      aria-pressed={industryFilter === "unfollowed"}
                      onClick={() => setIndustryFilter("unfollowed")}
                      className="h-7 px-2.5 rounded-full text-[11.5px] font-semibold cursor-pointer transition-colors tabular-nums"
                      style={{
                        backgroundColor:
                          industryFilter === "unfollowed"
                            ? "var(--brand-soft)"
                            : "var(--bg)",
                        color:
                          industryFilter === "unfollowed"
                            ? "var(--brand)"
                            : "var(--muted)",
                        border: `1px solid ${
                          industryFilter === "unfollowed"
                            ? "var(--brand-ring)"
                            : "var(--border)"
                        }`,
                      }}
                    >
                      未关注 {unfollowedSectorBoards.length}
                    </button>
                  </>
                )}

              {onOpenBoardEditor && (
                <button
                  type="button"
                  onClick={onOpenBoardEditor}
                  className="h-7 px-2.5 rounded-full text-[11.5px] font-semibold cursor-pointer border transition-transform active:scale-95"
                  style={{
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--border)",
                    color: "var(--brand)",
                  }}
                >
                  管理关注
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11.5px] px-0.5 flex-wrap">
            <span style={{ color: "var(--muted)" }}>
              点击板块临时查看分时与 K 线走势，可在「管理关注」中加入大盘首页
            </span>
            <span className="shrink-0 tabular-nums font-medium" style={{ color: "var(--muted)" }}>
              {quotedSectorCount}/{sectorBoards.length} 项有报价
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
            {visibleSectorBoards.map((board) => (
              <BoardIndexTile
                key={board.id}
                board={board}
                isFollowed={followedSet.has(board.id)}
                isActive={board.id === activeBoardId}
                onSelect={onSelectBoard}
              />
            ))}
          </div>
        </section>
      )}

      {/* Group 3: Existing US Representative Theme Baskets */}
      <section
        aria-label="板块数据"
        className="anim-rise rounded-[16px] border p-3.5 sm:p-4 space-y-3"
        style={{
          animationDelay: "70ms",
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          boxShadow: "var(--shadow-card)",
        }}
      >
        {/* Header Bar: 主题板块 + 美股代表标的 badge + Sort Switcher */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="w-[3px] h-4 rounded-full shrink-0"
              style={{ backgroundColor: "var(--bull-fg)" }}
            />
            <h2 className="m-0 text-[15px] font-bold" style={{ color: "var(--text)" }}>
              美股主题样本
            </h2>
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
              style={{
                backgroundColor: "rgba(245, 158, 11, 0.14)",
                color: "#D97706",
              }}
            >
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: "#F59E0B" }}
              />
              <span>美股代表标的</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {(
              [
                { key: "default", label: "默认" },
                { key: "gainers", label: "领涨" },
                { key: "losers", label: "领跌" },
              ] as const
            ).map((opt) => {
              const active = sortBy === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setSortBy(opt.key)}
                  className="h-7 px-2.5 rounded-full text-[11.5px] font-semibold cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? "var(--brand-soft)" : "var(--bg)",
                    color: active ? "var(--brand)" : "var(--muted)",
                    border: `1px solid ${active ? "var(--brand-ring)" : "var(--border)"}`,
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Mini breadth summary */}
        <div className="flex items-center justify-between text-[11.5px] tabular-nums px-0.5">
          <span style={{ color: "var(--muted)" }}>
            {inputSectors.filter((sector) => sector.changePct != null).length}/
            {inputSectors.length} 个主题有报价 · 样本等权涨跌（非市场指数）
          </span>
          <span className="shrink-0 ml-2 font-semibold">
            <span style={{ color: "var(--bull-fg)" }}>{upCount}涨</span>
            <span style={{ color: "var(--muted)" }}> / </span>
            <span style={{ color: "var(--bear-fg)" }}>{downCount}跌</span>
          </span>
        </div>

        {/* Selected Sector Detail Spotlight */}
        {selectedSector && (
          <div
            className="anim-fade-soft rounded-[12px] border px-3.5 py-2.5 space-y-1.5"
            style={{
              backgroundColor: "var(--bg)",
              borderColor: "var(--brand-ring)",
            }}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <span aria-hidden="true">{selectedSector.icon}</span>
                <span className="text-[13px] font-bold" style={{ color: "var(--text)" }}>
                  {selectedSector.name}
                </span>
                <span
                  className="text-[12.5px] font-bold tabular-nums"
                  style={{ color: formatSectorPct(selectedSector.changePct).color }}
                >
                  {formatSectorPct(selectedSector.changePct).text}
                </span>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {selectedSector.leaders?.map((ticker) => (
                  <span
                    key={ticker}
                    className="px-2 py-0.5 rounded-full text-[11px] font-medium"
                    style={{
                      backgroundColor: "var(--surface)",
                      color: "var(--brand)",
                      border: "1px solid var(--border)",
                    }}
                  >
                    {ticker}
                  </span>
                ))}
              </div>
            </div>
            <p className="m-0 text-[12px] leading-[18px]" style={{ color: "var(--muted)" }}>
              {selectedSector.updatedAt
                ? `腾讯财经 · 美东时间 ${selectedSector.updatedAt}`
                : "暂未获取到完整样本报价"}
            </p>
          </div>
        )}

        {/* 2-Column (Mobile) / 3-Column (Desktop) Sector Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
          {sectors.map((sector) => {
            const pct = formatSectorPct(sector.changePct);
            const isSelected = sector.id === selectedId;
            return (
              <button
                key={sector.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() =>
                  setSelectedId((prev) => (prev === sector.id ? null : sector.id))
                }
                className="rounded-[12px] border px-2.5 sm:px-3 py-2.5 flex items-center justify-between gap-1.5 text-left cursor-pointer transition-all duration-200 active:scale-[0.98]"
                style={{
                  backgroundColor: isSelected ? "var(--brand-soft)" : "var(--bg)",
                  borderColor: isSelected ? "var(--brand)" : "var(--border)",
                }}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    aria-hidden="true"
                    className="text-[15px] leading-none shrink-0"
                  >
                    {sector.icon}
                  </span>
                  <span
                    className="text-[13px] sm:text-[13.5px] font-semibold truncate"
                    style={{ color: "var(--text)" }}
                  >
                    {sector.name}
                  </span>
                </div>

                <span
                  className="inline-flex items-center gap-0.5 text-[12.5px] sm:text-[13px] font-bold tabular-nums whitespace-nowrap shrink-0"
                  style={{ color: pct.color }}
                >
                  <span className="text-[8.5px]" aria-hidden="true">
                    {pct.symbol}
                  </span>
                  <span>{pct.text}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
