"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useAppState } from "./AppProviders";
import { FloatingMastheadShell } from "./FloatingMastheadShell";

interface DetailClientBarProps {
  articleId: string;
}

export function DetailClientBar({ articleId }: DetailClientBarProps) {
  const router = useRouter();
  const { isBookmarked, toggleBookmark, recordRead, authStatus } = useAppState();
  const recorded = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (authStatus === "loading" || recorded.current === articleId) return;
    recorded.current = articleId;
    recordRead(articleId);
  }, [articleId, authStatus, recordRead]);
  const saved = isBookmarked(articleId);

  return (
    <FloatingMastheadShell
      surface="surface"
      frameClassName="flex items-center justify-between gap-3"
    >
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
        className="w-11 h-11 rounded-full grid place-items-center cursor-pointer floating-masthead-btn"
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
          aria-hidden="true"
        >
          <path d="m15 18-6-6 6-6" />
        </svg>
      </button>

      <button
        type="button"
        aria-pressed={saved}
        data-active={saved ? "true" : "false"}
        onClick={() => toggleBookmark(articleId)}
        className="min-h-[44px] px-3.5 rounded-full inline-flex items-center gap-1.5 text-[13px] font-semibold cursor-pointer floating-masthead-btn"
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
          aria-hidden="true"
        >
          <path d="M6 4h12v17l-6-4-6 4z" />
        </svg>
        <span>{saved ? "已收藏" : "收藏"}</span>
      </button>
    </FloatingMastheadShell>
  );
}
