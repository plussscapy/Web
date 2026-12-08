"use client";

import React from "react";
import type { NewsSource } from "@/lib/types";
import { useAppState } from "./AppProviders";

function SourceRow({
  source,
  enabled,
  onToggle,
}: {
  source: NewsSource;
  enabled: boolean;
  onToggle: () => void;
}) {
  return (
    <div
      className="py-3 flex items-center justify-between gap-3 border-t first:border-t-0"
      style={{ borderColor: "var(--border)" }}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <a
            href={source.homepageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[13.5px] font-semibold truncate"
            style={{ color: "var(--text)" }}
          >
            {source.name}
          </a>
          <span
            className="px-1.5 py-[1px] rounded text-[10.5px] font-medium"
            style={{ backgroundColor: "var(--subtle)", color: "var(--text-2)" }}
          >
            {source.market}
          </span>
          <span className="text-[11px]" style={{ color: "var(--muted)" }}>
            {source.ingestType}
          </span>
        </div>
        <p className="m-0 mt-1 text-[12px] leading-[17px]" style={{ color: "var(--muted)" }}>
          {source.description}
        </p>
      </div>

      {/* Apple-style smooth switch */}
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={`${enabled ? "停用" : "启用"}${source.name}`}
        onClick={onToggle}
        className="shrink-0 relative w-[44px] h-[26px] rounded-full p-[2px] transition-colors duration-300"
        style={{
          backgroundColor: enabled ? "var(--brand)" : "var(--border-strong)",
        }}
      >
        <span
          className="block w-[22px] h-[22px] rounded-full bg-white shadow-sm"
          style={{
            transform: enabled ? "translate3d(18px, 0, 0)" : "translate3d(0, 0, 0)",
            transition: "transform 340ms var(--ease-apple-spring)",
          }}
        />
      </button>
    </div>
  );
}

export function SourceManager() {
  const {
    isSourceEnabled,
    sources,
    toggleSource,
    enableAllSources,
    selectPrimarySourcesOnly,
    disabledSourceIds,
    hydrated,
  } = useAppState();

  const primarySources = sources.filter((s) => s.tier === "primary");
  const mediaSources = sources.filter((s) => s.tier === "media");
  const enabledCount = hydrated
    ? sources.length - disabledSourceIds.length
    : sources.length;

  return (
    <section
      aria-label="信源管理"
      className="rounded-[12px] border p-4 mb-3"
      style={{
        backgroundColor: "var(--surface)",
        borderColor: "var(--border)",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h2 className="m-0 text-[15px] font-bold" style={{ color: "var(--text)" }}>
            信源管理
          </h2>
          <p className="m-0 mt-0.5 text-[12px]" style={{ color: "var(--muted)" }}>
            已启用 {enabledCount} / {sources.length} 个来源 · 关闭后首页瀑布流实时生效
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={selectPrimarySourcesOnly}
            className="h-8 px-2.5 rounded-full text-[12px] font-semibold transition-transform active:scale-95"
            style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
          >
            仅保留官方
          </button>
          <button
            type="button"
            onClick={enableAllSources}
            className="h-8 px-2.5 rounded-full text-[12px] font-medium transition-transform active:scale-95"
            style={{ backgroundColor: "var(--subtle)", color: "var(--text-2)" }}
          >
            全部开启
          </button>
        </div>
      </div>

      {/* Tier 1 Group */}
      <div className="mb-3">
        <div className="flex items-center gap-1.5 mb-1">
          <span
            className="px-1.5 py-[1px] rounded text-[10.5px] font-semibold"
            style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
          >
            Tier 1 · 官方信源
          </span>
          <span className="text-[11.5px]" style={{ color: "var(--muted)" }}>
            交易所 / 监管 / 央行 / 公司 IR
          </span>
        </div>
        <div
          className="rounded-[10px] border px-3"
          style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
        >
          {primarySources.map((source) => (
            <SourceRow
              key={source.id}
              source={source}
              enabled={isSourceEnabled(source.id)}
              onToggle={() => toggleSource(source.id)}
            />
          ))}
        </div>
      </div>

      {/* Tier 2 Group */}
      <div>
        <div className="flex items-center gap-1.5 mb-1">
          <span
            className="px-1.5 py-[1px] rounded text-[10.5px] font-semibold"
            style={{ backgroundColor: "var(--subtle)", color: "var(--text-2)" }}
          >
            Tier 2 · 权威财经媒体
          </span>
          <span className="text-[11.5px]" style={{ color: "var(--muted)" }}>
            快讯解读与机构研报
          </span>
        </div>
        <div
          className="rounded-[10px] border px-3"
          style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
        >
          {mediaSources.map((source) => (
            <SourceRow
              key={source.id}
              source={source}
              enabled={isSourceEnabled(source.id)}
              onToggle={() => toggleSource(source.id)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
