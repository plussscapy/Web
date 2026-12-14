"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from "react";

interface UseSheetDragDismissOptions {
  open: boolean;
  rendered: boolean;
  visible: boolean;
  onDismiss: () => void;
  sheetRef: RefObject<HTMLElement | null>;
  backdropRef: RefObject<HTMLElement | null>;
  scrollRef?: RefObject<HTMLElement | null>;
}

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

const DRAG_THRESHOLD = 4;
const TOUCH_THRESHOLD = 6;
const DISMISS_DISTANCE = 100;
const DISMISS_MIN_DISTANCE = 28;
const DISMISS_VELOCITY = 0.55;

function applyRubberBand(rawDy: number): number {
  return rawDy < 0 ? -Math.min(Math.abs(rawDy) * 0.16, 20) : rawDy;
}

/**
 * Zero-rerender, vsync-coalesced Apple-calibrated bottom-sheet gesture physics:
 * - Mutates GPU transform & backdrop opacity directly on DOM refs via rAF (zero React re-renders during drag)
 * - Strict mutual exclusion between handle Pointer drag and body Touch pull-down (no double-firing)
 * - Dead-zone origin compensation (starts smoothly from 0px without an initial jump)
 * - Suppresses accidental handle button clicks after dragging via onClickCapture
 * - Smooth rubber-band resistance upward, velocity/distance dismiss, and seamless open/close handoff
 */
export function useSheetDragDismiss({
  open,
  rendered,
  visible,
  onDismiss,
  sheetRef,
  backdropRef,
  scrollRef,
}: UseSheetDragDismissOptions) {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const draggingRef = useRef(false);
  const dismissingRef = useRef(false);
  const currentYRef = useRef(0);
  const pendingYRef = useRef(0);
  const rafIdRef = useRef(0);
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);

  const pointerRef = useRef({
    pointerId: -1,
    startY: 0,
    dragOriginY: 0,
    lastY: 0,
    lastTime: 0,
    velocity: 0,
    moved: false,
  });

  const touchRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    dragOriginY: 0,
    lastY: 0,
    lastTime: 0,
    velocity: 0,
    axis: "none" as "none" | "x" | "y",
  });

  const cancelPendingFrame = useCallback(() => {
    if (rafIdRef.current) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = 0;
    }
  }, []);

  const commitFrame = useCallback(
    (y: number) => {
      currentYRef.current = y;
      const sheet = sheetRef.current;
      const backdrop = backdropRef.current;
      if (sheet) {
        sheet.style.transition = "none";
        sheet.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
      }
      if (backdrop) {
        backdrop.style.transition = "none";
        backdrop.style.opacity = String(Math.max(0.14, 1 - Math.max(0, y) / 480));
      }
    },
    [sheetRef, backdropRef],
  );

  const scheduleFrame = useCallback(
    (y: number) => {
      pendingYRef.current = y;
      if (rafIdRef.current) return;
      rafIdRef.current = requestAnimationFrame(() => {
        rafIdRef.current = 0;
        if (!draggingRef.current) return;
        commitFrame(pendingYRef.current);
      });
    },
    [commitFrame],
  );

  const snapBack = useCallback(() => {
    cancelPendingFrame();
    currentYRef.current = 0;
    pendingYRef.current = 0;
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (sheet) {
      sheet.style.transition = "transform 340ms var(--ease-apple-spring)";
      sheet.style.transform = "translate3d(0, 0, 0)";
    }
    if (backdrop) {
      backdrop.style.transition = "opacity 280ms var(--ease-apple)";
      backdrop.style.opacity = "1";
    }
  }, [cancelPendingFrame, sheetRef, backdropRef]);

  const animateDismiss = useCallback(() => {
    cancelPendingFrame();
    dismissingRef.current = true;
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (sheet) {
      sheet.style.transition = "transform 260ms var(--ease-apple-exit)";
      sheet.style.transform = "translate3d(0, 100%, 0)";
    }
    if (backdrop) {
      backdrop.style.transition = "opacity 240ms var(--ease-apple-exit)";
      backdrop.style.opacity = "0";
    }
    onDismissRef.current();
  }, [cancelPendingFrame, sheetRef, backdropRef]);

  // Synchronize open/close visibility transitions on DOM refs from first mounted paint
  useIsomorphicLayoutEffect(() => {
    if (!rendered || draggingRef.current) return;
    cancelPendingFrame();
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (visible) {
      if (!open || dismissingRef.current) return;
      currentYRef.current = 0;
      pendingYRef.current = 0;
      if (sheet) {
        sheet.style.transition = "transform 420ms var(--ease-apple-sheet)";
        sheet.style.transform = "translate3d(0, 0, 0)";
      }
      if (backdrop) {
        backdrop.style.transition = "opacity 360ms var(--ease-apple-sheet)";
        backdrop.style.opacity = "1";
      }
    } else if (open) {
      // Initial mounted frame before opening rAF: place offscreen with no transition
      dismissingRef.current = false;
      currentYRef.current = 0;
      pendingYRef.current = 0;
      if (sheet) {
        sheet.style.transition = "none";
        sheet.style.transform = "translate3d(0, 100%, 0)";
      }
      if (backdrop) {
        backdrop.style.transition = "none";
        backdrop.style.opacity = "0";
      }
    } else {
      dismissingRef.current = false;
      if (sheet) {
        sheet.style.transition = "transform 260ms var(--ease-apple-exit)";
        sheet.style.transform = "translate3d(0, 100%, 0)";
      }
      if (backdrop) {
        backdrop.style.transition = "opacity 240ms var(--ease-apple-exit)";
        backdrop.style.opacity = "0";
      }
    }
  }, [rendered, visible, open, cancelPendingFrame, sheetRef, backdropRef]);

  useEffect(() => {
    if (open) {
      cancelPendingFrame();
      draggingRef.current = false;
      dismissingRef.current = false;
      currentYRef.current = 0;
      pendingYRef.current = 0;
      pointerRef.current.pointerId = -1;
      pointerRef.current.moved = false;
      touchRef.current.active = false;
      touchRef.current.axis = "none";
    }
  }, [open, cancelPendingFrame]);

  useEffect(() => {
    return () => {
      cancelPendingFrame();
      if (suppressTimerRef.current) {
        window.clearTimeout(suppressTimerRef.current);
      }
    };
  }, [cancelPendingFrame]);

  const armClickSuppression = () => {
    suppressClickRef.current = true;
    if (suppressTimerRef.current) window.clearTimeout(suppressTimerRef.current);
    suppressTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = false;
      suppressTimerRef.current = null;
    }, 320);
  };

  const finishDrag = (finalY: number, velocity: number) => {
    draggingRef.current = false;
    if (finalY > DISMISS_DISTANCE || (finalY > DISMISS_MIN_DISTANCE && velocity > DISMISS_VELOCITY)) {
      animateDismiss();
    } else {
      snapBack();
    }
  };

  // Pointer drag on top grab-handle area (touch + mouse/trackpad)
  const handleProps = {
    "data-sheet-handle": "true",
    onClickCapture: (e: React.MouseEvent<HTMLElement>) => {
      if (suppressClickRef.current) {
        e.preventDefault();
        e.stopPropagation();
        suppressClickRef.current = false;
      }
    },
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0 || !visible) return;
      // Ensure body touch handler cannot concurrently track this gesture
      touchRef.current.active = false;
      touchRef.current.axis = "none";

      const now = performance.now();
      pointerRef.current = {
        pointerId: e.pointerId,
        startY: e.clientY,
        dragOriginY: e.clientY,
        lastY: e.clientY,
        lastTime: now,
        velocity: 0,
        moved: false,
      };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture rejection
      }
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const m = pointerRef.current;
      if (m.pointerId !== e.pointerId) return;

      const rawFromStart = e.clientY - m.startY;
      if (!m.moved) {
        if (Math.abs(rawFromStart) <= DRAG_THRESHOLD) return;
        m.moved = true;
        // Compensate dead-zone so drag begins cleanly at 0px with zero jump
        m.dragOriginY = e.clientY;
        m.lastY = e.clientY;
        m.lastTime = performance.now();
        m.velocity = 0;
        draggingRef.current = true;
        return;
      }

      const now = performance.now();
      const dt = Math.max(now - m.lastTime, 1);
      const instantVel = (e.clientY - m.lastY) / dt;
      m.velocity = m.velocity * 0.6 + instantVel * 0.4;
      m.lastY = e.clientY;
      m.lastTime = now;

      scheduleFrame(applyRubberBand(e.clientY - m.dragOriginY));
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const m = pointerRef.current;
      if (m.pointerId !== e.pointerId) return;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }
      const wasMoved = m.moved;
      const velocity = m.velocity;
      const finalY = wasMoved ? applyRubberBand(e.clientY - m.dragOriginY) : 0;
      m.pointerId = -1;
      m.moved = false;

      if (wasMoved) {
        armClickSuppression();
        finishDrag(finalY, velocity);
      }
    },
    onPointerCancel: (e: React.PointerEvent<HTMLElement>) => {
      const m = pointerRef.current;
      if (m.pointerId !== e.pointerId) return;
      const wasMoved = m.moved;
      m.pointerId = -1;
      m.moved = false;
      if (wasMoved) {
        draggingRef.current = false;
        snapBack();
      }
    },
  };

  // Touch drag on sheet body when scrolled to top (mutually exclusive with handle drag)
  const sheetTouchProps = {
    onTouchStart: (e: React.TouchEvent<HTMLElement>) => {
      if (!visible || pointerRef.current.pointerId !== -1) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-sheet-handle="true"]')) return;
      const scrollEl = scrollRef?.current;
      if (scrollEl && scrollEl.scrollTop > 2) return;
      const touch = e.touches[0];
      if (!touch) return;
      const now = performance.now();
      touchRef.current = {
        active: true,
        startX: touch.clientX,
        startY: touch.clientY,
        dragOriginY: touch.clientY,
        lastY: touch.clientY,
        lastTime: now,
        velocity: 0,
        axis: "none",
      };
    },
    onTouchMove: (e: React.TouchEvent<HTMLElement>) => {
      const m = touchRef.current;
      if (!m.active || pointerRef.current.pointerId !== -1) return;
      const touch = e.touches[0];
      if (!touch) return;
      const dx = touch.clientX - m.startX;
      const dy = touch.clientY - m.startY;
      if (m.axis === "none") {
        if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
          m.axis = "x";
          m.active = false;
          return;
        }
        if (dy > TOUCH_THRESHOLD) {
          m.axis = "y";
          m.dragOriginY = touch.clientY;
          m.lastY = touch.clientY;
          m.lastTime = performance.now();
          m.velocity = 0;
          draggingRef.current = true;
          return;
        }
        if (dy < -TOUCH_THRESHOLD) {
          m.active = false;
          return;
        }
        return;
      }
      if (m.axis === "y") {
        const now = performance.now();
        const dt = Math.max(now - m.lastTime, 1);
        const instantVel = (touch.clientY - m.lastY) / dt;
        m.velocity = m.velocity * 0.6 + instantVel * 0.4;
        m.lastY = touch.clientY;
        m.lastTime = now;
        scheduleFrame(applyRubberBand(touch.clientY - m.dragOriginY));
      }
    },
    onTouchEnd: () => {
      const m = touchRef.current;
      if (!m.active) return;
      const wasDragging = m.axis === "y";
      const velocity = m.velocity;
      m.active = false;
      m.axis = "none";
      if (wasDragging) {
        finishDrag(pendingYRef.current, velocity);
      }
    },
    onTouchCancel: () => {
      const wasDragging = touchRef.current.axis === "y";
      touchRef.current.active = false;
      touchRef.current.axis = "none";
      if (wasDragging) {
        draggingRef.current = false;
        snapBack();
      }
    },
  };

  return {
    handleProps,
    sheetTouchProps,
  };
}
