"use client";

import React, { useState } from "react";
import {
  JAPAN_INDICES,
  JAPAN_SECTORS,
  KOREA_INDICES,
  KOREA_SECTORS,
  type RegionQuoteTile,
} from "@/lib/market-extra-data";

function formatPctBadge(val: number) {
  if (Math.abs(val) < 0.005) {
    return {
      symbol: "—",
      text: "0.00%",
      color: "var(--muted)",
    };
  }
  if (val > 0) {
    return {
      symbol: "▲",
      text: `+${val.toFixed(2)}%`,
      color: "var(--bull-fg)",
    };
  }
  return {
    symbol: "▼",
    text: `${val.toFixed(2)}%`,
    color: "var(--bear-fg)",
  };
}

function RegionSectionCard({
  title,
  badges,
  tiles,
  selectedId,
  onSelect,
  delayMs = 0,
}: {
  title: string;
  badges?: { label: string; active?: boolean }[];
  tiles: RegionQuoteTile[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  delayMs?: number;
}) {
  const selectedTile = tiles.find((t) => t.id === selectedId) ?? null;

  return (
    <section
      aria-label={title}
      className="anim-rise rounded-[16px] border p-3.5 sm:p-4 space-y-3"
      style={{
        animationDelay: `${delayMs}ms`,
        backgroundColor: "var(--surface)",
        borderColor: "var(--border)",
        boxShadow: "var(--shadow-card)",
      }}
    >
      {/* Section Header */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="w-[3px] h-4 rounded-full shrink-0"
            style={{ backgroundColor: "var(--bull-fg)" }}
          />
          <h2 className="m-0 text-[15px] font-bold" style={{ color: "var(--text)" }}>
            {title}
          </h2>
        </div>

        {badges && badges.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {badges.map((b) => (
              <span
                key={b.label}
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border"
                style={{
                  backgroundColor: b.active ? "var(--brand-soft)" : "var(--bg)",
                  borderColor: b.active ? "var(--brand-ring)" : "var(--border)",
                  color: b.active ? "var(--brand)" : "var(--muted)",
                }}
              >
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: b.active ? "var(--brand)" : "var(--border-strong)",
                  }}
                />
                <span>{b.label}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 2-Column Dense Tile Grid */}
      <div className="grid grid-cols-2 gap-2">
        {tiles.map((tile) => {
          const pct = formatPctBadge(tile.changePct);
          const isSelected = tile.id === selectedId;
          return (
            <button
              key={tile.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelect(tile.id)}
              className="rounded-[12px] border px-3 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer transition-all duration-200 active:scale-[0.98]"
              style={{
                backgroundColor: isSelected ? "var(--brand-soft)" : "var(--bg)",
                borderColor: isSelected ? "var(--brand)" : "var(--border)",
              }}
            >
              <div className="min-w-0">
                <div
                  className="text-[13.5px] font-semibold truncate"
                  style={{ color: "var(--text)" }}
                >
                  {tile.name}
                </div>
                {tile.pointValue && (
                  <div
                    className="mt-0.5 text-[11px] tabular-nums"
                    style={{ color: "var(--muted)" }}
                  >
                    {tile.pointValue}
                  </div>
                )}
              </div>

              <span
                className="inline-flex items-center gap-1 text-[13.5px] font-bold tabular-nums whitespace-nowrap shrink-0"
                style={{ color: pct.color }}
              >
                <span className="text-[9px]" aria-hidden="true">
                  {pct.symbol}
                </span>
                <span>{pct.text}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Inline Detail Drawer when a tile in this section is clicked */}
      {selectedTile && (
        <div
          className="anim-fade-soft rounded-[12px] border px-3.5 py-2.5 space-y-1.5"
          style={{
            backgroundColor: "var(--bg)",
            borderColor: "var(--border)",
          }}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[12.5px] font-semibold" style={{ color: "var(--text)" }}>
              {selectedTile.name} · 代表标的
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {selectedTile.leaders.map((leader) => (
                <span
                  key={leader}
                  className="px-2 py-0.5 rounded-full text-[11px] font-medium"
                  style={{
                    backgroundColor: "var(--surface)",
                    color: "var(--brand)",
                    border: "1px solid var(--border)",
                  }}
                >
                  {leader}
                </span>
              ))}
            </div>
          </div>
          <p className="m-0 text-[12px] leading-[18px]" style={{ color: "var(--muted)" }}>
            {selectedTile.note}
          </p>
        </div>
      )}
    </section>
  );
}

export function JapanKoreaTabView() {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const handleToggle = (id: string) => {
    setSelectedId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="flex flex-col gap-3.5">
      <RegionSectionCard
        title="韩国综合"
        badges={[
          { label: "韩国 · 盘后", active: true },
          { label: "日本 · 休市", active: false },
        ]}
        tiles={KOREA_INDICES}
        selectedId={selectedId}
        onSelect={handleToggle}
        delayMs={30}
      />

      <RegionSectionCard
        title="韩国核心板块"
        tiles={KOREA_SECTORS}
        selectedId={selectedId}
        onSelect={handleToggle}
        delayMs={70}
      />

      <RegionSectionCard
        title="日本综合"
        badges={[{ label: "东京交易所参考", active: false }]}
        tiles={JAPAN_INDICES}
        selectedId={selectedId}
        onSelect={handleToggle}
        delayMs={110}
      />

      <RegionSectionCard
        title="日本核心板块"
        tiles={JAPAN_SECTORS}
        selectedId={selectedId}
        onSelect={handleToggle}
        delayMs={150}
      />
    </div>
  );
}
