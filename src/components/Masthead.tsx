"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SITE_CONFIG } from "@/lib/site-config";
import { useAppState } from "./AppProviders";

interface MastheadProps {
  initialQuery?: string;
  defaultExpanded?: boolean;
}

export function Masthead({ initialQuery = "", defaultExpanded = false }: MastheadProps) {
  const router = useRouter();
  const { resolvedTheme, toggleTheme } = useAppState();
  const [expanded, setExpanded] = useState(defaultExpanded || Boolean(initialQuery));
  const [query, setQuery] = useState(initialQuery);
  const [scrolled, setScrolled] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setQuery(initialQuery);
    if (initialQuery) setExpanded(true);
  }, [initialQuery]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const openSearch = () => {
    setExpanded(true);
    window.setTimeout(() => inputRef.current?.focus(), 180);
  };

  const handleCloseOrClear = () => {
    if (query.trim()) {
      setQuery("");
      inputRef.current?.focus();
      return;
    }
    inputRef.current?.blur();
    setExpanded(false);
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
    <header className="sticky top-0 z-20">
      {/* Unscrolled base background matching page canvas seamlessly */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          backgroundColor: "var(--bg)",
          opacity: scrolled ? 0 : 1,
          transition: "opacity 420ms var(--ease-apple)",
        }}
      />

      {/* Single continuous scrolled gradient covering header + soft veil below (zero seam) */}
      <div
        aria-hidden="true"
        data-topbar-veil="true"
        className="pointer-events-none absolute left-0 right-0 top-0 z-0 h-[88px] lg:hidden"
        style={{
          background: "var(--topbar-veil-mobile)",
          opacity: scrolled ? 1 : 0,
          transition: "opacity 440ms var(--ease-apple)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none hidden lg:block absolute left-0 right-0 top-0 z-0 h-[96px]"
        style={{
          background: "var(--topbar-veil-desktop)",
          opacity: scrolled ? 1 : 0,
          transition: "opacity 440ms var(--ease-apple)",
        }}
      />

      {/* gap-[24px]: guarantees expanded search bar always keeps >= 24px distance from the title */}
      <div className="app-shell relative z-10 flex h-12 lg:h-14 items-center justify-between gap-[24px]">
        <Link
          href="/"
          className="flex items-center shrink-0 min-w-0 focus-visible:outline-none active:scale-[0.97] transition-transform duration-200"
          aria-label={`${SITE_CONFIG.name} 首页`}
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
            className={`text-[10.5px] leading-[14px] font-semibold tracking-[0.06em] rounded shrink-0 overflow-hidden whitespace-nowrap max-[359px]:hidden ${
              expanded
                ? "max-lg:max-w-0 max-lg:opacity-0 max-lg:px-0 max-lg:ml-0 lg:max-w-[80px] lg:opacity-100 lg:px-1.5 lg:ml-2"
                : "max-w-[80px] opacity-100 px-1.5 ml-2"
            } py-0.5`}
            style={{
              backgroundColor: "var(--subtle)",
              color: "var(--muted)",
              transition:
                "max-width 440ms var(--ease-apple), opacity 340ms var(--ease-apple), padding 440ms var(--ease-apple), margin 440ms var(--ease-apple)",
            }}
          >
            {SITE_CONFIG.badge}
          </span>
        </Link>

        {/* Right slot: zero-jump smooth overlay expand/collapse on mobile, permanent pill on desktop */}
        <div className="flex-1 min-w-0 relative flex items-center justify-end h-10 lg:gap-1.5">
          {/* Expanding borderless search pill */}
          <form
            onSubmit={handleSubmit}
            role="search"
            aria-label="搜索股市资讯"
            className={`max-lg:absolute max-lg:right-0 max-lg:top-1/2 max-lg:-translate-y-1/2 flex items-center min-w-0 overflow-hidden rounded-full ${
              expanded
                ? "w-full max-w-[360px] opacity-100 pointer-events-auto"
                : "w-9 max-w-[36px] opacity-0 pointer-events-none lg:w-full lg:max-w-[320px] lg:opacity-100 lg:pointer-events-auto"
            }`}
            style={{
              transition:
                "max-width 480ms var(--ease-apple), width 480ms var(--ease-apple), opacity 340ms var(--ease-apple)",
            }}
          >
            <div
              className="flex items-center w-full min-w-0 h-9 pl-2.5 pr-1 rounded-full transition-colors duration-300"
              style={{
                backgroundColor: "var(--subtle)",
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
                type="search"
                tabIndex={expanded ? 0 : -1}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    inputRef.current?.blur();
                    setExpanded(false);
                  }
                }}
                placeholder="搜索 A股、美股、研报、政策"
                className="w-full min-w-0 h-full bg-transparent border-0 outline-none focus-visible:outline-none text-[16px] leading-[24px] placeholder:text-[13.5px] placeholder:text-[var(--muted)]"
                style={{ color: "var(--text)", caretColor: "var(--brand)" }}
              />
              <button
                type="button"
                onClick={handleCloseOrClear}
                aria-label={query ? "清空搜索词" : "收起搜索框"}
                className={`w-8 h-8 rounded-full grid place-items-center shrink-0 transition-transform duration-200 active:scale-90 ${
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
            </div>
          </form>

          {/* Default icon controls: stay mounted & fade smoothly to avoid layout jump on collapse */}
          <div
            className={`flex items-center shrink-0 ${
              expanded
                ? "max-lg:opacity-0 max-lg:scale-90 max-lg:pointer-events-none"
                : "opacity-100 scale-100 pointer-events-auto"
            }`}
            style={{
              transition: "opacity 320ms var(--ease-apple), transform 420ms var(--ease-apple)",
            }}
          >
            <button
              type="button"
              onClick={openSearch}
              aria-label="展开搜索框"
              className="lg:hidden w-11 h-11 rounded-full grid place-items-center shrink-0 transition-transform duration-200 active:scale-90"
              style={{ color: "var(--text-2)" }}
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
              className="w-11 h-11 -mr-1.5 rounded-full grid place-items-center shrink-0 transition-transform duration-200 active:scale-90"
              style={{ color: "var(--text-2)" }}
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
      </div>
    </header>
  );
}
