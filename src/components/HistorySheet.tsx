"use client";

import { PublishedTime } from "@/components/PublishedTime";
import { ArticleSourceBadge } from "@/components/ArticleSourceBadge";
import React, { useEffect, useRef, useState } from "react";
import type { Article } from "@/lib/types";
import { useAppState } from "./AppProviders";
import { useSheetDragDismiss } from "./useSheetDragDismiss";
import { EditorialCover } from "./EditorialCover";

import { SavedContent } from "./SavedContent";
import { MAX_HISTORY_ITEMS } from "@/lib/reading-history";

interface HistorySheetProps {
  saved?: boolean;
  open: boolean;
  onClose: () => void;
  onCleared?: () => void;
}

export function HistorySheet({ open, onClose, onCleared, saved = false }: HistorySheetProps) {
  const { getArticleById, historyIds, bookmarks, clearHistory, openArticle } = useAppState();
  const articleIds = saved ? bookmarks : historyIds;
  const [extra, setExtra] = useState(new Map<string, Article>());
  useEffect(() => {
    if (!open) return;
    const ids = articleIds.filter((id) => !getArticleById(id));
    if (!ids.length) return;
    const controller = new AbortController();
    void (async () => {
      for (let i = 0; i < ids.length; i += MAX_HISTORY_ITEMS) {
        const params = new URLSearchParams();
        ids.slice(i, i + MAX_HISTORY_ITEMS).forEach((id) => params.append("id", id));
        const response = await fetch(`/api/articles?${params}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) continue;
        const data: { items: Article[] } = await response.json();
        if (!controller.signal.aborted)
          setExtra((prev) => {
            const next = new Map(prev);
            for (const article of data.items) next.set(article.id, article);
            return next;
          });
      }
    })().catch(() => {});
    return () => controller.abort();
  }, [open, articleIds, getArticleById]);
  const [rendered, setRendered] = useState(false);
  const [visible, setVisible] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const {
    handleProps,
    sheetTouchProps,
    sheetTransform,
    sheetTransition,
    backdropOpacity,
    backdropTransition,
  } = useSheetDragDismiss({ open, visible, onDismiss: onClose, scrollRef });

  useEffect(() => {
    if (open) {
      setRendered(true);
      setScrolled(false);
      const frame = requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
      return () => cancelAnimationFrame(frame);
    }
    setVisible(false);
    const timer = window.setTimeout(() => setRendered(false), 400);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!rendered) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector('[role="alertdialog"]')) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [rendered, onClose]);

  if (!rendered) return null;

  const historyArticles = historyIds
    .map((id) => getArticleById(id) ?? extra.get(id))
    .filter((item): item is Article => Boolean(item));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={saved ? "我的收藏" : "最近浏览"}
      className="fixed inset-0 z-50 flex items-end justify-center"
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

      <div
        {...sheetTouchProps}
        className="relative z-10 w-full md:max-w-[680px] h-[82dvh] rounded-t-[24px] overflow-hidden flex flex-col border-t md:border-x shadow-2xl"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          transform: sheetTransform,
          transition: sheetTransition,
          willChange: "transform",
        }}
      >
        <div
          {...handleProps}
          className="relative z-20 shrink-0 flex justify-center pt-2.5 pb-1.5 touch-none cursor-grab active:cursor-grabbing"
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
            className="pointer-events-none absolute left-0 right-0 top-0 z-0 h-[68px]"
            style={{
              background: "var(--sheet-veil)",
              opacity: scrolled ? 1 : 0,
              transition: "opacity 320ms var(--ease-apple)",
            }}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={saved ? "关闭我的收藏" : "关闭最近浏览"}
            className="relative z-10 px-6 py-1.5 rounded-full cursor-pointer"
          >
            <span
              className="block w-10 h-1 rounded-full"
              style={{ backgroundColor: "var(--border-strong)" }}
            />
          </button>
        </div>

        <div
          ref={scrollRef}
          onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 8)}
          className="flex-1 overflow-y-auto overscroll-contain px-4 md:px-6 pt-1 pb-[calc(32px+var(--safe-b))]"
        >
          {saved ? (
            <SavedContent onClose={onClose} extra={extra} />
          ) : (
            <>
              <div className="flex items-end justify-between gap-2 mb-4">
                <div>
                  <h2
                    className="m-0 text-[22px] font-bold tracking-[-0.02em]"
                    style={{ color: "var(--text)" }}
                  >
                    最近浏览
                  </h2>
                  <p className="m-0 mt-1 text-[12.5px]" style={{ color: "var(--muted)" }}>
                    自动保留最近阅读过的 {historyArticles.length} 篇资讯
                  </p>
                </div>
                {historyArticles.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      clearHistory();
                      onCleared?.();
                    }}
                    className="h-8 px-3 rounded-full text-[12.5px] font-medium transition-transform active:scale-95"
                    style={{ backgroundColor: "var(--subtle)", color: "var(--text-2)" }}
                  >
                    清空记录
                  </button>
                )}
              </div>

              {historyArticles.length > 0 ? (
                <div className="space-y-2.5">
                  {historyArticles.map((article) => (
                    <button
                      key={article.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        window.setTimeout(() => openArticle(article.id), 160);
                      }}
                      className="interactive-card w-full text-left rounded-[12px] border overflow-hidden flex items-stretch"
                      style={{
                        backgroundColor: "var(--bg)",
                        borderColor: "var(--border)",
                      }}
                    >
                      <div className="flex-1 min-w-0 p-3 flex flex-col justify-between gap-1.5">
                        <div
                          className="text-[14px] leading-[20px] font-semibold line-clamp-2-zh"
                          style={{ color: "var(--text)" }}
                        >
                          {article.sentiment && (
                            <span
                              className="inline-flex items-center align-[1px] mr-1.5 px-1.5 py-[0.5px] rounded-[4px] text-[10px] leading-[14px] font-semibold"
                              style={{
                                backgroundColor:
                                  article.sentiment === "bullish" ? "var(--bull-bg)" : "var(--bear-bg)",
                                color: article.sentiment === "bullish" ? "var(--bull-fg)" : "var(--bear-fg)",
                              }}
                            >
                              {article.sentiment === "bullish" ? "利好" : "利空"}
                            </span>
                          )}
                          {article.title}
                        </div>
                        <div className="flex items-center justify-between text-[11.5px] gap-2">
                          <span
                            className="flex items-center gap-1 min-w-0"
                            style={{ color: "var(--text-2)" }}
                          >
                            <ArticleSourceBadge article={article} />
                            <span className="truncate">
                              {article.source} · {article.channel}
                            </span>
                          </span>
                          <span className="shrink-0 tabular-nums" style={{ color: "var(--muted)" }}>
                            <PublishedTime article={article} />
                          </span>
                        </div>
                      </div>
                      {article.cover && (
                        <div className="w-[88px] shrink-0 self-stretch overflow-hidden">
                          <EditorialCover cover={article.cover} variant="thumb" />
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="py-16 text-center">
                  <p className="m-0 text-[14px] font-medium" style={{ color: "var(--text)" }}>
                    暂无浏览记录
                  </p>
                  <p className="m-0 mt-1.5 text-[12.5px]" style={{ color: "var(--muted)" }}>
                    点开任意新闻后，会自动保存在这里方便回看。
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
