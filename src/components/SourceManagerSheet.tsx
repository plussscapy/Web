"use client";

import React, { useEffect, useState } from "react";
import type { NewsSource } from "@/lib/types";
import { useAppState } from "./AppProviders";

interface SourceManagerSheetProps {
  open: boolean;
  onClose: () => void;
}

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

      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={`${enabled ? "停用" : "启用"}${source.name}`}
        onClick={onToggle}
        className="shrink-0 relative w-[44px] h-[26px] rounded-full p-[2px] transition-colors duration-300 cursor-pointer"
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

export function SourceManagerSheet({ open, onClose }: SourceManagerSheetProps) {
  const {
    sources,
    isSourceEnabled,
    toggleSource,
    enableAllSources,
    selectPrimarySourcesOnly,
    disabledSourceIds,
    hydrated,
  } = useAppState();
  const [rendered, setRendered] = useState(false);
  const [visible, setVisible] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setScrolled(false);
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

  if (!rendered) return null;

  const primarySources = sources.filter((s) => s.tier === "primary");
  const mediaSources = sources.filter((s) => s.tier === "media");
  const enabledCount = hydrated
    ? sources.length - disabledSourceIds.length
    : sources.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="信源管理"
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
        className="relative z-10 w-full md:max-w-[680px] h-[86dvh] rounded-t-[24px] overflow-hidden flex flex-col border-t md:border-x shadow-2xl"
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
        {/* Top handle + seamless scroll veil */}
        <div className="relative z-20 shrink-0 flex justify-center pt-2.5 pb-1.5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0"
            style={{
              backgroundColor: "var(--surface)",
              opacity: scrolled ? 0 : 1,
              transition: "opacity 420ms var(--ease-apple)",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-0 right-0 top-0 z-0 h-[68px]"
            style={{
              background: "var(--sheet-veil)",
              opacity: scrolled ? 1 : 0,
              transition: "opacity 440ms var(--ease-apple)",
            }}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭信源管理"
            className="relative z-10 px-6 py-1.5 rounded-full cursor-pointer"
          >
            <span
              className="block w-10 h-1 rounded-full"
              style={{ backgroundColor: "var(--border-strong)" }}
            />
          </button>
        </div>

        <div
          onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 8)}
          className="flex-1 overflow-y-auto overscroll-contain px-4 md:px-6 pt-1 pb-[calc(32px+var(--safe-b))]"
        >
          <div className="flex flex-wrap items-end justify-between gap-2 mb-4">
            <div>
              <h2 className="m-0 text-[22px] font-bold tracking-[-0.02em]" style={{ color: "var(--text)" }}>
                信源管理
              </h2>
              <p className="m-0 mt-1 text-[12.5px]" style={{ color: "var(--muted)" }}>
                已开启 {enabledCount} / {sources.length} 个来源 · 更改后首页瀑布流实时生效
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={selectPrimarySourcesOnly}
                className="h-8 px-3 rounded-full text-[12px] font-semibold transition-transform active:scale-95"
                style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
              >
                仅保留官方
              </button>
              <button
                type="button"
                onClick={enableAllSources}
                className="h-8 px-3 rounded-full text-[12px] font-medium transition-transform active:scale-95"
                style={{ backgroundColor: "var(--subtle)", color: "var(--text-2)" }}
              >
                全部开启
              </button>
            </div>
          </div>

          <div className="mb-4">
            <div className="flex items-center gap-1.5 mb-1.5">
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
              className="rounded-[12px] border px-3.5"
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

          <div>
            <div className="flex items-center gap-1.5 mb-1.5">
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
              className="rounded-[12px] border px-3.5"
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
        </div>
      </div>
    </div>
  );
}
