"use client";

import React, { useMemo, useState } from "react";
import { GLOBAL_PREMARKET_SECTORS } from "@/lib/market-extra-data";

type SectorSort = "default" | "gainers" | "losers";

function formatSectorPct(val: number) {
  if (Math.abs(val) < 0.005) {
    return { symbol: "—", text: "0.00%", color: "var(--muted)" };
  }
  if (val > 0) {
    return { symbol: "▲", text: `+${val.toFixed(2)}%`, color: "var(--bull-fg)" };
  }
  return { symbol: "▼", text: `${val.toFixed(2)}%`, color: "var(--bear-fg)" };
}

export function SectorBoardTabView() {
  const [sortBy, setSortBy] = useState<SectorSort>("default");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const sectors = useMemo(() => {
    if (sortBy === "gainers") {
      return [...GLOBAL_PREMARKET_SECTORS].sort((a, b) => b.changePct - a.changePct);
    }
    if (sortBy === "losers") {
      return [...GLOBAL_PREMARKET_SECTORS].sort((a, b) => a.changePct - b.changePct);
    }
    return GLOBAL_PREMARKET_SECTORS;
  }, [sortBy]);

  const upCount = GLOBAL_PREMARKET_SECTORS.filter((s) => s.changePct > 0).length;
  const downCount = GLOBAL_PREMARKET_SECTORS.filter((s) => s.changePct < 0).length;
  const selectedSector =
    GLOBAL_PREMARKET_SECTORS.find((s) => s.id === selectedId) ?? null;

  return (
    <div className="flex flex-col gap-3.5">
      <section
        aria-label="板块数据"
        className="anim-rise rounded-[16px] border p-3.5 sm:p-4 space-y-3"
        style={{
          animationDelay: "30ms",
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          boxShadow: "var(--shadow-card)",
        }}
      >
        {/* Header Bar: 板块数据 + 美股盘前 badge + Sort Switcher */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="w-[3px] h-4 rounded-full shrink-0"
              style={{ backgroundColor: "var(--bull-fg)" }}
            />
            <h2 className="m-0 text-[15px] font-bold" style={{ color: "var(--text)" }}>
              板块数据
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
              <span>美股盘前</span>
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
            共追踪 {GLOBAL_PREMARKET_SECTORS.length} 个热门赛道（点击任意板块查看映射标的）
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
                {selectedSector.leaders.map((ticker) => (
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
              {selectedSector.note}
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
