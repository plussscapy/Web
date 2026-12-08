"use client";

import React, { useEffect, useState } from "react";

interface KeyPointsSummaryCardProps {
  articleId: string;
  keyPoints: string[];
}

export function KeyPointsSummaryCard({ articleId, keyPoints }: KeyPointsSummaryCardProps) {
  const [dismissed, setDismissed] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [charCount, setCharCount] = useState(0);

  const totalChars = keyPoints.reduce((sum, pt) => sum + pt.length, 0);

  useEffect(() => {
    setDismissed(false);
    setCollapsed(false);

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      setCharCount(totalChars);
      return;
    }

    setCharCount(0);
    let current = 0;
    const startDelay = window.setTimeout(() => {
      const interval = window.setInterval(() => {
        // Reveal 1-2 characters per tick for fluid real-time streaming rhythm
        current = Math.min(totalChars, current + 2);
        setCharCount(current);
        if (current >= totalChars) {
          window.clearInterval(interval);
        }
      }, 28);

      cleanupInterval = () => window.clearInterval(interval);
    }, 220);

    let cleanupInterval: (() => void) | undefined;

    return () => {
      window.clearTimeout(startDelay);
      cleanupInterval?.();
    };
  }, [articleId, totalChars]);

  const handleClose = () => {
    setCollapsed(true);
    window.setTimeout(() => setDismissed(true), 360);
  };

  if (dismissed || keyPoints.length === 0) return null;

  const isTyping = charCount < totalChars;

  // Slice bullets progressively according to charCount
  let remaining = charCount;
  const visibleBullets: { text: string; active: boolean }[] = [];
  for (let i = 0; i < keyPoints.length; i++) {
    const full = keyPoints[i];
    if (remaining <= 0) {
      if (i === 0 && isTyping) {
        visibleBullets.push({ text: "", active: true });
      }
      break;
    }
    const slice = full.slice(0, remaining);
    const isCurrentBullet = isTyping && remaining <= full.length;
    visibleBullets.push({ text: slice, active: isCurrentBullet });
    remaining -= full.length;
  }

  return (
    <section
      aria-label="核心要点速览"
      data-summary-card="true"
      className="overflow-hidden"
      style={{
        maxHeight: collapsed ? "0px" : "420px",
        opacity: collapsed ? 0 : 1,
        marginTop: collapsed ? "0px" : "16px",
        marginBottom: collapsed ? "0px" : "16px",
        transition:
          "max-height 360ms var(--ease-apple), opacity 280ms var(--ease-apple), margin 360ms var(--ease-apple)",
      }}
    >
      <div
        className="rounded-[12px] border p-3.5"
        style={{
          backgroundColor: "var(--bg)",
          borderColor: "var(--border)",
        }}
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: "var(--brand)" }}>
              <span
                className={`w-1.5 h-1.5 rounded-full ${isTyping ? "anim-live-dot" : ""}`}
                style={{ backgroundColor: "var(--brand)" }}
                aria-hidden="true"
              />
              核心要点速览
            </span>
            <span
              className="text-[11px] transition-opacity duration-300"
              style={{ color: "var(--muted)" }}
            >
              {isTyping ? "正在实时总结…" : "总结完成"}
            </span>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="关闭要点速览"
            className="w-7 h-7 -mr-1 -my-1 rounded-full grid place-items-center shrink-0 transition-all duration-200 active:scale-90 hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: "var(--muted)" }}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <ul
          className="m-0 pl-4 space-y-1.5 text-[13.5px] leading-[21px] min-h-[24px]"
          style={{ color: "var(--text-2)" }}
        >
          {visibleBullets.map((item, index) => (
            <li key={index}>
              <span>{item.text}</span>
              {item.active && (
                <span
                  aria-hidden="true"
                  className="inline-block w-[2px] h-[14px] ml-0.5 align-[-2px] rounded-full animate-pulse"
                  style={{ backgroundColor: "var(--brand)" }}
                />
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
