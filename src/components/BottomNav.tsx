"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

const NAV_ITEMS = [
  { href: "/", label: "新闻", key: "news" },
  { href: "/market", label: "走势", key: "market" },
  { href: "/saved", label: "收藏", key: "saved" },
  { href: "/me", label: "我的", key: "me" },
] as const;

const NAV_WIDTH = 332;
const NAV_PADDING = 4;
const SLOT_WIDTH = (NAV_WIDTH - NAV_PADDING * 2) / NAV_ITEMS.length;

function getRouteIndex(pathname: string): number {
  if (pathname.startsWith("/market")) return 1;
  if (pathname.startsWith("/saved")) return 2;
  if (pathname.startsWith("/me")) return 3;
  return 0;
}

function NavIcon({
  tab,
  active,
}: {
  tab: (typeof NAV_ITEMS)[number]["key"];
  active: boolean;
}) {
  const strokeWidth = active ? 2.1 : 1.8;
  if (tab === "news") {
    return (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <path d="M8 9h8M8 13h8M8 17h5" />
      </svg>
    );
  }
  if (tab === "market") {
    return (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 17l6-6 4 4 8-8" />
        <path d="M16 7h5v5" />
      </svg>
    );
  }
  if (tab === "saved") {
    return (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.18 : 0}
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M6 4h12v17l-6-4-6 4z" />
      </svg>
    );
  }
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="8" r="4" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </svg>
  );
}

/**
 * Apple Fluid Interface 风格悬浮胶囊底栏（270×52）：
 * - 真实可中断弹簧物理（rAF Spring），连续点击中途切换会继承当前速度丝滑转向
 * - 滑行速度驱动轻微液态拉伸形变（Liquid Stretch）
 * - 支持直接按住并左右滑动（Scrubbing）+ 边缘橡皮筋回弹
 */
export function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const routeIdx = getRouteIndex(pathname);

  const [activeIdx, setActiveIdx] = useState(routeIdx);
  const [mounted, setMounted] = useState(false);
  const [isPressed, setIsPressed] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);

  const navRef = useRef<HTMLElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);

  // Spring physics state (in normalized slot units: 0, 1, 2)
  const springRef = useRef({
    pos: routeIdx,
    vel: 0,
    target: routeIdx,
    rafId: 0,
    lastTime: 0,
    scrubbing: false,
    lifted: false,
  });

  const dragMetaRef = useRef({
    pointerId: -1,
    startX: 0,
    moved: false,
    hoverIdx: routeIdx,
  });

  const applyPillTransform = useCallback((pos: number, vel: number, lifted: boolean) => {
    const pill = pillRef.current;
    if (!pill) return;
    const tx = pos * SLOT_WIDTH;
    const speed = Math.abs(vel);
    // Subtle Apple liquid stretch along travel direction + gentle lift while pressing/scrubbing
    const stretchX = Math.min(speed * 0.018, 0.13);
    const squashY = Math.min(speed * 0.007, 0.045);
    const lift = lifted ? 1.045 : 1;
    const sx = (1 + stretchX) * lift;
    const sy = (1 - squashY) * lift;
    pill.style.transform = `translate3d(${tx.toFixed(2)}px, 0, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  }, []);

  const runSpringLoop = useCallback(() => {
    const s = springRef.current;
    if (s.rafId) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      s.pos = s.target;
      s.vel = 0;
      applyPillTransform(s.pos, 0, s.lifted);
      return;
    }

    s.lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min((now - s.lastTime) / 1000, 0.032);
      s.lastTime = now;

      // Apple-calibrated spring: fluid, smooth, barely perceptible organic settle
      const stiffness = s.scrubbing ? 420 : 250;
      const damping = s.scrubbing ? 32 : 25;

      const displacement = s.pos - s.target;
      const force = -stiffness * displacement - damping * s.vel;
      s.vel += force * dt;
      s.pos += s.vel * dt;

      applyPillTransform(s.pos, s.vel, s.lifted);

      if (!s.scrubbing && Math.abs(displacement) < 0.0008 && Math.abs(s.vel) < 0.002) {
        s.pos = s.target;
        s.vel = 0;
        applyPillTransform(s.pos, 0, s.lifted);
        s.rafId = 0;
        return;
      }

      s.rafId = requestAnimationFrame(step);
    };

    s.rafId = requestAnimationFrame(step);
  }, [applyPillTransform]);

  // Sync external route changes into spring target
  useEffect(() => {
    setActiveIdx(routeIdx);
    springRef.current.target = routeIdx;
    runSpringLoop();
  }, [routeIdx, runSpringLoop]);

  // Initial mount placement & entrance + cleanup
  useEffect(() => {
    applyPillTransform(springRef.current.pos, 0, false);
    const frame = requestAnimationFrame(() => setMounted(true));
    const s = springRef.current;
    return () => {
      cancelAnimationFrame(frame);
      if (s.rafId) cancelAnimationFrame(s.rafId);
    };
  }, [applyPillTransform]);

  if (pathname.startsWith("/news/") || pathname.startsWith("/me/")) {
    return null;
  }

  const navigateToIndex = (idx: number) => {
    const clamped = Math.max(0, Math.min(NAV_ITEMS.length - 1, idx));
    setActiveIdx(clamped);
    springRef.current.target = clamped;
    runSpringLoop();

    const targetHref = NAV_ITEMS[clamped].href;
    if (pathname !== targetHref) {
      router.push(targetHref);
    }
  };

  const clientXToSlot = (clientX: number): number => {
    const nav = navRef.current;
    if (!nav) return activeIdx;
    const rect = nav.getBoundingClientRect();
    const innerX = clientX - rect.left - NAV_PADDING - SLOT_WIDTH / 2;
    const raw = innerX / SLOT_WIDTH;
    // Soft rubber-band resistance beyond [0, 2]
    if (raw < 0) return raw * 0.22;
    if (raw > NAV_ITEMS.length - 1) return NAV_ITEMS.length - 1 + (raw - (NAV_ITEMS.length - 1)) * 0.22;
    return raw;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    dragMetaRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      moved: false,
      hoverIdx: activeIdx,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsPressed(true);
    springRef.current.lifted = true;
    runSpringLoop();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (dragMetaRef.current.pointerId !== e.pointerId) return;
    const dx = Math.abs(e.clientX - dragMetaRef.current.startX);
    if (!dragMetaRef.current.moved && dx > 6) {
      dragMetaRef.current.moved = true;
      setIsScrubbing(true);
      springRef.current.scrubbing = true;
    }
    if (!dragMetaRef.current.moved) return;

    const slot = clientXToSlot(e.clientX);
    springRef.current.target = slot;
    const nearest = Math.max(0, Math.min(NAV_ITEMS.length - 1, Math.round(slot)));
    if (nearest !== dragMetaRef.current.hoverIdx) {
      dragMetaRef.current.hoverIdx = nearest;
      setActiveIdx(nearest);
    }
    runSpringLoop();
  };

  const finishPointer = (e: React.PointerEvent<HTMLElement>, cancelled = false) => {
    if (dragMetaRef.current.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const wasScrubbing = dragMetaRef.current.moved;
    const finalIdx = wasScrubbing
      ? Math.max(0, Math.min(NAV_ITEMS.length - 1, Math.round(clientXToSlot(e.clientX))))
      : Math.max(0, Math.min(NAV_ITEMS.length - 1, Math.round(clientXToSlot(e.clientX))));

    dragMetaRef.current.pointerId = -1;
    dragMetaRef.current.moved = false;
    setIsPressed(false);
    setIsScrubbing(false);
    springRef.current.scrubbing = false;
    springRef.current.lifted = false;

    if (cancelled) {
      setActiveIdx(routeIdx);
      springRef.current.target = routeIdx;
      runSpringLoop();
      return;
    }

    navigateToIndex(finalIdx);
  };

  return (
    <nav
      ref={navRef}
      role="tablist"
      aria-label="主导航"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishPointer(e, false)}
      onPointerCancel={(e) => finishPointer(e, true)}
      className="fixed left-1/2 z-30 grid grid-cols-4 p-1 rounded-full border backdrop-blur-2xl select-none touch-none"
      style={{
        width: `${NAV_WIDTH}px`,
        height: "52px",
        bottom: "calc(14px + var(--safe-b))",
        backgroundColor: "var(--nav-bg)",
        borderColor: "var(--nav-border)",
        boxShadow: isScrubbing
          ? "0 12px 34px rgba(15, 23, 42, 0.16), 0 2px 6px rgba(15, 23, 42, 0.08)"
          : "var(--nav-shadow)",
        opacity: mounted ? 1 : 0,
        transform: `translate3d(-50%, ${mounted ? "0px" : "14px"}, 0) scale(${
          !mounted ? 0.96 : isScrubbing ? 1.025 : 1
        })`,
        transition:
          "opacity 480ms var(--ease-apple), transform 460ms var(--ease-apple), box-shadow 360ms var(--ease-apple)",
      }}
    >
      {/* Fluid Spring Soft-Blue Glass Capsule (borderless) */}
      <div
        ref={pillRef}
        aria-hidden="true"
        className="absolute top-1 left-1 h-11 rounded-full pointer-events-none"
        style={{
          width: `${SLOT_WIDTH}px`,
          backgroundColor: "var(--brand-soft)",
          boxShadow: isPressed ? "0 4px 14px rgba(23, 78, 166, 0.14)" : "none",
          transition: "box-shadow 260ms var(--ease-apple), background-color 240ms var(--ease-apple)",
          willChange: "transform",
        }}
      />

      {NAV_ITEMS.map((item, idx) => {
        const isActive = idx === activeIdx;
        return (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={isActive}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                navigateToIndex(idx);
              }
            }}
            className="relative z-10 h-11 rounded-full flex items-center justify-center gap-1 text-[12px] cursor-pointer"
            style={{
              color: isActive ? "var(--brand)" : "var(--muted)",
              fontWeight: isActive ? 600 : 500,
              transform: isActive ? "scale(1.03)" : "scale(1)",
              transition:
                "color 260ms var(--ease-apple), transform 380ms var(--ease-apple-spring)",
            }}
          >
            <NavIcon tab={item.key} active={isActive} />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
