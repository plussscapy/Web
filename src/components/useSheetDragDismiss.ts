"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

interface UseSheetDragDismissOptions {
  open: boolean;
  visible: boolean;
  onDismiss: () => void;
  scrollRef?: RefObject<HTMLElement | null>;
}

/**
 * Unified Apple-calibrated bottom-sheet gesture physics:
 * - Handle bar accepts Pointer drag (touch + mouse/trackpad) regardless of inner scroll
 * - Sheet body accepts touch pull-down when scroll container is at top (scrollTop <= 2)
 * - Soft upward rubber-band resistance (0.16x capped at 20px)
 * - Distance (>100px) or flick velocity (>0.55 px/ms) dismisses; otherwise spring snaps back
 * - Crisp Apple timing: 420ms fluid open / 260ms decisive exit
 */
export function useSheetDragDismiss({
  open,
  visible,
  onDismiss,
  scrollRef,
}: UseSheetDragDismissOptions) {
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);

  const pointerMetaRef = useRef({
    pointerId: -1,
    startY: 0,
    startTime: 0,
    moved: false,
  });

  const touchMetaRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    startTime: 0,
    axis: "none" as "none" | "x" | "y",
  });

  useEffect(() => {
    if (open) {
      setDragY(0);
      setDragging(false);
    }
  }, [open]);

  const applyRubberBand = (rawDy: number) =>
    rawDy < 0 ? -Math.min(Math.abs(rawDy) * 0.16, 20) : rawDy;

  const finishGesture = (finalDy: number, startTime: number) => {
    const elapsed = Math.max(Date.now() - startTime, 1);
    const velocity = finalDy / elapsed;
    setDragging(false);
    if (finalDy > 100 || (finalDy > 28 && velocity > 0.55)) {
      onDismiss();
    } else {
      setDragY(0);
    }
  };

  // Pointer drag on top grab-handle area (touch + mouse)
  const handleProps = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      pointerMetaRef.current = {
        pointerId: e.pointerId,
        startY: e.clientY,
        startTime: Date.now(),
        moved: false,
      };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture rejection
      }
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const m = pointerMetaRef.current;
      if (m.pointerId !== e.pointerId) return;
      const rawDy = e.clientY - m.startY;
      if (!m.moved && Math.abs(rawDy) > 4) {
        m.moved = true;
        setDragging(true);
      }
      if (!m.moved) return;
      setDragY(applyRubberBand(rawDy));
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const m = pointerMetaRef.current;
      if (m.pointerId !== e.pointerId) return;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }
      const wasMoved = m.moved;
      const startTime = m.startTime;
      const finalDy = applyRubberBand(e.clientY - m.startY);
      m.pointerId = -1;
      m.moved = false;
      if (wasMoved) {
        finishGesture(finalDy, startTime);
      }
    },
    onPointerCancel: (e: React.PointerEvent<HTMLElement>) => {
      const m = pointerMetaRef.current;
      if (m.pointerId !== e.pointerId) return;
      m.pointerId = -1;
      m.moved = false;
      setDragging(false);
      setDragY(0);
    },
  };

  // Touch drag on sheet body when scrolled to top
  const sheetTouchProps = {
    onTouchStart: (e: React.TouchEvent<HTMLElement>) => {
      const scrollEl = scrollRef?.current;
      if (scrollEl && scrollEl.scrollTop > 2) return;
      const touch = e.touches[0];
      if (!touch) return;
      touchMetaRef.current = {
        active: true,
        startX: touch.clientX,
        startY: touch.clientY,
        startTime: Date.now(),
        axis: "none",
      };
    },
    onTouchMove: (e: React.TouchEvent<HTMLElement>) => {
      const m = touchMetaRef.current;
      if (!m.active) return;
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
        if (dy > 6) {
          m.axis = "y";
          setDragging(true);
        } else if (dy < -6) {
          // Let native scroll take over when user scrolls upward into content
          m.active = false;
          return;
        }
      }
      if (m.axis === "y") {
        setDragY(applyRubberBand(dy));
      }
    },
    onTouchEnd: () => {
      const m = touchMetaRef.current;
      if (!m.active) return;
      const wasDragging = m.axis === "y";
      const startTime = m.startTime;
      m.active = false;
      m.axis = "none";
      if (wasDragging) {
        finishGesture(dragY, startTime);
      }
    },
    onTouchCancel: () => {
      touchMetaRef.current.active = false;
      touchMetaRef.current.axis = "none";
      setDragging(false);
      setDragY(0);
    },
  };

  const sheetTransform = !visible
    ? "translate3d(0, 100%, 0)"
    : `translate3d(0, ${dragY.toFixed(1)}px, 0)`;

  const sheetTransition = dragging
    ? "none"
    : visible
      ? dragY !== 0
        ? "transform 340ms var(--ease-apple-spring)"
        : "transform 420ms var(--ease-apple-sheet)"
      : "transform 260ms var(--ease-apple-exit)";

  const backdropOpacity = !visible ? 0 : Math.max(0.14, 1 - Math.max(0, dragY) / 480);
  const backdropTransition = dragging
    ? "none"
    : visible
      ? "opacity 360ms var(--ease-apple-sheet)"
      : "opacity 240ms var(--ease-apple-exit)";

  return {
    dragY,
    dragging,
    handleProps,
    sheetTouchProps,
    sheetTransform,
    sheetTransition,
    backdropOpacity,
    backdropTransition,
  };
}
