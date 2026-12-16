"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  getMicroTipLessons,
  lessonHref,
  type MicroTipContext,
} from "@/lib/stock-basics/context-links";
import s from "./StockBasicsMicroTip.module.css";

const STORAGE_KEY = "stock-news:micro-tips-dismissed";

function readDismissed(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((v): v is string => typeof v === "string"))
      : new Set();
  } catch {
    return new Set();
  }
}

function saveDismissed(next: Set<string>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]));
  } catch {
    // Ignore storage errors in private browsing.
  }
}

interface StockBasicsMicroTipProps {
  context: MicroTipContext;
  className?: string;
}

export function StockBasicsMicroTip({ context, className }: StockBasicsMicroTipProps) {
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    const set = readDismissed();
    setDismissed(set.has(context) || set.has("*"));
  }, [context]);

  const { eyebrow, lessons } = getMicroTipLessons(context);
  if (dismissed || lessons.length === 0) return null;

  const handleDismiss = () => {
    const next = readDismissed();
    next.add(context);
    saveDismissed(next);
    setDismissed(true);
  };

  return (
    <aside
      aria-label={eyebrow}
      className={`${s.strip} ${className ?? ""} anim-fade-soft`}
    >
      <div className={s.main}>
        <span className={s.eyebrow}>
          <svg
            width="11"
            height="11"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
            <path d="M12 17h.01" />
          </svg>
          {eyebrow}
        </span>
        <div className={s.links}>
          {lessons.map((lesson, idx) => (
            <React.Fragment key={lesson.slug}>
              {idx > 0 && (
                <span className={s.sep} aria-hidden="true">
                  /
                </span>
              )}
              <Link href={lessonHref(lesson.slug)} className={s.lessonLink}>
                <span>《{lesson.title}》</span>
              </Link>
            </React.Fragment>
          ))}
        </div>
      </div>
      <button
        type="button"
        className={s.dismissBtn}
        onClick={handleDismiss}
        aria-label="不再提示此微课堂"
        title="不再提示"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="m7 7 10 10M17 7 7 17" />
        </svg>
      </button>
    </aside>
  );
}
