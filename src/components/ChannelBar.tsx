"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { SITE_CONFIG, type Channel } from "@/lib/site-config";

interface ChannelBarProps {
  activeChannel: Channel;
  onSelect: (channel: Channel) => void;
  onlyPrimary: boolean;
  onTogglePrimary: () => void;
}

export function ChannelBar({
  activeChannel,
  onSelect,
  onlyPrimary,
  onTogglePrimary,
}: ChannelBarProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const pillRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const measureActive = useCallback(
    (scrollIntoView: boolean) => {
      const track = trackRef.current;
      const activePill = pillRefs.current[activeChannel];
      if (!track || !activePill) return;

      const trackRect = track.getBoundingClientRect();
      const pillRect = activePill.getBoundingClientRect();
      const left = pillRect.left - trackRect.left + track.scrollLeft;
      const width = pillRect.width;

      setIndicator({ left, width, ready: true });

      if (scrollIntoView) {
        activePill.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
      }
    },
    [activeChannel]
  );

  useEffect(() => {
    measureActive(false);
    const onResize = () => measureActive(false);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [measureActive]);

  return (
    <nav aria-label="股市资讯频道筛选" className="-my-1.5 flex items-center gap-2">
      <div
        ref={trackRef}
        className="relative flex-1 min-w-0 h-11 flex items-center gap-1.5 overflow-x-auto no-scrollbar isolate"
      >
        {/* Spring-gliding active channel pill (z-10: always above z-0 gray backgrounds, strictly below z-20 labels) */}
        {indicator.ready && (
          <div
            aria-hidden="true"
            className="absolute top-1/2 left-0 h-[30px] rounded-full pointer-events-none z-10"
            style={{
              width: `${indicator.width}px`,
              transform: `translate3d(${indicator.left}px, -50%, 0)`,
              backgroundColor: "var(--chip-active-bg)",
              transition:
                "transform 480ms var(--ease-apple-spring), width 440ms var(--ease-apple-spring), background-color 240ms var(--ease-apple)",
            }}
          />
        )}

        {SITE_CONFIG.channels.map((channel) => {
          const isActive = channel === activeChannel;
          return (
            /* Important: no transform/z-index on <button> so it never creates a stacking context trapping z-20 text under the z-10 pill */
            <button
              key={channel}
              type="button"
              aria-pressed={isActive}
              onClick={() => {
                onSelect(channel);
                requestAnimationFrame(() => {
                  pillRefs.current[channel]?.scrollIntoView({
                    inline: "center",
                    block: "nearest",
                    behavior: "smooth",
                  });
                });
              }}
              className="min-h-[44px] inline-flex items-center shrink-0 cursor-pointer"
            >
              <span
                ref={(el) => {
                  pillRefs.current[channel] = el;
                }}
                className="relative h-[30px] px-3 rounded-full inline-flex items-center text-[13px] leading-[18px] whitespace-nowrap"
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full z-0"
                  style={{
                    backgroundColor:
                      !indicator.ready && isActive ? "var(--chip-active-bg)" : "var(--subtle)",
                  }}
                />
                <span
                  className="relative z-20 transition-colors duration-200"
                  style={{
                    color: isActive ? "var(--chip-active-fg)" : "var(--text-2)",
                    fontWeight: isActive ? 600 : 500,
                  }}
                >
                  {channel}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Pinned 1-tap Official Source Only filter */}
      <button
        type="button"
        aria-pressed={onlyPrimary}
        onClick={onTogglePrimary}
        className="shrink-0 min-h-[44px] inline-flex items-center active:scale-95 transition-transform duration-150"
        title="仅展示交易所、监管机构及公司官方披露"
      >
        <span
          className="h-[30px] px-2.5 rounded-full inline-flex items-center gap-1 text-[12px] font-semibold whitespace-nowrap transition-colors duration-200"
          style={{
            backgroundColor: onlyPrimary ? "var(--brand-soft)" : "var(--surface)",
            color: onlyPrimary ? "var(--brand)" : "var(--muted)",
            border: "1px solid",
            borderColor: onlyPrimary ? "var(--brand-ring)" : "var(--border)",
          }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: onlyPrimary ? "var(--brand)" : "var(--muted)" }}
            aria-hidden="true"
          />
          <span>仅官方</span>
        </span>
      </button>
    </nav>
  );
}
