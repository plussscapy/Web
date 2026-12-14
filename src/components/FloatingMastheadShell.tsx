"use client";

import React, { useEffect, useLayoutEffect, useRef } from "react";

interface FloatingMastheadShellProps {
  children: React.ReactNode;
  className?: string;
  shellClassName?: string;
  frameClassName?: string;
  surface?: "bg" | "surface";
  scrolled?: boolean;
  trackScroll?: boolean;
}

const SCROLL_FADE_DISTANCE = 36;
const SCROLLED_THRESHOLD = 4;
const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * Unified borderless floating masthead container:
 * - Sticky transparent top chrome with safe-area-inset-top & responsive horizontal gutters
 * - Completely open on initial load; smoothly ramps a multi-stop eased page-color veil over scroll via rAF + CSS variable (zero React re-renders)
 * - Independent translucent frosted-glass action controls float over the open canvas
 */
export function FloatingMastheadShell({
  children,
  className = "",
  shellClassName = "",
  frameClassName = "",
  surface = "bg",
  scrolled: controlledScrolled,
  trackScroll = true,
}: FloatingMastheadShellProps) {
  const headerRef = useRef<HTMLElement>(null);
  const isControlled = controlledScrolled !== undefined;

  useIsomorphicLayoutEffect(() => {
    const header = headerRef.current;
    if (!header) return;

    if (isControlled) {
      const progress = controlledScrolled ? "1" : "0";
      header.style.setProperty("--masthead-scroll-progress", progress);
      header.dataset.scrolled = controlledScrolled ? "true" : "false";
      return;
    }

    if (!trackScroll) {
      header.style.setProperty("--masthead-scroll-progress", "0");
      header.dataset.scrolled = "false";
      return;
    }

    let rafId = 0;
    let lastProgress = -1;
    let lastScrolled: boolean | null = null;

    const applyScrollProgress = () => {
      rafId = 0;
      const y = Math.max(0, window.scrollY || 0);
      const raw = Math.min(1, y / SCROLL_FADE_DISTANCE);
      // Smoothstep easing for continuous, jump-free veil ramp
      const eased = raw * raw * (3 - 2 * raw);
      const rounded = Math.round(eased * 1000) / 1000;
      const scrolled = y > SCROLLED_THRESHOLD;

      if (rounded !== lastProgress) {
        lastProgress = rounded;
        header.style.setProperty("--masthead-scroll-progress", String(rounded));
      }
      if (scrolled !== lastScrolled) {
        lastScrolled = scrolled;
        header.dataset.scrolled = scrolled ? "true" : "false";
      }
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(applyScrollProgress);
    };

    applyScrollProgress();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isControlled, controlledScrolled, trackScroll]);

  const surfaceClass = surface === "surface" ? "floating-masthead--surface" : "";
  const controlledStyle = isControlled
    ? ({
        "--masthead-scroll-progress": controlledScrolled ? "1" : "0",
      } as React.CSSProperties)
    : undefined;

  return (
    <header
      ref={headerRef}
      data-floating-masthead="true"
      data-scrolled={isControlled ? (controlledScrolled ? "true" : "false") : undefined}
      style={controlledStyle}
      className={`floating-masthead ${surfaceClass} ${className}`.trim()}
    >
      <div
        aria-hidden="true"
        data-floating-masthead-backdrop="true"
        className="floating-masthead-backdrop"
      />
      <div className={`floating-masthead-shell ${shellClassName}`.trim()}>
        <div className={`floating-masthead-frame ${frameClassName}`.trim()}>
          {children}
        </div>
      </div>
    </header>
  );
}
