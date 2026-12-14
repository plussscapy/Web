"use client";

import { useState } from "react";
import { JAPAN_INDICES, KOREA_INDICES, type RegionQuoteTile } from "@/lib/market-extra-data";

function RegionSectionCard({ title, timeZone, tiles }: {
  title: string;
  timeZone: string;
  tiles: RegionQuoteTile[];
}) {
  const [selectedId, setSelectedId] = useState<string>();
  const selected = tiles.find((tile) => tile.id === selectedId);
  return (
    <section aria-label={title} className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-3.5 space-y-3 sm:p-4">
      <h2 className="m-0 text-[15px] font-bold text-[var(--text)]">{title}</h2>
      <div className="grid grid-cols-2 gap-2">
        {tiles.map((tile) => (
          <button
            key={tile.id}
            type="button"
            aria-expanded={tile.id === selectedId}
            onClick={() => setSelectedId((current) => current === tile.id ? undefined : tile.id)}
            className="min-h-11 min-w-0 rounded-xl border border-[var(--border)] px-2.5 py-2 text-left aria-expanded:border-[var(--brand)] aria-expanded:bg-[var(--brand-soft)] sm:px-3"
          >
            <span className="block truncate text-[13px] font-semibold text-[var(--text)]">{tile.name}</span>
            <span className="mt-0.5 block text-[12px] tabular-nums text-[var(--muted)]">{tile.pointValue ?? "—"}</span>
            <span className="block text-[13px] font-bold tabular-nums" style={{
              color: !tile.changePct ? "var(--muted)" : tile.changePct > 0 ? "var(--bull-fg)" : "var(--bear-fg)",
            }}>
              {tile.changePct == null ? "—" : `${tile.changePct > 0 ? "+" : ""}${tile.changePct.toFixed(2)}%`}
            </span>
          </button>
        ))}
      </div>
      {selected && (
        <p className="m-0 text-[12px] text-[var(--muted)]">
          {selected.name} · {selected.updatedAt ? `${selected.source} · ${timeZone} ${selected.updatedAt}` : "数据源暂无报价时间"}
        </p>
      )}
    </section>
  );
}

export function JapanKoreaTabView({ koreaIndices = KOREA_INDICES, japanIndices = JAPAN_INDICES }: {
  koreaIndices?: RegionQuoteTile[];
  japanIndices?: RegionQuoteTile[];
} = {}) {
  return (
    <div className="grid gap-3.5 lg:grid-cols-2">
      <RegionSectionCard title="韩国指数" timeZone="首尔时间" tiles={koreaIndices} />
      <RegionSectionCard title="日本指数" timeZone="东京时间" tiles={japanIndices} />
      <p className="m-0 text-[12px] text-[var(--muted)] lg:col-span-2">日韩行业板块暂无已核实的行情源。</p>
    </div>
  );
}
