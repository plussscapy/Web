"use client";

import React, { useEffect, useRef, useState } from "react";

interface GlassToastProps {
  message: string | null;
  onDismiss?: () => void;
  zIndexClass?: string;
}

/**
 * Apple-style floating frosted-glass notification pill:
 * - Spring drop-in entrance & decisive upward retraction exit (never snaps out)
 * - Supports upward swipe-to-dismiss with gentle downward rubber-band resistance
 */
export function GlassToast({
  message,
  onDismiss,
  zIndexClass = "z-50",
}: GlassToastProps) {
  const [displayMessage, setDisplayMessage] = useState<string | null>(message);
  const [exiting, setExiting] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef({ pointerId: -1, startY: 0 });

  useEffect(() => {
    if (message) {
      setDisplayMessage(message);
      setExiting(false);
      setDragY(0);
      setDragging(false);
      return;
    }
    if (!displayMessage) return;
    setExiting(true);
    const timer = window.setTimeout(() => {
      setDisplayMessage(null);
      setExiting(false);
      setDragY(0);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [message, displayMessage]);

  if (!displayMessage) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onDismiss || exiting) return;
    dragRef.current = { pointerId: e.pointerId, startY: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture rejection
    }
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || dragRef.current.pointerId !== e.pointerId) return;
    const rawDy = e.clientY - dragRef.current.startY;
    // Free upward flick; soft rubber-band resistance downward
    setDragY(rawDy > 0 ? rawDy * 0.22 : Math.max(rawDy, -56));
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || dragRef.current.pointerId !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
    dragRef.current.pointerId = -1;
    setDragging(false);
    if (dragY < -20 && onDismiss) {
      onDismiss();
    } else {
      setDragY(0);
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      className={`${exiting ? "anim-toast-exit" : "anim-toast-drop"} glass-toast fixed left-1/2 top-[36px] ${zIndexClass} flex items-center gap-2 px-4 h-10 rounded-full select-none touch-none ${
        onDismiss ? "cursor-grab active:cursor-grabbing" : ""
      }`}
      style={
        dragging || dragY !== 0
          ? {
              animation: "none",
              transform: `translate3d(-50%, ${dragY.toFixed(1)}px, 0)`,
              opacity: dragY < 0 ? Math.max(0.25, 1 + dragY / 44) : 1,
              transition: dragging
                ? "none"
                : "transform 280ms var(--ease-apple-spring), opacity 220ms var(--ease-apple)",
            }
          : undefined
      }
    >
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ backgroundColor: "var(--brand)" }}
        aria-hidden="true"
      />
      <span
        className="text-[13px] font-medium whitespace-nowrap"
        style={{ color: "var(--text)" }}
      >
        {displayMessage}
      </span>
    </div>
  );
}
