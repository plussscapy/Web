"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSheetDragDismiss } from "@/components/useSheetDragDismiss";
import {
  ALL_MARKET_BOARDS,
  DEFAULT_BOARD_IDS,
  FEATURED_MARKET_BOARD_COUNT,
  type MarketIndexData,
} from "@/lib/market-data";

interface MarketBoardEditorSheetProps {
  open: boolean;
  selectedIds: string[];
  featuredLimit?: number;
  boards?: MarketIndexData[];
  onChangeIds: (nextIds: string[]) => void;
  onClose: () => void;
}

type FilterCategory = string;

const BASE_CATEGORIES: string[] = ["全部", "A股指数", "港美及亚太", "热门板块"];

function formatSignedPct(val: number): string {
  return `${val > 0 ? "+" : ""}${val.toFixed(2)}%`;
}

function reorderList(list: string[], fromIdx: number, toIdx: number): string[] {
  if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= list.length || toIdx >= list.length) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

interface ActiveDragState {
  id: string;
  pointerId: number;
  x: number;
  y: number;
  grabOffsetX: number;
  grabOffsetY: number;
  width: number;
  height: number;
}

interface PendingDragState {
  id: string;
  pointerId: number;
  pointerType: string;
  startX: number;
  startY: number;
  immediate: boolean;
  timer?: number;
}

export function MarketBoardEditorSheet({
  open,
  selectedIds,
  featuredLimit = FEATURED_MARKET_BOARD_COUNT,
  boards = ALL_MARKET_BOARDS,
  onChangeIds,
  onClose,
}: MarketBoardEditorSheetProps) {
  const [rendered, setRendered] = useState(false);
  const [visible, setVisible] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeCategory, setActiveCategory] = useState<FilterCategory>("全部");
  const [searchQuery, setSearchQuery] = useState("");
  const [draftIds, setDraftIds] = useState<string[]>(selectedIds);
  const [activeDrag, setActiveDrag] = useState<ActiveDragState | null>(null);
  const [keyboardGrabId, setKeyboardGrabId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const scrollRef = useRef<HTMLDivElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const itemRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const pendingDragRef = useRef<PendingDragState | null>(null);
  const activeDragRef = useRef<ActiveDragState | null>(null);
  const preDragIdsRef = useRef<string[] | null>(null);
  const preKeyboardIdsRef = useRef<string[] | null>(null);
  const draftIdsRef = useRef<string[]>(draftIds);

  activeDragRef.current = activeDrag;
  draftIdsRef.current = draftIds;

  const clearPendingDrag = useCallback(() => {
    const pending = pendingDragRef.current;
    if (pending?.timer) {
      window.clearTimeout(pending.timer);
    }
    pendingDragRef.current = null;
  }, []);

  useEffect(() => {
    if (open) {
      prevFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const validInitial = selectedIds.filter((id) => boards.some((b) => b.id === id));
      setDraftIds(validInitial.length > 0 ? validInitial : DEFAULT_BOARD_IDS);
      setActiveCategory("全部");
      setSearchQuery("");
      setKeyboardGrabId(null);
      setActiveDrag(null);
      setAnnouncement("");
      setRendered(true);
      setScrolled(false);
      const frame = requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setVisible(true);
          cancelBtnRef.current?.focus();
        });
      });
      return () => cancelAnimationFrame(frame);
    }
    clearPendingDrag();
    setActiveDrag(null);
    setKeyboardGrabId(null);
    setVisible(false);
    const timer = window.setTimeout(() => {
      setRendered(false);
      prevFocusRef.current?.focus();
      prevFocusRef.current = null;
    }, 380);
    return () => window.clearTimeout(timer);
  }, [open, selectedIds, boards, clearPendingDrag]);

  const handleCancel = useCallback(() => {
    clearPendingDrag();
    setActiveDrag(null);
    setKeyboardGrabId(null);
    onClose();
  }, [clearPendingDrag, onClose]);

  const {
    handleProps,
    sheetTransform,
    sheetTransition,
    backdropOpacity,
    backdropTransition,
  } = useSheetDragDismiss({ open, visible, onDismiss: handleCancel });

  const handleConfirm = useCallback(() => {
    clearPendingDrag();
    setActiveDrag(null);
    setKeyboardGrabId(null);
    if (draftIdsRef.current.length > 0) {
      onChangeIds(draftIdsRef.current);
    }
    onClose();
  }, [clearPendingDrag, onChangeIds, onClose]);

  useEffect(() => {
    if (!rendered) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (activeDragRef.current) {
        e.preventDefault();
        clearPendingDrag();
        if (preDragIdsRef.current) {
          setDraftIds(preDragIdsRef.current);
          preDragIdsRef.current = null;
        }
        setActiveDrag(null);
        setAnnouncement("已取消拖动排序");
        return;
      }
      if (keyboardGrabId) {
        e.preventDefault();
        if (preKeyboardIdsRef.current) {
          setDraftIds(preKeyboardIdsRef.current);
          preKeyboardIdsRef.current = null;
        }
        setKeyboardGrabId(null);
        setAnnouncement("已取消键盘排序");
        return;
      }
      e.preventDefault();
      handleCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [rendered, keyboardGrabId, clearPendingDrag, handleCancel]);

  const startDrag = useCallback((id: string, pointerId: number, clientX: number, clientY: number) => {
    const el = itemRefs.current.get(id);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    preDragIdsRef.current = [...draftIdsRef.current];
    setKeyboardGrabId(null);
    const nextDrag: ActiveDragState = {
      id,
      pointerId,
      x: clientX,
      y: clientY,
      grabOffsetX: clientX - rect.left,
      grabOffsetY: clientY - rect.top,
      width: rect.width,
      height: rect.height,
    };
    setActiveDrag(nextDrag);
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(12);
      } catch {
        // Ignore unsupported vibration
      }
    }
  }, []);

  // Global pointer listeners while a pending or active drag is underway
  useEffect(() => {
    if (!rendered) return;

    const handlePointerMove = (e: PointerEvent) => {
      const pending = pendingDragRef.current;
      if (pending && pending.pointerId === e.pointerId) {
        const dist = Math.hypot(e.clientX - pending.startX, e.clientY - pending.startY);
        if (pending.immediate) {
          if (dist >= 3) {
            clearPendingDrag();
            startDrag(pending.id, e.pointerId, e.clientX, e.clientY);
          }
        } else if (dist > 8) {
          // User moved finger before long-press elapsed -> let sheet scroll naturally.
          clearPendingDrag();
        }
      }

      const drag = activeDragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;

      e.preventDefault();
      setActiveDrag((prev) => (prev ? { ...prev, x: e.clientX, y: e.clientY } : null));

      // Auto-scroll when dragging near the top or bottom edge of the scroll container
      const scroller = scrollRef.current;
      if (scroller) {
        const sRect = scroller.getBoundingClientRect();
        const edge = 56;
        if (e.clientY < sRect.top + edge) {
          scroller.scrollTop -= 10;
        } else if (e.clientY > sRect.bottom - edge) {
          scroller.scrollTop += 10;
        }
      }

      // Hit-test against followed board items
      const currentIds = draftIdsRef.current;
      const fromIndex = currentIds.indexOf(drag.id);
      if (fromIndex < 0) return;

      let targetIndex = -1;
      for (let i = 0; i < currentIds.length; i += 1) {
        const candidateId = currentIds[i];
        if (candidateId === drag.id) continue;
        const el = itemRefs.current.get(candidateId);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom
        ) {
          targetIndex = i;
          break;
        }
      }

      if (targetIndex >= 0 && targetIndex !== fromIndex) {
        setDraftIds((prev) => reorderList(prev, prev.indexOf(drag.id), targetIndex));
      }
    };

    const handlePointerEnd = (e: PointerEvent) => {
      const pending = pendingDragRef.current;
      if (pending && pending.pointerId === e.pointerId) {
        clearPendingDrag();
      }
      const drag = activeDragRef.current;
      if (drag && drag.pointerId === e.pointerId) {
        const boardName = boards.find((b) => b.id === drag.id)?.name ?? "";
        const finalPos = draftIdsRef.current.indexOf(drag.id) + 1;
        preDragIdsRef.current = null;
        setActiveDrag(null);
        if (boardName && finalPos > 0) {
          setAnnouncement(`${boardName} 已调整至第 ${finalPos} 位`);
        }
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (activeDragRef.current) {
        e.preventDefault();
      }
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: false });
    window.addEventListener("touchmove", handleTouchMove, { passive: false });
    window.addEventListener("pointerup", handlePointerEnd);
    window.addEventListener("pointercancel", handlePointerEnd);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("pointerup", handlePointerEnd);
      window.removeEventListener("pointercancel", handlePointerEnd);
    };
  }, [rendered, boards, clearPendingDrag, startDrag]);

  const boardMap = useMemo(() => new Map(boards.map((b) => [b.id, b])), [boards]);

  const followedBoards = useMemo(
    () =>
      draftIds
        .map((id) => boardMap.get(id))
        .filter((b): b is MarketIndexData => Boolean(b)),
    [draftIds, boardMap]
  );

  const availableBoards = useMemo(() => {
    const followedSet = new Set(draftIds);
    return boards.filter((b) => !followedSet.has(b.id));
  }, [boards, draftIds]);

  const categories = useMemo(() => {
    const ordered = [...BASE_CATEGORIES];
    for (const board of boards) {
      if (!ordered.includes(board.category)) {
        ordered.push(board.category);
      }
    }
    return ordered;
  }, [boards]);

  const filteredAvailableBoards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/\s+/g, "");
    return availableBoards.filter((b) => {
      if (activeCategory !== "全部" && b.category !== activeCategory) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().replace(/\s+/g, "").includes(q) ||
        b.shortName.toLowerCase().replace(/\s+/g, "").includes(q) ||
        b.code.toLowerCase().replace(/\s+/g, "").includes(q) ||
        b.market.toLowerCase().replace(/\s+/g, "").includes(q) ||
        b.category.toLowerCase().replace(/\s+/g, "").includes(q)
      );
    });
  }, [availableBoards, activeCategory, searchQuery]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { 全部: availableBoards.length };
    for (const cat of categories) {
      if (cat !== "全部") counts[cat] = 0;
    }
    for (const board of availableBoards) {
      counts[board.category] = (counts[board.category] ?? 0) + 1;
    }
    return counts;
  }, [availableBoards, categories]);

  if (!rendered) return null;

  const draggingBoard = activeDrag ? boardMap.get(activeDrag.id) : undefined;
  const draggingIndex = activeDrag ? draftIds.indexOf(activeDrag.id) : -1;

  const handleRemove = (id: string) => {
    if (draftIds.length <= 1) return;
    const name = boardMap.get(id)?.name ?? "";
    if (keyboardGrabId === id) setKeyboardGrabId(null);
    setDraftIds((prev) => prev.filter((item) => item !== id));
    if (name) setAnnouncement(`已移出 ${name}`);
  };

  const handleAdd = (id: string) => {
    if (draftIds.includes(id)) return;
    const name = boardMap.get(id)?.name ?? "";
    setDraftIds((prev) => [...prev, id]);
    if (name) setAnnouncement(`已添加 ${name} 到关注列表`);
  };

  const handleMoveBy = (id: string, delta: number) => {
    const idx = draftIds.indexOf(id);
    const nextIdx = Math.max(0, Math.min(draftIds.length - 1, idx + delta));
    if (idx < 0 || idx === nextIdx) return;
    const name = boardMap.get(id)?.name ?? "";
    setDraftIds((prev) => reorderList(prev, idx, nextIdx));
    const slotHint = nextIdx < featuredLimit ? "（首页展示）" : "";
    setAnnouncement(`${name} 已移至第 ${nextIdx + 1} 位${slotHint}`);
    requestAnimationFrame(() => {
      itemRefs.current.get(id)?.focus();
    });
  };

  const handleCardPointerDown = (
    e: React.PointerEvent<HTMLElement>,
    boardId: string,
    isHandle: boolean
  ) => {
    // Only primary mouse button or touch/pen
    if (e.pointerType === "mouse" && e.button !== 0) return;
    // Do not start drag if user tapped an action button inside the card
    if (!isHandle && (e.target as HTMLElement).closest("button")) return;

    clearPendingDrag();

    if (isHandle || e.pointerType === "mouse") {
      if (isHandle && e.pointerType !== "mouse") {
        // Drag handle on touch activates immediately and blocks scroll
        e.preventDefault();
        startDrag(boardId, e.pointerId, e.clientX, e.clientY);
        return;
      }
      pendingDragRef.current = {
        id: boardId,
        pointerId: e.pointerId,
        pointerType: e.pointerType,
        startX: e.clientX,
        startY: e.clientY,
        immediate: true,
      };
    } else {
      // Touch anywhere on the card body: long-press 220ms to drag so normal vertical scroll still works
      const timer = window.setTimeout(() => {
        const pending = pendingDragRef.current;
        if (!pending || pending.id !== boardId || pending.pointerId !== e.pointerId) return;
        pendingDragRef.current = null;
        startDrag(boardId, pending.pointerId, pending.startX, pending.startY);
      }, 220);

      pendingDragRef.current = {
        id: boardId,
        pointerId: e.pointerId,
        pointerType: e.pointerType,
        startX: e.clientX,
        startY: e.clientY,
        immediate: false,
        timer,
      };
    }
  };

  const handleCardKeyDown = (e: React.KeyboardEvent<HTMLDivElement>, board: MarketIndexData, idx: number) => {
    // Allow buttons inside the card to handle their own Enter/Space
    if (e.target !== e.currentTarget) return;

    const isGrabbed = keyboardGrabId === board.id;

    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (isGrabbed) {
        preKeyboardIdsRef.current = null;
        setKeyboardGrabId(null);
        setAnnouncement(`已放置 ${board.name} 在第 ${idx + 1} 位`);
      } else {
        preKeyboardIdsRef.current = [...draftIds];
        setKeyboardGrabId(board.id);
        setAnnouncement(
          `已抓取 ${board.name}，当前第 ${idx + 1} 位。使用方向键移动位置，按空格或回车确认，按 Escape 取消。`
        );
      }
      return;
    }

    if (isGrabbed || e.altKey) {
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        handleMoveBy(board.id, -1);
      } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        handleMoveBy(board.id, 1);
      } else if (e.key === "Home") {
        e.preventDefault();
        if (idx > 0) handleMoveBy(board.id, -idx);
      } else if (e.key === "End") {
        e.preventDefault();
        if (idx < draftIds.length - 1) handleMoveBy(board.id, draftIds.length - 1 - idx);
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="编辑关注板块"
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center"
    >
      {/* Screen-reader live announcements for drag & keyboard reorder */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      <div
        onClick={handleCancel}
        aria-hidden="true"
        className="absolute inset-0 bg-black/35 backdrop-blur-[5px]"
        style={{
          opacity: backdropOpacity,
          transition: backdropTransition,
        }}
      />

      <div
        className="relative z-10 w-full md:max-w-[600px] h-[86dvh] md:h-[min(740px,86dvh)] rounded-t-[24px] md:rounded-[24px] overflow-hidden flex flex-col border-t md:border shadow-2xl"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          transform: sheetTransform,
          transition: sheetTransition,
          willChange: "transform",
        }}
      >
        {/* Top handle + scroll veil */}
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
              transition: "opacity 360ms var(--ease-apple)",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-0 right-0 top-0 z-0 h-[68px]"
            style={{
              background: "var(--sheet-veil)",
              opacity: scrolled ? 1 : 0,
              transition: "opacity 360ms var(--ease-apple)",
            }}
          />
          <button
            type="button"
            onClick={handleCancel}
            aria-label="取消并关闭编辑"
            className="relative z-10 px-6 py-1.5 rounded-full cursor-pointer"
          >
            <span
              className="block w-10 h-1 rounded-full"
              style={{ backgroundColor: "var(--border-strong)" }}
            />
          </button>
        </div>

        {/* Title bar: 取消 / Title / 完成 */}
        <div
          className="relative z-20 shrink-0 px-5 pb-3 flex items-center justify-between gap-3 border-b"
          style={{ borderColor: "var(--border)" }}
        >
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={handleCancel}
            className="h-8 px-3 rounded-full text-[13px] font-medium cursor-pointer transition-opacity active:opacity-70"
            style={{ backgroundColor: "var(--subtle)", color: "var(--text-2)" }}
          >
            取消
          </button>

          <div className="text-center min-w-0">
            <h2 className="m-0 text-[16.5px] font-bold truncate" style={{ color: "var(--text)" }}>
              编辑关注板块
            </h2>
            <p className="m-0 mt-0.5 text-[11.5px] tabular-nums" style={{ color: "var(--muted)" }}>
              已关注 {draftIds.length} 项 · 前 {featuredLimit} 项显示在首页
            </p>
          </div>

          <button
            type="button"
            onClick={handleConfirm}
            className="h-8 px-4 rounded-full text-[13px] font-semibold cursor-pointer transition-transform active:scale-95"
            style={{ backgroundColor: "var(--chip-active-bg)", color: "var(--chip-active-fg)" }}
          >
            完成
          </button>
        </div>

        <div
          ref={scrollRef}
          onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 8)}
          className={`flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-[calc(28px+var(--safe-b))] space-y-6 ${
            activeDrag ? "select-none touch-none" : ""
          }`}
        >
          {/* Group 1: 已关注 */}
          <section aria-label="已关注板块" className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="m-0 text-[14px] font-bold" style={{ color: "var(--text)" }}>
                    已关注
                  </h3>
                  <span
                    className="text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums"
                    style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                  >
                    {followedBoards.length} 项
                  </span>
                </div>
                <p className="m-0 mt-0.5 text-[11.5px]" style={{ color: "var(--muted)" }}>
                  按住拖动或长按卡片可排序，聚焦卡片按空格/回车 + 方向键亦可调整顺序
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  const validDefaults = DEFAULT_BOARD_IDS.filter((id) => boardMap.has(id));
                  if (validDefaults.length > 0) {
                    setDraftIds(validDefaults);
                    setKeyboardGrabId(null);
                    setAnnouncement("已恢复默认关注列表，点击完成以保存");
                  }
                }}
                className="h-7 px-2.5 rounded-full text-[11.5px] font-medium cursor-pointer border transition-opacity active:opacity-70"
                style={{
                  backgroundColor: "var(--bg)",
                  borderColor: "var(--border)",
                  color: "var(--text-2)",
                }}
              >
                恢复默认
              </button>
            </div>

            <div role="list" className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {followedBoards.map((board, idx) => {
                const up = board.change >= 0;
                const canRemove = draftIds.length > 1;
                const isFeatured = idx < featuredLimit;
                const isDraggingThis = activeDrag?.id === board.id;
                const isGrabbed = keyboardGrabId === board.id;
                const hasQuote = board.quoteMode !== "unavailable" && board.price > 0;

                return (
                  <div
                    key={board.id}
                    ref={(el) => {
                      if (el) itemRefs.current.set(board.id, el);
                      else itemRefs.current.delete(board.id);
                    }}
                    role="listitem"
                    tabIndex={0}
                    aria-grabbed={isGrabbed || isDraggingThis}
                    aria-label={`${board.name}，第 ${idx + 1} 位${isFeatured ? "，首页展示" : ""}。按空格或回车进入键盘排序模式`}
                    onKeyDown={(e) => handleCardKeyDown(e, board, idx)}
                    onPointerDown={(e) => handleCardPointerDown(e, board.id, false)}
                    className={`rounded-[13px] border px-2.5 py-2 flex items-center justify-between gap-2 transition-colors select-none ${
                      isDraggingThis ? "border-dashed opacity-35" : ""
                    }`}
                    style={{
                      backgroundColor: isGrabbed ? "var(--brand-soft)" : "var(--bg)",
                      borderColor: isGrabbed || isDraggingThis ? "var(--brand)" : "var(--border)",
                      boxShadow: isGrabbed ? "0 0 0 2px var(--brand-ring)" : undefined,
                      cursor: activeDrag ? "grabbing" : "grab",
                    }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {/* Explicit drag grip (touch-none for immediate touch drag) */}
                      <span
                        aria-hidden="true"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          handleCardPointerDown(e, board.id, true);
                        }}
                        className="w-6 h-7 rounded-md grid place-items-center shrink-0 touch-none cursor-grab active:cursor-grabbing"
                        style={{ color: "var(--muted)" }}
                        title="按住拖动排序"
                      >
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                          <circle cx="9" cy="6" r="1.8" />
                          <circle cx="15" cy="6" r="1.8" />
                          <circle cx="9" cy="12" r="1.8" />
                          <circle cx="15" cy="12" r="1.8" />
                          <circle cx="9" cy="18" r="1.8" />
                          <circle cx="15" cy="18" r="1.8" />
                        </svg>
                      </span>

                      <span
                        className="w-5 h-5 rounded-md text-[11px] font-bold tabular-nums grid place-items-center shrink-0"
                        style={{
                          backgroundColor: isFeatured ? "var(--brand-soft)" : "var(--subtle)",
                          color: isFeatured ? "var(--brand)" : "var(--muted)",
                        }}
                      >
                        {idx + 1}
                      </span>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <span className="text-[13px] font-semibold truncate" style={{ color: "var(--text)" }}>
                            {board.name}
                          </span>
                          {isFeatured && (
                            <span
                              className="text-[9.5px] px-1 py-0.2 rounded font-semibold shrink-0"
                              style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                            >
                              首页
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] tabular-nums">
                          <span style={{ color: "var(--muted)" }}>{board.market}</span>
                          <span
                            className="font-medium"
                            style={{ color: hasQuote ? (up ? "var(--bull-fg)" : "var(--bear-fg)") : "var(--muted)" }}
                          >
                            {hasQuote ? formatSignedPct(board.changePct) : "—"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveBy(board.id, -1)}
                        aria-label={`前移 ${board.name}`}
                        className="w-7 h-7 rounded-full grid place-items-center cursor-pointer transition-opacity active:opacity-65 disabled:opacity-30 disabled:cursor-not-allowed"
                        style={{ backgroundColor: "var(--surface)", color: "var(--text-2)" }}
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                          <path d="m18 15-6-6-6 6" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        disabled={idx === followedBoards.length - 1}
                        onClick={() => handleMoveBy(board.id, 1)}
                        aria-label={`后移 ${board.name}`}
                        className="w-7 h-7 rounded-full grid place-items-center cursor-pointer transition-opacity active:opacity-65 disabled:opacity-30 disabled:cursor-not-allowed"
                        style={{ backgroundColor: "var(--surface)", color: "var(--text-2)" }}
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                          <path d="m6 9 6 6 6-6" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        disabled={!canRemove}
                        onClick={() => handleRemove(board.id)}
                        aria-label={canRemove ? `移除 ${board.name}` : `至少保留 1 个关注板块`}
                        className="w-7 h-7 rounded-full grid place-items-center cursor-pointer transition-opacity active:opacity-65 disabled:opacity-30 disabled:cursor-not-allowed"
                        style={{ backgroundColor: "var(--surface)", color: "var(--muted)" }}
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                          <path d="M5 12h14" />
                        </svg>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Group 2: 可添加 */}
          <section aria-label="可添加板块" className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="m-0 text-[14px] font-bold" style={{ color: "var(--text)" }}>
                  可添加
                </h3>
                <span
                  className="text-[11px] font-medium px-2 py-0.5 rounded-full tabular-nums"
                  style={{ backgroundColor: "var(--subtle)", color: "var(--muted)" }}
                >
                  {availableBoards.length} 项可选
                </span>
              </div>
              <span className="text-[11.5px]" style={{ color: "var(--muted)" }}>
                不限数量，点击添加
              </span>
            </div>

            {availableBoards.length > 0 && (
              <div
                className="flex items-center h-9 px-3 rounded-full"
                style={{ backgroundColor: "var(--subtle)" }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="shrink-0 mr-2"
                  style={{ color: "var(--muted)" }}
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索指数或行业板块（如 标普500 / 纳斯达克 / 半导体）"
                  className="w-full h-full bg-transparent border-0 outline-none text-[12.5px]"
                  style={{ color: "var(--text)" }}
                />
              </div>
            )}

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {categories.map((cat) => {
                const active = cat === activeCategory;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className="h-8 px-3 rounded-full text-[12px] font-semibold whitespace-nowrap cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? "var(--chip-active-bg)" : "var(--subtle)",
                      color: active ? "var(--chip-active-fg)" : "var(--text-2)",
                    }}
                  >
                    {cat}
                    <span className="ml-1 opacity-75 tabular-nums">{categoryCounts[cat] ?? 0}</span>
                  </button>
                );
              })}
            </div>

            {filteredAvailableBoards.length === 0 ? (
              <div
                className="rounded-[14px] border px-4 py-6 text-center text-[12.5px]"
                style={{
                  backgroundColor: "var(--bg)",
                  borderColor: "var(--border)",
                  color: "var(--muted)",
                }}
              >
                {availableBoards.length === 0
                  ? "目录中的全部指数与板块均已关注"
                  : searchQuery.trim()
                    ? `未找到匹配「${searchQuery.trim()}」的可添加指数或板块`
                    : `「${activeCategory}」分类下的板块已全部关注`}
              </div>
            ) : (
              <div
                className="rounded-[14px] border overflow-hidden divide-y"
                style={{
                  backgroundColor: "var(--bg)",
                  borderColor: "var(--border)",
                }}
              >
                {filteredAvailableBoards.map((board) => {
                  const up = board.change >= 0;
                  const hasQuote = board.quoteMode !== "unavailable" && board.price > 0;
                  return (
                    <div
                      key={board.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                      style={{ borderColor: "var(--border)" }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[13.5px] font-semibold truncate" style={{ color: "var(--text)" }}>
                            {board.name}
                          </span>
                          <span
                            className="text-[10.5px] px-1.5 py-0.5 rounded-full"
                            style={{ backgroundColor: "var(--surface)", color: "var(--muted)" }}
                          >
                            {board.market}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11.5px] tabular-nums">
                          <span style={{ color: "var(--muted)" }}>{board.code}</span>
                          <span style={{ color: "var(--text-2)" }}>
                            {hasQuote
                              ? board.price.toLocaleString("en-US", {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })
                              : "—"}
                          </span>
                          <span
                            className="font-semibold"
                            style={{ color: hasQuote ? (up ? "var(--bull-fg)" : "var(--bear-fg)") : "var(--muted)" }}
                          >
                            {hasQuote ? formatSignedPct(board.changePct) : "—"}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleAdd(board.id)}
                        className="h-8 px-3 rounded-full text-[12px] font-semibold shrink-0 cursor-pointer transition-transform active:scale-95"
                        style={{
                          backgroundColor: "var(--brand-soft)",
                          color: "var(--brand)",
                        }}
                      >
                        + 添加
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Floating drag preview rendered outside the transformed sheet so viewport coords match 1:1 */}
      {activeDrag && draggingBoard && (
        <div
          aria-hidden="true"
          className="fixed z-[80] pointer-events-none rounded-[13px] border px-2.5 py-2 flex items-center justify-between gap-2 shadow-2xl"
          style={{
            left: activeDrag.x - activeDrag.grabOffsetX,
            top: activeDrag.y - activeDrag.grabOffsetY,
            width: activeDrag.width,
            height: activeDrag.height,
            backgroundColor: "var(--surface)",
            borderColor: "var(--brand)",
            boxShadow: "0 14px 32px rgba(15, 23, 42, 0.22), 0 0 0 2px var(--brand-ring)",
            transform: "scale(1.03)",
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-6 h-7 grid place-items-center shrink-0" style={{ color: "var(--brand)" }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                <circle cx="9" cy="6" r="1.8" />
                <circle cx="15" cy="6" r="1.8" />
                <circle cx="9" cy="12" r="1.8" />
                <circle cx="15" cy="12" r="1.8" />
                <circle cx="9" cy="18" r="1.8" />
                <circle cx="15" cy="18" r="1.8" />
              </svg>
            </span>
            <span
              className="w-5 h-5 rounded-md text-[11px] font-bold tabular-nums grid place-items-center shrink-0"
              style={{
                backgroundColor:
                  draggingIndex >= 0 && draggingIndex < featuredLimit
                    ? "var(--brand-soft)"
                    : "var(--subtle)",
                color:
                  draggingIndex >= 0 && draggingIndex < featuredLimit
                    ? "var(--brand)"
                    : "var(--muted)",
              }}
            >
              {draggingIndex + 1}
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold truncate" style={{ color: "var(--text)" }}>
                {draggingBoard.name}
              </div>
              <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                {draggingBoard.market}
              </div>
            </div>
          </div>
          <span
            className="text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0"
            style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
          >
            拖动中
          </span>
        </div>
      )}
    </div>
  );
}
