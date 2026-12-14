"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SITE_CONFIG } from "@/lib/site-config";
import { useAppState } from "./AppProviders";
import { FloatingMastheadShell } from "./FloatingMastheadShell";

interface MastheadProps {
  initialQuery?: string;
  defaultExpanded?: boolean;
}

export function Masthead({ initialQuery = "", defaultExpanded = false }: MastheadProps) {
  const router = useRouter();
  const { resolvedTheme, toggleTheme } = useAppState();
  const [expanded, setExpanded] = useState(defaultExpanded || Boolean(initialQuery));
  const [query, setQuery] = useState(initialQuery);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setQuery(initialQuery);
    if (initialQuery) setExpanded(true);
  }, [initialQuery]);

  const openSearch = () => {
    setExpanded(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const collapseSearch = (restoreFocus = false) => {
    inputRef.current?.blur();
    setExpanded(false);
    if (restoreFocus && window.matchMedia("(max-width: 1023px)").matches) {
      requestAnimationFrame(() => searchTriggerRef.current?.focus());
    }
  };

  const handleCloseOrClear = () => {
    if (query.trim()) {
      setQuery("");
      inputRef.current?.focus();
      return;
    }
    collapseSearch(true);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      router.push("/");
      setExpanded(false);
      return;
    }
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  return (
    <FloatingMastheadShell
      frameClassName="relative flex items-center justify-between gap-3 sm:gap-5"
    >
      <Link
        href="/"
        className="floating-masthead-brand flex items-center shrink-0 min-w-0 py-1 rounded-lg active:scale-[0.97] transition-transform duration-200"
        aria-label={`${SITE_CONFIG.name} ${SITE_CONFIG.englishName} 首页`}
      >
        <span
          className="w-[3px] h-4 mr-2 rounded-sm shrink-0"
          style={{ backgroundColor: "var(--accent)" }}
          aria-hidden="true"
        />
        <span
          className="text-[19px] max-[359px]:text-[17.5px] leading-6 font-bold tracking-[-0.02em] whitespace-nowrap"
          style={{ color: "var(--text)" }}
        >
          {SITE_CONFIG.name}
        </span>
        <span
          className={`mt-[2px] text-[11px] max-[359px]:text-[10px] leading-4 font-semibold tracking-[0.12em] uppercase shrink-0 overflow-hidden whitespace-nowrap ${
            expanded
              ? "max-sm:max-w-0 max-sm:opacity-0 max-sm:ml-0 sm:max-w-[130px] sm:opacity-100 sm:ml-2"
              : "max-w-[130px] opacity-100 ml-2 max-[359px]:ml-1.5"
          }`}
          style={{
            color: "var(--muted)",
            transition:
              "max-width 440ms var(--ease-apple), opacity 340ms var(--ease-apple), margin-left 440ms var(--ease-apple)",
          }}
        >
          {SITE_CONFIG.englishName}
        </span>
      </Link>

      {/* Right slot: independent translucent glass search pill & circular glass action buttons */}
      <div className="flex-1 min-w-0 relative flex items-center justify-end h-11 lg:gap-2.5">
        {/* Expanding translucent glass search pill */}
        <form
          onSubmit={handleSubmit}
          role="search"
          aria-label={`搜索${SITE_CONFIG.name}`}
          className={`floating-masthead-pill max-lg:absolute max-lg:right-0 max-lg:top-1/2 max-lg:-translate-y-1/2 flex items-center min-w-0 h-10 lg:h-11 pl-3 pr-1 overflow-hidden rounded-full focus-within:ring-2 focus-within:ring-[var(--brand-ring)] ${
            expanded
              ? "w-full max-w-[360px] opacity-100 pointer-events-auto visible"
              : "w-10 max-w-[40px] opacity-0 pointer-events-none max-lg:invisible lg:w-full lg:max-w-[320px] lg:opacity-100 lg:pointer-events-auto lg:visible"
          }`}
          style={{
            transition:
              "max-width 480ms var(--ease-apple), width 480ms var(--ease-apple), opacity 340ms var(--ease-apple), background-color 220ms var(--ease-apple), box-shadow 260ms var(--ease-apple)",
          }}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="shrink-0 mr-1.5"
            style={{ color: "var(--muted)" }}
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            ref={inputRef}
            type="search" maxLength={80} aria-label="全局搜索"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                collapseSearch(true);
              }
            }}
            placeholder="搜索新闻、基金、股票、课程"
            className="w-full min-w-0 h-full bg-transparent border-0 outline-none focus-visible:outline-none text-[16px] leading-[24px] placeholder:text-[13.5px] placeholder:text-[var(--muted)]"
            style={{ color: "var(--text)", caretColor: "var(--brand)" }}
          />
          <button
            type="button"
            onClick={handleCloseOrClear}
            aria-label={query ? "清空搜索词" : "收起搜索框"}
            className={`w-8 h-8 rounded-full grid place-items-center shrink-0 cursor-pointer transition-transform duration-200 active:scale-90 ${
              !query ? "lg:hidden" : ""
            }`}
            style={{ color: "var(--muted)" }}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </form>

        {/* Independent circular translucent glass icon buttons */}
        <div
          className={`flex items-center gap-2 shrink-0 ${
            expanded
              ? "max-lg:opacity-0 max-lg:scale-90 max-lg:pointer-events-none max-lg:invisible"
              : "opacity-100 scale-100 pointer-events-auto visible"
          }`}
          style={{
            transition: "opacity 320ms var(--ease-apple), transform 420ms var(--ease-apple)",
          }}
        >
          <button
            ref={searchTriggerRef}
            type="button"
            onClick={openSearch}
            aria-label="展开全局搜索"
            className="lg:hidden w-11 h-11 rounded-full grid place-items-center shrink-0 cursor-pointer floating-masthead-btn"
          >
            <svg
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={resolvedTheme === "light" ? "切换到深空暗境模式" : "切换到明亮编辑部模式"}
            title={resolvedTheme === "light" ? "切换深空暗境" : "切换明亮编辑部"}
            className="w-11 h-11 rounded-full grid place-items-center shrink-0 cursor-pointer floating-masthead-btn"
          >
            <span
              className="inline-flex"
              style={{
                transform: resolvedTheme === "dark" ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 480ms var(--ease-apple-spring)",
              }}
            >
              {resolvedTheme === "light" ? (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z" />
                </svg>
              ) : (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                </svg>
              )}
            </span>
          </button>
        </div>
      </div>
    </FloatingMastheadShell>
  );
}
