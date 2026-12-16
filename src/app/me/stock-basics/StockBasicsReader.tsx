"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArticleBodySkeleton } from "@/components/PageSkeletons";
import {
  stockBasicsLessons,
  stockBasicsPreviewLessons,
  type StockBasicsLesson,
  type StockBasicsLessonContent,
} from "@/lib/stock-basics/catalog";
import { getLessonPracticeAction } from "@/lib/stock-basics/context-links";
import { StockBasicsExercise } from "./StockBasicsExercise";
import styles from "./stock-basics.module.css";

interface LessonResponse {
  lesson: StockBasicsLesson;
  content: StockBasicsLessonContent;
  watermark: { reference: string; issuedAt: string } | null;
  read?: boolean;
}

const MOBILE_PAGE_SIZE = 4;

const watermarkTime = new Intl.DateTimeFormat("zh-CN", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Shanghai",
});

export type StockBasicsAccessLostReason = "login_required" | "locked";

function LessonArticle({
  lesson,
  lessonIndex,
  isPreview,
  tentativePrice,
  purchaseUrl,
  prevLesson,
  nextLesson,
  onSelectLesson,
  onLessonRead,
  onAccessLost,
  onExitPreview,
  onRequestUnlock,
}: {
  lesson: StockBasicsLesson;
  lessonIndex: number;
  isPreview: boolean;
  tentativePrice: string;
  purchaseUrl: string | null;
  prevLesson: StockBasicsLesson | null;
  nextLesson: StockBasicsLesson | null;
  onSelectLesson: (lesson: StockBasicsLesson, index: number) => void;
  onLessonRead: (slug: string) => void;
  onAccessLost: (reason?: StockBasicsAccessLostReason) => void;
  onExitPreview?: () => void;
  onRequestUnlock?: () => void;
}) {
  const [result, setResult] = useState<LessonResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const { slug, title, description } = lesson;

  useEffect(() => {
    const request = new AbortController();

    async function loadLesson() {
      try {
        const response = await fetch(`/api/stock-basics/lessons/${slug}`, {
          signal: request.signal,
          cache: "no-store",
          credentials: "same-origin",
        });
        if (request.signal.aborted) return;
        if (response.status === 401 || response.status === 403) {
          const data = (await response.json().catch(() => null)) as {
            access?: string;
            code?: string;
          } | null;
          if (request.signal.aborted) return;
          const loginRequired =
            response.status === 401 ||
            data?.access === "login_required" ||
            data?.code === "unauthenticated";
          onAccessLost(loginRequired ? "login_required" : "locked");
          return;
        }
        if (!response.ok) {
          setFailed(true);
          return;
        }

        const data = (await response.json()) as LessonResponse;
        if (request.signal.aborted) return;
        setResult(data);
        if (data.read === true) {
          onLessonRead(slug);
        }
      } catch {
        if (!request.signal.aborted) setFailed(true);
      }
    }

    void loadLesson();
    return () => request.abort();
  }, [slug, onLessonRead, onAccessLost, attempt]);

  const normalizedPurchaseUrl = purchaseUrl?.trim() ? purchaseUrl.trim() : null;

  return (
    <article
      className={`${styles.article} anim-fade-soft`}
      aria-labelledby="stock-lesson-title"
      aria-busy={!result && !failed}
    >
      <header className={styles.articleHeader}>
        <div className={styles.articleEyebrow}>
          <span>第 {String(lessonIndex + 1).padStart(2, "0")} 节</span>
          {isPreview && <span className={styles.articlePreviewTag}>免费试读</span>}
        </div>
        <h2 id="stock-lesson-title">{title}</h2>
        <p>{description}</p>
      </header>
      {result ? (
        <>
          <div className={styles.prose}>
            {result.content.sections.map((section) => (
              <section key={section.title}>
                <h3>{section.title}</h3>
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </section>
            ))}
            {result.content.exercise && (
              <StockBasicsExercise exercise={result.content.exercise} />
            )}
          </div>

          {(() => {
            const practice = getLessonPracticeAction(slug);
            return (
              <aside className={styles.practiceCard} aria-label="学完实战一步">
                <div className={styles.practiceCopy}>
                  <span className={styles.practiceBadge}>{practice.badge}</span>
                  <strong>{practice.title}</strong>
                  <p>{practice.description}</p>
                </div>
                <Link href={practice.href} className={styles.practiceCta}>
                  <span>{practice.ctaLabel}</span>
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                </Link>
              </aside>
            );
          })()}

          <nav className={styles.lessonStepNav} aria-label="章节切换">
            {prevLesson ? (
              <button
                type="button"
                className={styles.stepButton}
                onClick={() => onSelectLesson(prevLesson, lessonIndex - 1)}
              >
                <span className={styles.stepLabel}>上一节</span>
                <span className={styles.stepTitle}>{prevLesson.title}</span>
              </button>
            ) : (
              <span aria-hidden="true" />
            )}
            {nextLesson ? (
              <button
                type="button"
                className={`${styles.stepButton} ${styles.stepButtonNext}`}
                onClick={() => onSelectLesson(nextLesson, lessonIndex + 1)}
              >
                <span className={styles.stepLabel}>下一节</span>
                <span className={styles.stepTitle}>{nextLesson.title}</span>
              </button>
            ) : isPreview && onRequestUnlock ? (
              <button
                type="button"
                className={`${styles.stepButton} ${styles.stepButtonNext} ${styles.stepButtonUnlock}`}
                onClick={onRequestUnlock}
              >
                <span className={styles.stepLabel}>继续学习</span>
                <span className={styles.stepTitle}>解锁完整 {stockBasicsLessons.length} 节</span>
              </button>
            ) : null}
          </nav>

          {result.watermark ? (
            <footer className={styles.watermark}>
              <span>阅读编号 {result.watermark.reference}</span>
              <time dateTime={result.watermark.issuedAt}>
                {watermarkTime.format(new Date(result.watermark.issuedAt))}
              </time>
            </footer>
          ) : isPreview ? (
            <aside className={styles.previewUnlockCard} aria-label="解锁完整课程">
              <div className={styles.previewUnlockCopy}>
                <strong>完整课程</strong>
                <p>
                  解锁完整课程即可阅读全部 {stockBasicsLessons.length} 节内容并体验 K 线与市盈率互动练习，暂定价 ¥{tentativePrice}。
                </p>
              </div>
              <div className={styles.previewUnlockActions}>
                {onRequestUnlock && (
                  <button
                    type="button"
                    className={styles.previewUnlockPrimary}
                    onClick={onRequestUnlock}
                  >
                    使用激活码解锁
                  </button>
                )}
                {onExitPreview && (
                  <button
                    type="button"
                    className={styles.previewUnlockSecondary}
                    onClick={onExitPreview}
                  >
                    返回课程定价页
                  </button>
                )}
                {normalizedPurchaseUrl && (
                  <a
                    href={normalizedPurchaseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.previewPurchaseLink}
                  >
                    前往购码
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M7 17 17 7" />
                      <path d="M7 7h10v10" />
                    </svg>
                    <span className="sr-only">（新窗口打开）</span>
                  </a>
                )}
              </div>
            </aside>
          ) : null}
        </>
      ) : failed ? (
        <div className={styles.articleState}>
          <p role="alert">暂时无法读取课文。</p>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={() => {
              setFailed(false);
              setAttempt((value) => value + 1);
            }}
          >
            重试
          </button>
        </div>
      ) : (
        <div className={styles.articleState} role="status" aria-busy="true">
          <span className="sr-only">正在加载课文…</span>
          <ArticleBodySkeleton />
        </div>
      )}
    </article>
  );
}

export function StockBasicsReader({
  mode = "full",
  lessons,
  readSlugs,
  purchaseUrl = null,
  tentativePrice = "8.88",
  onLessonRead,
  onAccessLost,
  onExitPreview,
  onRequestUnlock,
}: {
  mode?: "full" | "preview";
  lessons?: readonly StockBasicsLesson[];
  readSlugs: ReadonlySet<string>;
  purchaseUrl?: string | null;
  tentativePrice?: string;
  onLessonRead: (slug: string) => void;
  onAccessLost: (reason?: StockBasicsAccessLostReason) => void;
  onExitPreview?: () => void;
  onRequestUnlock?: () => void;
}) {
  const isPreview = mode === "preview";
  const catalogLessons =
    lessons ?? (isPreview ? stockBasicsPreviewLessons : stockBasicsLessons);
  const [lesson, setLesson] = useState<StockBasicsLesson>(() => {
    const slug = typeof window === "undefined" ? null : new URLSearchParams(location.search).get("lesson");
    return catalogLessons.find(item => item.slug === slug) ?? catalogLessons[0];
  });
  const [catalogPage, setCatalogPage] = useState(0);
  const [catalogExpanded, setCatalogExpanded] = useState(false);
  const articleRef = useRef<HTMLDivElement>(null);

  const activeIndex = Math.max(
    0,
    catalogLessons.findIndex((item) => item.slug === lesson.slug)
  );
  const activeLesson = catalogLessons[activeIndex] ?? catalogLessons[0];
  const totalPages = Math.max(1, Math.ceil(catalogLessons.length / MOBILE_PAGE_SIZE));
  const needsPagination = totalPages > 1;
  const safePage = Math.min(catalogPage, totalPages - 1);
  const pageStart = safePage * MOBILE_PAGE_SIZE;
  const pageEnd = Math.min(catalogLessons.length, pageStart + MOBILE_PAGE_SIZE);

  const readCount = catalogLessons.reduce(
    (count, item) => count + (readSlugs.has(item.slug) ? 1 : 0),
    0
  );

  const selectLesson = useCallback((item: StockBasicsLesson, index: number) => {
    setLesson(item);
    setCatalogPage(Math.floor(index / MOBILE_PAGE_SIZE));
    requestAnimationFrame(() => {
      const panel = articleRef.current;
      if (!panel) return;
      const isMobile = window.matchMedia("(max-width: 899px)").matches;
      const masthead = Array.from(
        document.querySelectorAll<HTMLElement>('[data-floating-masthead="true"]')
      ).find((el) => el.getBoundingClientRect().height > 0);
      const topClearance = masthead
        ? Math.ceil(masthead.getBoundingClientRect().bottom) + 12
        : 80;
      const rect = panel.getBoundingClientRect();
      if (isMobile || rect.top < topClearance) {
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        panel.scrollIntoView({
          behavior: reducedMotion ? "auto" : "smooth",
          block: "start",
        });
      }
      panel.focus({ preventScroll: true });
    });
  }, []);

  const prevLesson = activeIndex > 0 ? catalogLessons[activeIndex - 1] : null;
  const nextLesson =
    activeIndex < catalogLessons.length - 1 ? catalogLessons[activeIndex + 1] : null;

  return (
    <main className={styles.reader}>
      {isPreview ? (
        <section className={`${styles.previewBanner} anim-rise`} aria-label="免费试读提示">
          <div className={styles.previewBannerInfo}>
            <span className={styles.previewBadge} role="status">
              免费试读 · 前 {catalogLessons.length} 章
            </span>
            <p className={styles.previewBannerText}>
              解锁后可阅读全部 {stockBasicsLessons.length} 节完整课程（暂定价 ¥{tentativePrice}）
            </p>
          </div>
          <div className={styles.previewBannerActions}>
            {onExitPreview && (
              <button
                type="button"
                className={styles.previewBackBtn}
                onClick={onExitPreview}
              >
                返回定价页
              </button>
            )}
            {onRequestUnlock && (
              <button
                type="button"
                className={styles.previewUnlockBtn}
                onClick={onRequestUnlock}
              >
                解锁完整课程
              </button>
            )}
          </div>
        </section>
      ) : (
        <div className={`${styles.readerTitle} anim-rise`}>
          <span className={styles.unlockedBadge} role="status">
            已解锁 · {catalogLessons.length} 节 · 已读 {readCount} 节
          </span>
        </div>
      )}

      <div className={styles.readerLayout}>
        <nav
          className={`${styles.catalog} anim-rise`}
          style={{ animationDelay: "40ms" }}
          aria-labelledby="stock-basics-catalog"
        >
          <div className={styles.catalogHeader}>
            <div className={styles.catalogHeadingGroup}>
              <h2 id="stock-basics-catalog">{isPreview ? "试读目录" : "课程目录"}</h2>
              <span
                className={styles.catalogProgress}
                aria-label={`已读 ${readCount} 节，共 ${catalogLessons.length} 节`}
              >
                已读 {readCount}/{catalogLessons.length}
              </span>
            </div>
            {needsPagination && (
              <button
                type="button"
                className={styles.catalogExpandButton}
                aria-expanded={catalogExpanded}
                onClick={() => {
                  if (catalogExpanded) {
                    setCatalogPage(Math.floor(activeIndex / MOBILE_PAGE_SIZE));
                  }
                  setCatalogExpanded((prev) => !prev);
                }}
              >
                {catalogExpanded ? "分页收起" : `展开全部 ${catalogLessons.length} 节`}
              </button>
            )}
          </div>

          <ol className={styles.catalogList}>
            {catalogLessons.map((item, index) => {
              const isCurrent = item.slug === activeLesson.slug;
              const isRead = readSlugs.has(item.slug);
              const itemState = isCurrent ? "current" : isRead ? "read" : "unread";
              const hiddenOnMobilePage =
                needsPagination &&
                !catalogExpanded &&
                (index < pageStart || index >= pageEnd);

              return (
                <li
                  key={item.slug}
                  data-mobile-hidden={hiddenOnMobilePage ? "true" : undefined}
                >
                  <button
                    type="button"
                    className={styles.catalogItem}
                    data-state={itemState}
                    data-read={isRead ? "true" : "false"}
                    aria-current={isCurrent ? "true" : undefined}
                    onClick={() => selectLesson(item, index)}
                  >
                    <span className={styles.catalogItemMeta}>
                      <span className={styles.catalogIndex} aria-hidden="true">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className={styles.catalogStatusGroup}>
                        {isCurrent && (
                          <span className={styles.statusCurrent}>当前</span>
                        )}
                        {isRead ? (
                          <span className={styles.statusRead}>
                            <svg
                              width="11"
                              height="11"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="M20 6 9 17l-5-5" />
                            </svg>
                            已读
                          </span>
                        ) : (
                          <span className={styles.statusUnread}>未读</span>
                        )}
                      </span>
                    </span>
                    <span className={styles.catalogItemTitle}>{item.title}</span>
                  </button>
                </li>
              );
            })}
          </ol>

          {needsPagination && !catalogExpanded && (
            <div className={styles.catalogPager} aria-label="目录翻页">
              <button
                type="button"
                className={styles.pagerButton}
                disabled={safePage === 0}
                onClick={() => setCatalogPage((page) => Math.max(0, page - 1))}
              >
                上一页
              </button>
              <span className={styles.pagerInfo} aria-live="polite">
                第 {safePage + 1}/{totalPages} 页 · {String(pageStart + 1).padStart(2, "0")}–{String(pageEnd).padStart(2, "0")} 节
              </span>
              <button
                type="button"
                className={styles.pagerButton}
                disabled={safePage >= totalPages - 1}
                onClick={() =>
                  setCatalogPage((page) => Math.min(totalPages - 1, page + 1))
                }
              >
                下一页
              </button>
            </div>
          )}
        </nav>

        <div
          className={`${styles.lessonPanel} anim-rise`}
          style={{ animationDelay: "80ms" }}
          ref={articleRef}
          tabIndex={-1}
          aria-label="课程正文"
        >
          <LessonArticle
            key={activeLesson.slug}
            lesson={activeLesson}
            lessonIndex={activeIndex}
            isPreview={isPreview}
            tentativePrice={tentativePrice}
            purchaseUrl={purchaseUrl}
            prevLesson={prevLesson}
            nextLesson={nextLesson}
            onSelectLesson={selectLesson}
            onLessonRead={onLessonRead}
            onAccessLost={onAccessLost}
            onExitPreview={onExitPreview}
            onRequestUnlock={onRequestUnlock}
          />
        </div>
      </div>
    </main>
  );
}
