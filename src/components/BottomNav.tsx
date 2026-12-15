"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { NEWS_SAVE_POSITION_EVENT, NEWS_SCROLL_TOP_EVENT, readNewsPosition } from "@/lib/news-position";
import styles from "./BottomNav.module.css";

const NAV_ITEMS = [
  { href: "/", label: "新闻", key: "news" },
  { href: "/market", label: "走势", key: "market" },
  { href: "/ledger", label: "账本", key: "ledger" },
  { href: "/me", label: "我的", key: "me" },
] as const;

const NAV_PADDING = 4;
const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

function getRouteIndex(pathname: string): number {
  if (pathname.startsWith("/market") || pathname.startsWith("/instrument/")) return 1;
  if (pathname.startsWith("/ledger")) return 2;
  if (pathname.startsWith("/me")) return 3;
  return 0;
}

function NavIcon({
  tab,
}: {
  tab: (typeof NAV_ITEMS)[number]["key"];
}) {
  if (tab === "news") {
    return (
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M7.5 3.5h9a4 4 0 0 1 4 4v9a4 4 0 0 1-4 4h-9a4 4 0 0 1-4-4v-9a4 4 0 0 1 4-4Zm.45 3.65a1.15 1.15 0 0 0-1.15 1.15v2.7a1.15 1.15 0 0 0 1.15 1.15h2.3a1.15 1.15 0 0 0 1.15-1.15V8.3a1.15 1.15 0 0 0-1.15-1.15h-2.3Zm6.05.15a.9.9 0 0 0 0 1.8h2.4a.9.9 0 0 0 0-1.8H14Zm0 3a.9.9 0 0 0 0 1.8h2.4a.9.9 0 0 0 0-1.8H14Zm-6.25 4.25a.95.95 0 0 0 0 1.9h8.6a.95.95 0 0 0 0-1.9h-8.6Z"
        />
      </svg>
    );
  }
  if (tab === "market") {
    return (
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M3.7 11.9a1.05 1.05 0 0 0 1.3 1.6l4.55-3.8 3.6 2.75a1.1 1.1 0 0 0 1.45-.1l3.85-3.85.9.85a.65.65 0 0 0 1.1-.4l.05-3.75a.7.7 0 0 0-.7-.7l-3.75.05a.65.65 0 0 0-.4 1.1l.9.9-2.85 2.85-3.5-2.65a1.15 1.15 0 0 0-1.45.05L3.7 11.9Z" />
        <path d="M3.5 16.9c0-.5.22-.92.6-1.2l4.85-3.55a1.15 1.15 0 0 1 1.4.05l2.85 2.35a1.05 1.05 0 0 0 1.3-.05l4.95-3.95c.58-.46 1.05-.15 1.05.55v6.7A2.2 2.2 0 0 1 18.3 20H5.7a2.2 2.2 0 0 1-2.2-2.2v-.9Z" />
      </svg>
    );
  }
  if (tab === "ledger") {
    return (
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path fillRule="evenodd" d="M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm1 0.9v16.2h1.6V3.9H7Zm4 4a.9.9 0 0 1 .9-.9h5.2a.9.9 0 1 1 0 1.8h-5.2a.9.9 0 0 1-.9-.9Zm0 4a.9.9 0 0 1 .9-.9h3.4a.9.9 0 1 1 0 1.8h-3.4a.9.9 0 0 1-.9-.9Z" />
      </svg>
    );
  }
  return (
    <svg
      width="100%"
      height="100%"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <circle cx="12" cy="7.6" r="4.1" />
      <path d="M4.2 18.1c0-2.75 3.1-4.6 7.8-4.6s7.8 1.85 7.8 4.6v.3a2 2 0 0 1-2 2H6.2a2 2 0 0 1-2-2v-.3Z" />
    </svg>
  );
}

/**
 * 悬浮玻璃长胶囊底栏（336×60，图标在上、标签在下）：
 * - 轻密度半透明磨砂玻璃外圈 + 细亮高光边，紧靠底部并适配安全区
 * - 真实可中断弹簧物理（rAF Spring），连续点击中途切换会继承当前速度丝滑转向
 * - 滑行速度驱动轻微液态拉伸形变（Liquid Stretch）
 * - 支持直接按住并左右滑动（Scrubbing）+ 边缘橡皮筋回弹 + 键盘导航
 */
export function BottomNav() {
  const pathname = usePathname();
  if (pathname.startsWith("/news/") || pathname.startsWith("/me/")) {
    return null;
  }

  return <BottomNavTabs pathname={pathname} />;
}

function BottomNavTabs({ pathname }: { pathname: string }) {
  const router = useRouter();
  const routeIdx = getRouteIndex(pathname);
  const globalSearch = pathname === "/search";

  const [activeIdx, setActiveIdx] = useState(routeIdx);
  const [mounted, setMounted] = useState(false);
  const [isPressed, setIsPressed] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);

  const navRef = useRef<HTMLElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Spring physics state (in normalized slot units: 0..3)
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
    const txPercent = pos * 100;
    const speed = Math.abs(vel);
    // Subtle Apple liquid stretch along travel direction + gentle lift while pressing/scrubbing
    const stretchX = Math.min(speed * 0.018, 0.13);
    const squashY = Math.min(speed * 0.007, 0.045);
    const lift = lifted ? 1.045 : 1;
    const sx = (1 + stretchX) * lift;
    const sy = (1 - squashY) * lift;
    pill.style.transform = `translate3d(${txPercent.toFixed(3)}%, 0, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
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
    const s = springRef.current;
    s.target = routeIdx;
    if (!s.scrubbing && !s.lifted && Math.abs(s.pos - routeIdx) < 0.0008 && Math.abs(s.vel) < 0.002) {
      s.pos = routeIdx;
      s.vel = 0;
      applyPillTransform(routeIdx, 0, false);
      return;
    }
    runSpringLoop();
  }, [routeIdx, applyPillTransform, runSpringLoop]);

  // 预加载全部 4 个主 Tab 路由，弱网下也能显著缩短首次切换耗时
  useEffect(() => {
    for (const item of NAV_ITEMS) {
      router.prefetch(item.href);
    }
  }, [router]);

  // Place pill synchronously before first paint so returning from hidden routes never flashes at slot 0
  useIsomorphicLayoutEffect(() => {
    const s = springRef.current;
    applyPillTransform(s.pos, 0, s.lifted);
  }, [applyPillTransform]);

  // Entrance & cleanup
  useEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true));
    const s = springRef.current;
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(s.rafId);
      s.rafId = 0;
    };
  }, []);

  const lastPointerNavRef = useRef(0);

  const navigateToIndex = (idx: number) => {
    const clamped = Math.max(0, Math.min(NAV_ITEMS.length - 1, idx));
    setActiveIdx(clamped);
    springRef.current.target = clamped;
    runSpringLoop();

    const targetHref = NAV_ITEMS[clamped].href;
    if (pathname === "/" && targetHref === "/") {
      window.dispatchEvent(new Event(NEWS_SCROLL_TOP_EVENT));
    } else if (pathname !== targetHref) {
      if (pathname === "/") window.dispatchEvent(new Event(NEWS_SAVE_POSITION_EVENT));
      router.push(targetHref, { scroll: targetHref !== "/" || readNewsPosition() === null });
    }
  };

  const clientXToSlot = (clientX: number): number => {
    const nav = navRef.current;
    if (!nav) return activeIdx;
    const rect = nav.getBoundingClientRect();
    const innerLeft = rect.left + nav.clientLeft + NAV_PADDING;
    const innerWidth = Math.max(1, nav.clientWidth - NAV_PADDING * 2);
    const slotWidth = innerWidth / NAV_ITEMS.length;
    const innerX = clientX - innerLeft - slotWidth / 2;
    const raw = innerX / slotWidth;
    // Soft rubber-band resistance beyond [0, 3]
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
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors on browsers/inputs that reject pointer capture
    }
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
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    const wasScrubbing = dragMetaRef.current.moved;
    const finalIdx = Math.max(0, Math.min(NAV_ITEMS.length - 1, Math.round(clientXToSlot(e.clientX))));

    dragMetaRef.current.pointerId = -1;
    dragMetaRef.current.moved = false;
    setIsPressed(false);
    setIsScrubbing(false);
    springRef.current.scrubbing = false;
    springRef.current.lifted = false;

    if (cancelled && wasScrubbing) {
      setActiveIdx(routeIdx);
      springRef.current.target = routeIdx;
      runSpringLoop();
      return;
    }

    lastPointerNavRef.current = Date.now();
    navigateToIndex(finalIdx);
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      navigateToIndex(idx);
      return;
    }

    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") {
      nextIdx = (idx + 1) % NAV_ITEMS.length;
    } else if (e.key === "ArrowLeft") {
      nextIdx = (idx - 1 + NAV_ITEMS.length) % NAV_ITEMS.length;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = NAV_ITEMS.length - 1;
    }

    if (nextIdx !== null) {
      e.preventDefault();
      tabRefs.current[nextIdx]?.focus();
      navigateToIndex(nextIdx);
    }
  };

  return (
    <nav
      ref={navRef}
      role="tablist"
      aria-label="主导航"
      data-mounted={mounted ? "true" : "false"}
      data-scrubbing={isScrubbing ? "true" : "false"}
      data-portfolio-route={routeIdx === 1 || routeIdx === 2 ? "true" : undefined}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishPointer(e, false)}
      onPointerCancel={(e) => finishPointer(e, true)}
      className={styles.nav}
    >
      {/* Fluid Spring Soft Frosted Active Capsule */}
      <div
        ref={pillRef}
        data-nav-pill="true"
        hidden={globalSearch && !isScrubbing}
        data-pressed={isPressed ? "true" : "false"}
        aria-hidden="true"
        className={styles.pill}
      />

      {NAV_ITEMS.map((item, idx) => {
        const isActive = !globalSearch && idx === activeIdx;
        return (
          <button
            key={item.key}
            ref={(el) => {
              tabRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => {
              // 兜底点击事件：若某些移动端/触控板环境未触发 onPointerUp，仍保证 100% 切换成功
              if (Date.now() - lastPointerNavRef.current < 320) return;
              navigateToIndex(idx);
            }}
            onKeyDown={(e) => handleTabKeyDown(e, idx)}
            className={styles.tab}
          >
            <span className={styles.icon}>
              <NavIcon tab={item.key} />
            </span>
            <span className={styles.label}>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
