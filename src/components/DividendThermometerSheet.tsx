"use client";

import { useEffect, useRef, useState } from "react";
import { ValuationRows } from "./MacroOverview";
import { MarketPriceChart } from "@/components/MarketPriceChart";
import { useAppState } from "@/components/AppProviders";
import { useMarketPolling } from "@/components/useMarketPolling";
import { useSheetDragDismiss } from "@/components/useSheetDragDismiss";
import type { TrendPoint } from "@/lib/market-data";

export function DividendThermometerSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { marketColor, resolvedTheme } = useAppState();
  const [points, setPoints] = useState<TrendPoint[]>([]);
  const [rendered, setRendered] = useState(false);
  const [visible, setVisible] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const {
    handleProps,
    sheetTouchProps,
    sheetTransform,
    sheetTransition,
    backdropOpacity,
    backdropTransition,
  } = useSheetDragDismiss({ open, visible, onDismiss: onClose, scrollRef });

  useMarketPolling<{ points: TrendPoint[] }>(
    open ? "/api/market/series?board=sec-div&range=1m" : null,
    (data) => setPoints(data.points),
  );

  useEffect(() => {
    if (open) {
      prevFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setRendered(true);
      setScrolled(false);
      let innerFrame = 0;
      const frame = requestAnimationFrame(() => {
        innerFrame = requestAnimationFrame(() => {
          setVisible(true);
          closeButton.current?.focus({ preventScroll: true });
        });
      });
      return () => {
        cancelAnimationFrame(frame);
        cancelAnimationFrame(innerFrame);
      };
    }
    setVisible(false);
    const timer = window.setTimeout(() => {
      setRendered(false);
      prevFocusRef.current?.focus({ preventScroll: true });
      prevFocusRef.current = null;
    }, 380);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!rendered) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [rendered, onClose]);

  if (!rendered) return null;
  const upColor = marketColor === "global" ? "#16a34a" : "#dc2626";
  const downColor = marketColor === "global" ? "#dc2626" : "#16a34a";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="红利温度计"
      className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4"
    >
      <div
        onClick={onClose}
        aria-hidden="true"
        className="absolute inset-0 bg-black/35 backdrop-blur-[5px]"
        style={{
          opacity: backdropOpacity,
          transition: backdropTransition,
        }}
      />

      <section
        {...sheetTouchProps}
        onClick={(event) => event.stopPropagation()}
        className="relative z-10 w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden rounded-t-[24px] border-t border-[var(--border)] bg-[var(--surface)] shadow-2xl sm:rounded-[24px] sm:border"
        style={{
          transform: sheetTransform,
          transition: sheetTransition,
          willChange: "transform",
        }}
      >
        <div
          {...handleProps}
          className="relative z-20 shrink-0 flex justify-center pt-2.5 pb-1 touch-none cursor-grab active:cursor-grabbing"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0"
            style={{
              backgroundColor: "var(--surface)",
              opacity: scrolled ? 0 : 1,
              transition: "opacity 320ms var(--ease-apple)",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-0 right-0 top-0 z-0 h-[64px]"
            style={{
              background: "var(--sheet-veil)",
              opacity: scrolled ? 1 : 0,
              transition: "opacity 320ms var(--ease-apple)",
            }}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭红利温度计"
            className="relative z-10 px-6 py-1.5 rounded-full cursor-pointer"
          >
            <span className="block h-1 w-10 rounded-full bg-[var(--border-strong)]" />
          </button>
        </div>

        <div
          ref={scrollRef}
          onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 8)}
          className="flex-1 overflow-y-auto overscroll-contain space-y-3 px-4 pt-1 pb-[calc(18px+var(--safe-b))] sm:px-5 sm:pb-5"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="m-0 text-lg font-bold text-[var(--text)]">红利温度计</h2>
            <button
              ref={closeButton}
              type="button"
              onClick={onClose}
              aria-label="关闭红利温度计"
              className="inline-grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full border border-[var(--border)] bg-[var(--subtle)] text-[var(--text-2)] transition-colors transition-transform hover:bg-[var(--subtle-focus)] active:scale-95"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
          <ValuationRows dividendOnly />
          <h3 className="text-sm font-semibold">红利低波指数走势</h3>
          <MarketPriceChart
            name="红利低波指数"
            range="1m"
            points={points}
            prevClose={0}
            upColor={upColor}
            downColor={downColor}
            theme={resolvedTheme}
            timeZoneLabel="北京时间"
          />
        </div>
      </section>
    </div>
  );
}
