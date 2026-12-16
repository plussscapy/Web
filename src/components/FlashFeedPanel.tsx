"use client";

import React, { useMemo, useState } from "react";
import type { Article } from "@/lib/types";
import { useAppState } from "./AppProviders";
import { ArticleSourceBadge } from "./ArticleSourceBadge";
import s from "./HomeFeedClient.module.css";

interface FlashFeedPanelProps {
  articles: Article[];
}

const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;
const INITIAL_FLASH_COUNT = 24;
const FLASH_STEP = 24;

function beijingParts(iso: string | null): { dateKey: string; timeLabel: string } {
  if (!iso) return { dateKey: "unknown", timeLabel: "—" };
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return { dateKey: "unknown", timeLabel: "—" };
  const bj = new Date(ts + BEIJING_OFFSET_MS);
  const y = bj.getUTCFullYear();
  const m = String(bj.getUTCMonth() + 1).padStart(2, "0");
  const d = String(bj.getUTCDate()).padStart(2, "0");
  const hh = String(bj.getUTCHours()).padStart(2, "0");
  const mm = String(bj.getUTCMinutes()).padStart(2, "0");
  return { dateKey: `${y}-${m}-${d}`, timeLabel: `${hh}:${mm}` };
}

function formatDateHeading(dateKey: string, todayKey: string, yesterdayKey: string): string {
  if (dateKey === "unknown") return "时间未知";
  if (dateKey === todayKey) return `今天 · ${dateKey.slice(5)}`;
  if (dateKey === yesterdayKey) return `昨天 · ${dateKey.slice(5)}`;
  return `${dateKey.slice(5).replace("-", "月")}日`;
}

export function FlashFeedPanel({ articles }: FlashFeedPanelProps) {
  const { openArticle, isBookmarked } = useAppState();
  const [visibleCount, setVisibleCount] = useState(INITIAL_FLASH_COUNT);

  const sorted = useMemo(
    () =>
      [...articles].sort((a, b) => {
        const aTime = Date.parse(a.publishedAt ?? "") || 0;
        const bTime = Date.parse(b.publishedAt ?? "") || 0;
        return bTime - aTime || b.id.localeCompare(a.id);
      }),
    [articles]
  );

  const visible = sorted.slice(0, visibleCount);
  const hasMore = visibleCount < sorted.length;

  const { groups, todayKey, yesterdayKey } = useMemo(() => {
    const nowMs = Date.now();
    const tKey = new Date(nowMs + BEIJING_OFFSET_MS).toISOString().slice(0, 10);
    const yKey = new Date(nowMs - 86400000 + BEIJING_OFFSET_MS).toISOString().slice(0, 10);
    const map = new Map<string, Array<{ article: Article; timeLabel: string }>>();

    for (const article of visible) {
      const { dateKey, timeLabel } = beijingParts(article.publishedAt);
      const bucket = map.get(dateKey);
      if (bucket) bucket.push({ article, timeLabel });
      else map.set(dateKey, [{ article, timeLabel }]);
    }

    return { groups: [...map.entries()], todayKey: tKey, yesterdayKey: yKey };
  }, [visible]);

  if (sorted.length === 0) {
    return (
      <div role="status" className={s.emptyCard}>
        <h3 className={s.emptyTitle}>暂无 7×24 快讯</h3>
        <p className={s.emptyDesc}>稍后点击刷新查看最新市场与政策动态。</p>
      </div>
    );
  }

  return (
    <div className={`${s.flashWrap} anim-fade-soft`}>
      {groups.map(([dateKey, entries]) => (
        <section key={dateKey} className={s.flashGroup} aria-label={formatDateHeading(dateKey, todayKey, yesterdayKey)}>
          <header className={s.flashDateHeader}>
            <span>{formatDateHeading(dateKey, todayKey, yesterdayKey)}</span>
            <span>{entries.length} 条</span>
          </header>
          <div>
            {entries.map(({ article, timeLabel }) => {
              const saved = isBookmarked(article.id);
              const highlight = article.isLead || article.isSecondaryFocus || article.sourceTier === "primary";
              return (
                <button
                  key={article.id}
                  type="button"
                  onClick={() => openArticle(article.id)}
                  className={s.flashRow}
                >
                  <span className={s.flashTimeCol}>
                    <span>{timeLabel}</span>
                    <span
                      className={`${s.flashDot} ${highlight ? s.flashDotLead : ""}`}
                      aria-hidden="true"
                    />
                  </span>
                  <span className={s.flashContent}>
                    <h3 className={s.flashTitle}>
                      {article.sentiment && (
                        <span
                          className="inline-flex items-center align-[1px] mr-1.5 px-1.5 py-[1px] rounded-[4px] text-[10.5px] leading-[15px] font-semibold"
                          style={{
                            backgroundColor:
                              article.sentiment === "bullish" ? "var(--bull-bg)" : "var(--bear-bg)",
                            color:
                              article.sentiment === "bullish" ? "var(--bull-fg)" : "var(--bear-fg)",
                          }}
                        >
                          {article.sentiment === "bullish" ? "利好" : "利空"}
                        </span>
                      )}
                      {article.title}
                    </h3>
                    {article.excerpt && <p className={s.flashExcerpt}>{article.excerpt}</p>}
                    <span className={s.flashFooter}>
                      <ArticleSourceBadge article={article} />
                      <span className="font-medium" style={{ color: "var(--text-2)" }}>
                        {article.source}
                      </span>
                      <span>· {article.channel}</span>
                      {saved && <span style={{ color: "var(--brand)" }}>· 已收藏</span>}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}

      {hasMore && (
        <button
          type="button"
          className={s.loadMoreBtn}
          onClick={() => setVisibleCount((prev) => prev + FLASH_STEP)}
        >
          加载更多快讯（剩余 {sorted.length - visibleCount} 条）
        </button>
      )}
    </div>
  );
}
