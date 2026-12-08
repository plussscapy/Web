"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useAppState } from "./AppProviders";

interface DetailClientBarProps {
  articleId: string;
}

export function DetailClientBar({ articleId }: DetailClientBarProps) {
  const router = useRouter();
  const { isBookmarked, toggleBookmark } = useAppState();
  const saved = isBookmarked(articleId);

  return (
    <header
      className="sticky top-0 z-20 border-b backdrop-blur-md"
      style={{
        backgroundColor: "var(--topbar)",
        borderColor: "var(--border)",
      }}
    >
      <div className="app-shell h-12 lg:h-14 flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            if (window.history.length > 1) {
              router.back();
            } else {
              router.push("/");
            }
          }}
          aria-label="返回上一页"
          className="h-11 px-2 -ml-2 rounded-full inline-flex items-center gap-1 text-[14px] font-medium"
          style={{ color: "var(--text-2)" }}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m15 18-6-6 6-6" />
          </svg>
          <span>返回</span>
        </button>

        <button
          type="button"
          aria-pressed={saved}
          onClick={() => toggleBookmark(articleId)}
          className="min-h-[44px] px-3.5 rounded-full inline-flex items-center gap-1.5 text-[13px] font-semibold transition-colors"
          style={{
            backgroundColor: saved ? "var(--brand-soft)" : "var(--subtle)",
            color: saved ? "var(--brand)" : "var(--text-2)",
          }}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill={saved ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 4h12v17l-6-4-6 4z" />
          </svg>
          <span>{saved ? "已收藏" : "收藏"}</span>
        </button>
      </div>
    </header>
  );
}
