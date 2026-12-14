"use client";

import React, { useId, useRef, useState, type FormEvent } from "react";
import { SITE_CONFIG } from "@/lib/site-config";
import { DEFAULT_FEED_FILTERS, FEED_PERIODS, type FeedFilters } from "@/lib/news-feed-filters";

interface FeedFilterDialogProps {
  filters: FeedFilters;
  onApply: (filters: FeedFilters) => void;
}

const PERIOD_OPTIONS = Object.entries(FEED_PERIODS) as [FeedFilters["period"], string][];

export function FeedFilterDialog({ filters, onApply }: FeedFilterDialogProps) {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState(filters);
  const invalidRange = Boolean(
    draft.startDate && draft.endDate && draft.startDate > draft.endDate
  );
  const dateLabel = filters.period === "custom"
    ? `${filters.startDate} 至 ${filters.endDate}`
    : FEED_PERIODS[filters.period];
  const activeLabels = [
    filters.channel !== "全部" ? filters.channel : "",
    filters.onlyPrimary ? "仅官方" : "",
    filters.period !== "all" ? dateLabel : "",
  ].filter(Boolean);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.period === "custom" && invalidRange) return;
    onApply(draft);
    dialogRef.current?.close();
  }

  return (
    <>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="news-feed-title" className="text-[17px] font-bold leading-snug">资讯列表</h2>
          <p id={`${id}-summary`} className="text-[12px] text-[var(--muted)]" role="status">
            {activeLabels.join(" · ")}
          </p>
        </div>
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="dialog"
          aria-controls={id}
          aria-describedby={activeLabels.length ? `${id}-summary` : undefined}
          onClick={() => {
            setDraft(filters);
            dialogRef.current?.showModal();
          }}
          className="feed-filter-trigger inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-3.5 text-[13px] font-semibold"
          data-active={activeLabels.length > 0}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
            <path d="M4 7h5m4 0h7M4 17h9m4 0h3" />
            <circle cx="11" cy="7" r="2" />
            <circle cx="15" cy="17" r="2" />
          </svg>
          筛选
        </button>
      </div>

      <dialog
        ref={dialogRef}
        id={id}
        aria-labelledby={`${id}-title`}
        className="feed-filter-dialog"
        onClose={() => triggerRef.current?.focus({ preventScroll: true })}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <form onSubmit={apply} className="flex flex-col gap-5 p-4 pt-3 sm:p-6">
          <div className="sm:hidden flex justify-center -mb-2" aria-hidden="true">
            <span className="block h-1 w-10 rounded-full bg-[var(--border-strong)]" />
          </div>
          <header className="flex items-center justify-between gap-3">
            <h2 id={`${id}-title`} className="text-[19px] font-bold">筛选资讯</h2>
            <button
              type="button"
              aria-label="关闭筛选"
              onClick={() => dialogRef.current?.close()}
              className="inline-grid h-11 w-11 place-items-center rounded-full border border-[var(--border)] bg-[var(--subtle)] text-[var(--text-2)] cursor-pointer transition-colors transition-transform hover:bg-[var(--subtle-focus)] active:scale-95"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </header>

          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-semibold">频道</legend>
            <div className="grid grid-cols-3 gap-2">
              {SITE_CONFIG.channels.map((channel) => (
                <label key={channel} className="feed-filter-option">
                  <input
                    className="sr-only"
                    type="radio"
                    name={`${id}-channel`}
                    value={channel}
                    checked={draft.channel === channel}
                    onChange={() => setDraft({ ...draft, channel })}
                  />
                  <span>{channel}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-semibold">发布时间</legend>
            <div className="grid grid-cols-2 gap-2 min-[360px]:grid-cols-4">
              {PERIOD_OPTIONS.map(([period, label]) => (
                <label key={period} className="feed-filter-option">
                  <input
                    className="sr-only"
                    type="radio"
                    name={`${id}-period`}
                    value={period}
                    checked={draft.period === period}
                    onChange={() => setDraft({ ...draft, period })}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            <div
              className="collapsible-grid"
              data-open={draft.period === "custom" ? "true" : "false"}
              aria-hidden={draft.period !== "custom"}
              inert={draft.period !== "custom" ? true : undefined}
            >
              <div className="collapsible-inner">
                <div className="pt-3">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="min-w-0 text-[12px] text-[var(--muted)]">
                      开始日期
                      <input
                        type="date"
                        required={draft.period === "custom"}
                        disabled={draft.period !== "custom"}
                        value={draft.startDate}
                        onChange={(event) => setDraft({ ...draft, startDate: event.target.value })}
                        className="feed-filter-date"
                      />
                    </label>
                    <label className="min-w-0 text-[12px] text-[var(--muted)]">
                      结束日期
                      <input
                        type="date"
                        required={draft.period === "custom"}
                        disabled={draft.period !== "custom"}
                        value={draft.endDate}
                        onChange={(event) => setDraft({ ...draft, endDate: event.target.value })}
                        aria-invalid={invalidRange}
                        aria-describedby={invalidRange ? `${id}-date-error` : undefined}
                        className="feed-filter-date"
                      />
                    </label>
                  </div>
                  {draft.period === "custom" && invalidRange && (
                    <p
                      id={`${id}-date-error`}
                      role="alert"
                      className="anim-fade-soft mt-2 rounded-[10px] border px-3 py-2 text-[12.5px] font-medium"
                      style={{
                        backgroundColor: "var(--danger-bg)",
                        borderColor: "var(--danger-border)",
                        color: "var(--danger)",
                      }}
                    >
                      结束日期应等于或晚于开始日期。
                    </p>
                  )}
                </div>
              </div>
            </div>
          </fieldset>

          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl bg-[var(--subtle)] px-3 text-sm font-medium">
            仅显示官方资讯
            <input
              type="checkbox"
              checked={draft.onlyPrimary}
              onChange={(event) => setDraft({ ...draft, onlyPrimary: event.target.checked })}
              className="h-[18px] w-[18px] accent-[var(--brand)]"
            />
          </label>

          <footer className="flex gap-2 border-t border-[var(--border)] pt-4">
            <button
              type="button"
              onClick={() => setDraft(DEFAULT_FEED_FILTERS)}
              className="min-h-11 flex-1 rounded-full bg-[var(--subtle)] text-sm font-semibold text-[var(--text-2)] cursor-pointer transition-colors transition-transform hover:bg-[var(--subtle-focus)] active:scale-95"
            >
              重置
            </button>
            <button
              type="submit"
              disabled={draft.period === "custom" && invalidRange}
              className="min-h-11 flex-[2] rounded-full bg-[var(--chip-active-bg)] text-sm font-semibold text-[var(--chip-active-fg)] cursor-pointer transition-transform active:scale-[0.98] disabled:opacity-50"
            >
              应用筛选
            </button>
          </footer>
        </form>
      </dialog>
    </>
  );
}
