"use client";

import { CourseBookIcon } from "@/components/CourseBookIcon";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from "react";
import { useAppState } from "@/components/AppProviders";
import { FloatingMastheadShell } from "@/components/FloatingMastheadShell";
import {
  stockBasicsLessons,
  stockBasicsPreviewLessons,
} from "@/lib/stock-basics/catalog";
import {
  StockBasicsReader,
  type StockBasicsAccessLostReason,
} from "./StockBasicsReader";
import styles from "./stock-basics.module.css";

type Access = "checking" | "login_required" | "locked" | "active" | "unavailable";
const courseApi = "/api/stock-basics";
const loginReturnHref = "/me/auth?mode=login&returnTo=%2Fme%2Fstock-basics";
const TENTATIVE_PRICE = "8.88";

function normalizeReadSlugs(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    if (typeof item === "string" && item.length > 0 && !seen.has(item)) {
      seen.add(item);
      result.push(item);
    }
  }
  return result;
}

function CourseHeader({
  showBack = false,
  showInfo = true,
  focusTitle = false,
  onBack,
  backLabel = "返回我的",
}: {
  showBack?: boolean;
  showInfo?: boolean;
  focusTitle?: boolean;
  onBack?: () => void;
  backLabel?: string;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const infoRef = useRef<HTMLDialogElement>(null);
  const infoTriggerRef = useRef<HTMLButtonElement>(null);
  const [infoOpen, setInfoOpen] = useState(false);

  useEffect(() => {
    if (focusTitle) titleRef.current?.focus({ preventScroll: true });
  }, [focusTitle]);

  useStockDialog({
    dialogRef: infoRef,
    open: infoOpen,
    returnFocusRef: infoTriggerRef,
  });

  const backIcon = (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m15 18-6-6 6-6" />
    </svg>
  );

  return (
    <>
      <FloatingMastheadShell
        shellClassName={styles.topbarShell}
        frameClassName={styles.topbarFrame}
        trackScroll={showBack}
      >
        {showBack &&
          (onBack ? (
            <button
              type="button"
              className={`${styles.headerBack} floating-masthead-btn`}
              aria-label={backLabel}
              onClick={onBack}
            >
              {backIcon}
            </button>
          ) : (
            <Link
              className={`${styles.headerBack} floating-masthead-btn`}
              href="/me"
              aria-label={backLabel}
            >
              {backIcon}
            </Link>
          ))}
        {showBack ? (
          <h1
            className={`${styles.headerTitle} floating-masthead-title`}
            ref={titleRef}
            tabIndex={-1}
          >
            股票基础知识
          </h1>
        ) : (
          <span className={`${styles.headerTitle} floating-masthead-title`}>
            股票基础知识
          </span>
        )}
        {showBack && showInfo && (
          <button
            ref={infoTriggerRef}
            type="button"
            className={`${styles.headerInfo} floating-masthead-btn`}
            aria-label="课程说明"
            aria-haspopup="dialog"
            aria-controls="stock-course-info"
            onClick={() => setInfoOpen(true)}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 11v5" />
              <path d="M12 8h.01" strokeWidth="2.4" />
            </svg>
          </button>
        )}
      </FloatingMastheadShell>
      {showBack && showInfo && (
        <dialog
          ref={infoRef}
          className={styles.dialog}
          id="stock-course-info"
          aria-labelledby="stock-course-info-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) setInfoOpen(false);
          }}
          onCancel={(event) => {
            event.preventDefault();
            setInfoOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              event.stopPropagation();
              setInfoOpen(false);
            }
          }}
        >
          <div className={styles.dialogSurface}>
            <div className={styles.sheetHandle} aria-hidden="true" />
            <div className={`${styles.dialogHeader} ${styles.dialogHeaderCompact}`}>
              <h2 id="stock-course-info-title">课程说明</h2>
              <button
                type="button"
                className={styles.closeButton}
                aria-label="关闭课程说明"
                onClick={() => setInfoOpen(false)}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="m6 6 12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
            <div className={styles.infoBody}>
              <p className={styles.infoText}>
                共 {stockBasicsLessons.length} 节体系化入门课，从看行情与交易规则起步，循序涵盖财报阅读、估值比较、ETF 配置与投资风险，并配有 K 线与市盈率互动练习。
              </p>
              <div className={styles.oneTimeNotice}>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 16v-4" />
                  <path d="M12 8h.01" />
                </svg>
                <p>激活后与当前见势账号绑定，登录同一账号即可随时回看全部内容。</p>
              </div>
            </div>
          </div>
        </dialog>
      )}
    </>
  );
}

function LockedBackdrop() {
  return (
    <div className={styles.blurredPage} inert aria-hidden="true">
      <div className={styles.backdropBody}>
        <aside className={styles.previewRail}>
          <p>课程目录</p>
          {stockBasicsPreviewLessons.map((lesson) => (
            <p key={lesson.slug}>{lesson.title}</p>
          ))}
        </aside>
        <div className={styles.previewContent}>
          {stockBasicsPreviewLessons.map((lesson, index) => (
            <div className={styles.previewLesson} key={lesson.slug}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <strong>{lesson.title}</strong>
            </div>
          ))}
          <div className={styles.previewArticle}>
            <span />
            <span />
            <span />
          </div>
        </div>
      </div>
    </div>
  );
}

function CourseHeading({ title, icon = "book" }: { title: string; icon?: "book" | "account" }) {
  return (
    <>
      <span className={styles.lockIcon}>
        {icon === "account" ? (
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="8" r="4" />
            <path d="M5 20a7 7 0 0 1 14 0" />
          </svg>
        ) : (
          <CourseBookIcon size={22} />
        )}
      </span>
      <h1 className={styles.lockTitle}>{title}</h1>
    </>
  );
}

function useStockDialog({
  dialogRef,
  open,
  returnFocusRef,
  initialFocusRef,
  onUnmount,
}: {
  dialogRef: RefObject<HTMLDialogElement | null>;
  open: boolean;
  returnFocusRef: RefObject<HTMLElement | null>;
  initialFocusRef?: RefObject<HTMLElement | null>;
  onUnmount?: () => void;
}) {
  const onUnmountRef = useRef(onUnmount);
  onUnmountRef.current = onUnmount;
  const wasOpenRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const viewport = window.visualViewport;
    function fitViewport() {
      if (!viewport || !dialog) return;
      const keyboardInset = Math.max(
        0,
        window.innerHeight - viewport.height - viewport.offsetTop
      );
      dialog.style.setProperty("--stock-viewport-height", `${viewport.height}px`);
      dialog.style.setProperty("--stock-viewport-top", `${viewport.offsetTop}px`);
      dialog.style.setProperty("--stock-viewport-bottom", `${keyboardInset}px`);
      dialog.style.setProperty(
        "--stock-sheet-safe-bottom",
        keyboardInset > 80 ? "0px" : "env(safe-area-inset-bottom, 0px)"
      );
    }

    fitViewport();
    viewport?.addEventListener("resize", fitViewport);
    viewport?.addEventListener("scroll", fitViewport);
    window.addEventListener("resize", fitViewport);
    return () => {
      viewport?.removeEventListener("resize", fitViewport);
      viewport?.removeEventListener("scroll", fitViewport);
      window.removeEventListener("resize", fitViewport);
      onUnmountRef.current?.();
      if (dialog.open) dialog.close();
    };
  }, [dialogRef]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      wasOpenRef.current = true;
      if (!dialog.open) {
        dialog.showModal();
        initialFocusRef?.current?.focus({ preventScroll: true });
      }
      return;
    }

    if (dialog.open) dialog.close();
    if (!wasOpenRef.current) return;
    wasOpenRef.current = false;
    const frame = requestAnimationFrame(() =>
      returnFocusRef.current?.focus({ preventScroll: true })
    );
    return () => cancelAnimationFrame(frame);
  }, [dialogRef, open, returnFocusRef, initialFocusRef]);
}

function LoginGate({ notice }: { notice: string | null }) {
  return (
    <main className={styles.lockOverlay}>
      <div className={`${styles.lockCard} anim-card-swap`}>
        <CourseHeading title="请登录" icon="account" />
        <p role={notice ? "alert" : undefined}>
          {notice ?? `登录见势账号后，即可激活课程或直接阅读全部 ${stockBasicsLessons.length} 节内容。`}
        </p>
        <Link href={loginReturnHref} className={styles.primaryButton}>
          去登录
        </Link>
        <Link href="/me" className={styles.secondaryButton}>
          返回我的
        </Link>
      </div>
    </main>
  );
}

function ActivationDialog({
  open,
  returnFocusRef,
  maskedEmail,
  onClose,
  onActivated,
  onLoginRequired,
}: {
  open: boolean;
  returnFocusRef: RefObject<HTMLElement | null>;
  maskedEmail: string | null;
  onClose: () => void;
  onActivated: () => void;
  onLoginRequired: (message?: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const submissionRef = useRef<AbortController | null>(null);
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ message: string; field: boolean } | null>(null);
  const [canPaste, setCanPaste] = useState(false);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

  useEffect(() => {
    setCanPaste(
      typeof navigator !== "undefined" &&
        typeof navigator.clipboard?.readText === "function"
    );
  }, []);

  function dismissDialog() {
    if (!submissionRef.current) setCode("");
    setError(null);
    setPasteNotice(null);
    onClose();
  }

  useStockDialog({
    dialogRef,
    open,
    returnFocusRef,
    initialFocusRef: codeRef,
    onUnmount: () => {
      submissionRef.current?.abort();
    },
  });

  async function handlePaste() {
    if (pending) return;
    try {
      const text = await navigator.clipboard.readText();
      const trimmed = text.trim();
      if (!trimmed) {
        setPasteNotice("剪贴板暂无内容，请手动输入激活码。");
        codeRef.current?.focus();
        return;
      }
      setCode(trimmed.slice(0, 100));
      setError(null);
      setPasteNotice(null);
      codeRef.current?.focus();
    } catch {
      setPasteNotice("无法读取剪贴板，请直接手动粘贴或输入。");
      codeRef.current?.focus();
    }
  }

  async function redeem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submissionRef.current || !code.trim()) return;

    const submission = new AbortController();
    submissionRef.current = submission;
    setPending(true);
    setError(null);
    setPasteNotice(null);

    try {
      const response = await fetch(courseApi, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
        signal: submission.signal,
        cache: "no-store",
        credentials: "same-origin",
      });
      const data = (await response.json().catch(() => null)) as {
        access?: string;
        code?: string;
        error?: string;
      } | null;
      if (submission.signal.aborted) return;

      if (
        response.status === 401 ||
        data?.access === "login_required" ||
        data?.code === "unauthenticated"
      ) {
        if (dialogRef.current?.open) dialogRef.current.close();
        setCode("");
        setError(null);
        setPasteNotice(null);
        onClose();
        onLoginRequired(
          typeof data?.error === "string" && data.error.trim()
            ? data.error.trim()
            : "请登录后再激活课程。"
        );
        return;
      }

      if (response.ok && data?.access === "active") {
        onActivated();
        return;
      }

      const field = response.status === 400;
      setError({
        field,
        message: data?.error ?? "暂时无法验证激活码，请稍后重试。",
      });
      if (field) codeRef.current?.focus();
    } catch {
      if (!submission.signal.aborted) {
        setError({ field: false, message: "网络连接失败，请重试。" });
      }
    } finally {
      submissionRef.current = null;
      if (!submission.signal.aborted) setPending(false);
    }
  }

  const describedBy = error
    ? "stock-code-error"
    : pasteNotice
      ? "stock-code-paste-hint"
      : undefined;

  return (
    <dialog
      ref={dialogRef}
      id="stock-activation-dialog"
      className={styles.dialog}
      aria-labelledby="stock-activation-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          dismissDialog();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        dismissDialog();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          event.stopPropagation();
          dismissDialog();
        }
      }}
    >
      <div className={styles.dialogSurface}>
        <div className={styles.sheetHandle} aria-hidden="true" />
        <form className={styles.dialogForm} onSubmit={redeem}>
          <div className={styles.dialogHeader}>
            <div>
              <h2 id="stock-activation-title">兑换课程激活码</h2>
              <p className={styles.dialogSubtitle}>输入激活码解锁《股票基础知识》</p>
            </div>
            <button
              type="button"
              className={styles.closeButton}
              aria-label="关闭激活弹窗"
              onClick={dismissDialog}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </div>

          <div className={styles.fieldGroup}>
            <label htmlFor="stock-activation-code" className={styles.fieldLabel}>
              课程激活码
            </label>
            <div className={styles.codeInputRow}>
              <input
                id="stock-activation-code"
                ref={codeRef}
                type="text"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={100}
                value={code}
                required
                readOnly={pending}
                placeholder="请输入或粘贴完整激活码"
                aria-invalid={error?.field || undefined}
                aria-describedby={describedBy}
                className={styles.codeInput}
                onChange={(event) => {
                  setCode(event.target.value);
                  setError(null);
                  setPasteNotice(null);
                }}
              />
              {canPaste && (
                <button
                  type="button"
                  className={styles.pasteButton}
                  disabled={pending}
                  onClick={handlePaste}
                >
                  粘贴
                </button>
              )}
            </div>
            {error && (
              <p id="stock-code-error" className={styles.fieldError} role="alert">
                {error.message}
              </p>
            )}
            {!error && pasteNotice && (
              <p id="stock-code-paste-hint" className={styles.pasteHint} role="status">
                {pasteNotice}
              </p>
            )}
            {pending && (
              <p className="sr-only" role="status">
                正在验证激活码
              </p>
            )}
          </div>

          <div className={styles.oneTimeNotice}>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 16v-4" />
              <path d="M12 8h.01" />
            </svg>
            <p>
              每个激活码仅限一次性兑换使用，激活成功后与当前见势账号绑定，无法重复使用或转移。
            </p>
          </div>

          {maskedEmail && (
            <div className={styles.accountRow}>
              <span className={styles.accountLabel}>到账账号</span>
              <span className={styles.accountValue}>{maskedEmail}</span>
            </div>
          )}

          <button
            type="submit"
            className={styles.primaryButton}
            disabled={pending || !code.trim()}
          >
            {pending ? "验证中…" : "确认兑换并解锁"}
          </button>
        </form>
      </div>
    </dialog>
  );
}

function ActivationGate({
  purchaseUrl,
  maskedEmail,
  onStartPreview,
  onActivated,
  onLoginRequired,
}: {
  purchaseUrl: string | null;
  maskedEmail: string | null;
  onStartPreview: () => void;
  onActivated: () => void;
  onLoginRequired: (message?: string) => void;
}) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const normalizedPurchaseUrl = purchaseUrl?.trim() ? purchaseUrl.trim() : null;

  return (
    <div className={styles.lockedPage}>
      <CourseHeader showBack />

      <main className={styles.showcase}>
        <header className={`${styles.introHeader} anim-rise`}>
          <span className={styles.courseEmblem} aria-hidden="true">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.95"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 7v14" />
              <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" />
            </svg>
          </span>
          <p className={styles.introSubtitle}>
            从股票交易和读行情入门，学会看财报、比较估值、理解 ETF 和投资风险。
          </p>
        </header>

        <section
          className={`${styles.offerCard} anim-rise`}
          style={{ animationDelay: "60ms" }}
          aria-labelledby="stock-offer-heading"
        >
          <div className={styles.priceHeader}>
            <div className={styles.priceInfo}>
              <span id="stock-offer-heading" className={styles.offerLabel}>
                完整入门课
              </span>
              <span className={styles.offerCaption}>
                解锁全部 {stockBasicsLessons.length} 节
              </span>
            </div>
            <div className={styles.priceCluster}>
              <div
                className={styles.priceValue}
                aria-label={`暂定标价人民币 ${TENTATIVE_PRICE} 元`}
              >
                <span className={styles.priceCurrency} aria-hidden="true">
                  ¥
                </span>
                <span className={styles.priceAmount}>{TENTATIVE_PRICE}</span>
              </div>
              <span className={styles.priceTag}>暂定价</span>
            </div>
          </div>

          <ul className={styles.perkList}>
            <li>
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
                <path d="M20 6 9 17l-5-5" />
              </svg>
              <span>K 线与市盈率互动练习</span>
            </li>
            <li>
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
                <path d="M20 6 9 17l-5-5" />
              </svg>
              <span>绑定见势账号，不限次阅读</span>
            </li>
          </ul>

          <div className={styles.redeemSection}>
            <button
              ref={triggerRef}
              type="button"
              aria-haspopup="dialog"
              aria-controls="stock-activation-dialog"
              className={styles.redeemTrigger}
              onClick={() => setDialogOpen(true)}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="7.5" cy="15.5" r="4.5" />
                <path d="m21 2-9.6 9.6" />
                <path d="m15.5 7.5 3 3L22 7l-3-3" />
              </svg>
              使用激活码兑换
            </button>

            <button
              type="button"
              className={styles.previewTrigger}
              onClick={onStartPreview}
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
                <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
              </svg>
              免费试读前 {stockBasicsPreviewLessons.length} 章
            </button>
          </div>

          <div className={styles.purchaseFooter}>
            <span className={styles.purchaseLead}>还没有激活码？</span>
            {normalizedPurchaseUrl ? (
              <a
                href={normalizedPurchaseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.purchaseAction}
              >
                前往购码
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M7 17 17 7" />
                  <path d="M7 7h10v10" />
                </svg>
                <span className="sr-only">（新窗口打开）</span>
              </a>
            ) : (
              <span className={styles.purchasePending}>购码链接待开放</span>
            )}
          </div>
        </section>
      </main>

      <ActivationDialog
        open={dialogOpen}
        returnFocusRef={triggerRef}
        maskedEmail={maskedEmail}
        onClose={() => setDialogOpen(false)}
        onActivated={onActivated}
        onLoginRequired={onLoginRequired}
      />
    </div>
  );
}

export function StockBasicsCourse() {
  const { account, authRevision, refreshAuth } = useAppState();
  const [access, setAccess] = useState<Access>("checking");
  const [checkedAuthRevision, setCheckedAuthRevision] = useState(authRevision);
  const [purchaseUrl, setPurchaseUrl] = useState<string | null>(null);
  const [readSlugs, setReadSlugs] = useState<string[]>([]);
  const [previewMode, setPreviewMode] = useState(false);
  const [previewUnlockOpen, setPreviewUnlockOpen] = useState(false);
  const [loginNotice, setLoginNotice] = useState<string | null>(null);
  const [checkCount, setCheckCount] = useState(0);
  const focusOnActivation = useRef(false);
  const focusOnPreviewEnter = useRef(false);
  const previewUnlockReturnRef = useRef<HTMLElement | null>(null);
  const accessRequestIdRef = useRef(0);
  const authRevisionRef = useRef(authRevision);
  authRevisionRef.current = authRevision;
  const accessRef = useRef<Access>(access);
  accessRef.current = access;
  const lastAuthRevisionRef = useRef(authRevision);

  const refreshAccess = useCallback(() => {
    accessRequestIdRef.current += 1;
    focusOnActivation.current = false;
    focusOnPreviewEnter.current = false;
    setLoginNotice(null);
    setPurchaseUrl(null);
    setPreviewMode(false);
    setPreviewUnlockOpen(false);
    setAccess("checking");
    setCheckCount((count) => count + 1);
  }, []);

  const handleLessonRead = useCallback(
    (slug: string) => {
      if (authRevision !== authRevisionRef.current) return;
      setReadSlugs((prev) => (prev.includes(slug) ? prev : [...prev, slug]));
    },
    [authRevision]
  );

  const handleStartPreview = useCallback(() => {
    if (authRevision !== authRevisionRef.current) return;
    focusOnPreviewEnter.current = true;
    setPreviewUnlockOpen(false);
    setPreviewMode(true);
    window.scrollTo({ top: 0 });
  }, [authRevision]);

  const handleExitPreview = useCallback(() => {
    focusOnPreviewEnter.current = false;
    setPreviewUnlockOpen(false);
    setPreviewMode(false);
  }, []);

  const handleOpenPreviewUnlock = useCallback(() => {
    previewUnlockReturnRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPreviewUnlockOpen(true);
  }, []);

  const handleClosePreviewUnlock = useCallback(() => {
    setPreviewUnlockOpen(false);
  }, []);

  const handleActivated = useCallback(() => {
    if (authRevision !== authRevisionRef.current) return;
    accessRequestIdRef.current += 1;
    focusOnPreviewEnter.current = false;
    setLoginNotice(null);
    setPurchaseUrl(null);
    setPreviewMode(false);
    setPreviewUnlockOpen(false);
    setCheckedAuthRevision(authRevision);
    focusOnActivation.current = true;
    setAccess("active");
  }, [authRevision]);

  const handleActivationLoginRequired = useCallback(
    (message?: string) => {
      if (authRevision !== authRevisionRef.current) return;
      accessRequestIdRef.current += 1;
      focusOnActivation.current = false;
      focusOnPreviewEnter.current = false;
      setPurchaseUrl(null);
      setReadSlugs([]);
      setPreviewMode(false);
      setPreviewUnlockOpen(false);
      setLoginNotice(message ?? "请登录后再激活课程。");
      setCheckedAuthRevision(authRevision);
      setAccess("login_required");
      void refreshAuth();
    },
    [authRevision, refreshAuth]
  );

  const handleReaderAccessLost = useCallback(
    (reason?: StockBasicsAccessLostReason) => {
      if (authRevision !== authRevisionRef.current) return;
      setPreviewMode(false);
      setPreviewUnlockOpen(false);
      if (reason === "login_required") {
        setReadSlugs([]);
      }
      refreshAccess();
      if (reason === "login_required") {
        void refreshAuth();
      }
    },
    [authRevision, refreshAccess, refreshAuth]
  );

  useEffect(() => {
    if (lastAuthRevisionRef.current !== authRevision) {
      lastAuthRevisionRef.current = authRevision;
      focusOnActivation.current = false;
      focusOnPreviewEnter.current = false;
      setPurchaseUrl(null);
      setReadSlugs([]);
      setPreviewMode(false);
      setPreviewUnlockOpen(false);
      if (accessRef.current !== "login_required") {
        setAccess("checking");
      }
    }

    const requestId = ++accessRequestIdRef.current;
    const capturedAuthRevision = authRevision;
    const check = new AbortController();

    async function loadAccess() {
      try {
        const response = await fetch(courseApi, {
          signal: check.signal,
          cache: "no-store",
          credentials: "same-origin",
        });
        const data = (await response.json().catch(() => null)) as {
          access?: string;
          purchaseUrl?: string | null;
          readSlugs?: unknown;
        } | null;

        if (
          check.signal.aborted ||
          requestId !== accessRequestIdRef.current ||
          capturedAuthRevision !== authRevisionRef.current
        ) {
          return;
        }

        setCheckedAuthRevision(capturedAuthRevision);

        if ((response.ok || response.status === 401) && data?.access === "login_required") {
          setPurchaseUrl(null);
          setReadSlugs([]);
          setPreviewMode(false);
          setPreviewUnlockOpen(false);
          setAccess("login_required");
          return;
        }

        if (response.ok && (data?.access === "active" || data?.access === "locked")) {
          setLoginNotice(null);
          const nextPurchaseUrl =
            data.access === "locked" &&
            typeof data.purchaseUrl === "string" &&
            data.purchaseUrl.trim()
              ? data.purchaseUrl.trim()
              : null;
          setPurchaseUrl(nextPurchaseUrl);
          setReadSlugs(normalizeReadSlugs(data.readSlugs));
          if (data.access === "active") {
            setPreviewMode(false);
            setPreviewUnlockOpen(false);
          }
          setAccess(data.access);
          return;
        }

        setPurchaseUrl(null);
        setReadSlugs([]);
        setPreviewMode(false);
        setPreviewUnlockOpen(false);
        setAccess("unavailable");
      } catch {
        if (
          check.signal.aborted ||
          requestId !== accessRequestIdRef.current ||
          capturedAuthRevision !== authRevisionRef.current
        ) {
          return;
        }
        setCheckedAuthRevision(capturedAuthRevision);
        setPurchaseUrl(null);
        setReadSlugs([]);
        setPreviewMode(false);
        setPreviewUnlockOpen(false);
        setAccess("unavailable");
      }
    }

    void loadAccess();
    return () => check.abort();
  }, [checkCount, authRevision]);

  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        refreshAccess();
      }
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, [refreshAccess]);

  const effectiveAccess: Access =
    checkedAuthRevision !== authRevision && access !== "login_required"
      ? "checking"
      : access;
  const effectiveReadSlugs = checkedAuthRevision === authRevision ? readSlugs : [];
  const effectivePreviewMode =
    effectiveAccess === "locked" && checkedAuthRevision === authRevision && previewMode;
  const readSlugSet = useMemo(() => new Set(effectiveReadSlugs), [effectiveReadSlugs]);
  const maskedEmail = account?.maskedEmail?.trim() || null;

  if (effectiveAccess === "active") {
    return (
      <>
        <CourseHeader showBack focusTitle={focusOnActivation.current} />
        <StockBasicsReader
          key={`${authRevision}-full`}
          mode="full"
          lessons={stockBasicsLessons}
          readSlugs={readSlugSet}
          onLessonRead={handleLessonRead}
          onAccessLost={handleReaderAccessLost}
        />
      </>
    );
  }

  if (effectiveAccess === "locked" && effectivePreviewMode) {
    return (
      <>
        <CourseHeader
          showBack
          focusTitle={focusOnPreviewEnter.current}
          onBack={handleExitPreview}
          backLabel="返回课程介绍"
        />
        <StockBasicsReader
          key={`${authRevision}-preview`}
          mode="preview"
          lessons={stockBasicsPreviewLessons}
          readSlugs={readSlugSet}
          purchaseUrl={purchaseUrl}
          tentativePrice={TENTATIVE_PRICE}
          onLessonRead={handleLessonRead}
          onAccessLost={handleReaderAccessLost}
          onExitPreview={handleExitPreview}
          onRequestUnlock={handleOpenPreviewUnlock}
        />
        <ActivationDialog
          open={previewUnlockOpen}
          returnFocusRef={previewUnlockReturnRef}
          maskedEmail={maskedEmail}
          onClose={handleClosePreviewUnlock}
          onActivated={handleActivated}
          onLoginRequired={handleActivationLoginRequired}
        />
      </>
    );
  }

  if (effectiveAccess === "locked") {
    return (
      <ActivationGate
        key={authRevision}
        purchaseUrl={purchaseUrl}
        maskedEmail={maskedEmail}
        onStartPreview={handleStartPreview}
        onActivated={handleActivated}
        onLoginRequired={handleActivationLoginRequired}
      />
    );
  }

  return (
    <div className={styles.gate}>
      <LockedBackdrop />
      <CourseHeader showBack showInfo={false} />
      {effectiveAccess === "login_required" ? (
        <LoginGate notice={loginNotice} />
      ) : (
        <main className={styles.lockOverlay}>
          <div className={`${styles.lockCard} anim-card-swap`}>
            {effectiveAccess === "checking" ? (
              <div role="status" aria-busy="true" className={styles.checkingState}>
                <CourseHeading title="正在检查课程权限…" />
                <div className={styles.checkingSkeleton} aria-hidden="true">
                  <div className="skeleton-shimmer h-3.5 w-[82%] mx-auto rounded-md" />
                  <div className="skeleton-shimmer h-3.5 w-[64%] mx-auto rounded-md" />
                  <div className="skeleton-shimmer h-11 w-full rounded-full mt-1" />
                </div>
              </div>
            ) : (
              <>
                <CourseHeading title="课程暂时无法打开" />
                <p>暂时无法验证课程权限，请稍后重试。</p>
                <button
                  type="button"
                  className={styles.primaryButton}
                  onClick={refreshAccess}
                >
                  重新加载
                </button>
              </>
            )}
            <Link href="/me" className={styles.secondaryButton}>
              返回我的
            </Link>
          </div>
        </main>
      )}
    </div>
  );
}
