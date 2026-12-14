"use client";

import React, { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAppState } from "@/components/AppProviders";
import { FloatingMastheadShell } from "@/components/FloatingMastheadShell";
import { GlassToast } from "@/components/GlassToast";
import { EmailAutocompleteInput } from "@/components/auth/EmailAutocompleteInput";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { MIN_PASSWORD_LENGTH, setMeFlashToast } from "@/components/auth/types";

function Chevron({ open }: { open: boolean }) {
  return (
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
      style={{
        color: "var(--muted)",
        transform: open ? "rotate(90deg)" : "rotate(0deg)",
        transition: "transform 260ms var(--ease-apple)",
      }}
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="inline-block w-4 h-4 rounded-full border-2 border-current border-t-transparent anim-spin"
    />
  );
}

function isValidEmailFormat(email: string): boolean {
  const trimmed = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

function formatRetryError(error: string, retryAfter?: number): string {
  if (typeof retryAfter === "number" && retryAfter > 0 && !/\d/.test(error)) {
    return `${error}（约 ${Math.ceil(retryAfter)} 秒后可重试）`;
  }
  return error;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type ConfirmAction = "logout" | "logout-others" | null;

export default function AccountSecurityPage() {
  const router = useRouter();
  const {
    authStatus,
    account,
    authRevision,
    cloudSyncMode,
    syncingState,
    refreshAuth,
    changePassword,
    changeEmail,
    logout,
    logoutOthers,
    deleteAccount,
  } = useAppState();

  const [openPanel, setOpenPanel] = useState<"password" | "email" | null>(null);

  // Change password state
  const [pwdCurrent, setPwdCurrent] = useState("");
  const [pwdNew, setPwdNew] = useState("");
  const [pwdConfirm, setPwdConfirm] = useState("");
  const [pwdPending, setPwdPending] = useState(false);
  const [pwdError, setPwdError] = useState<string | null>(null);

  // Change email state
  const [emailCurrentPwd, setEmailCurrentPwd] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [emailPending, setEmailPending] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);

  // Device logout confirmation state
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [devicePending, setDevicePending] = useState(false);
  const [deviceError, setDeviceError] = useState<string | null>(null);

  // Permanent account deletion modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirmed, setDeleteConfirmed] = useState(false);
  const [deletePending, setDeletePending] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteErrorCode, setDeleteErrorCode] = useState<string | null>(null);

  const deleteTriggerRef = useRef<HTMLButtonElement>(null);
  const deleteDialogRef = useRef<HTMLDivElement>(null);
  const deletePendingRef = useRef(false);
  const deleteSucceededRef = useRef(false);
  const lastAuthRevisionRef = useRef(authRevision);
  const lastMaskedEmailRef = useRef<string | null>(account?.maskedEmail ?? null);

  // Top-center toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const showToast = (msg: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToastMessage(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 8000);
  };

  const closeDeleteModal = (restoreFocus = true) => {
    if (deletePendingRef.current) return;
    setDeleteModalOpen(false);
    setDeletePassword("");
    setDeleteConfirmed(false);
    setDeleteError(null);
    setDeleteErrorCode(null);
    if (restoreFocus) {
      requestAnimationFrame(() => {
        deleteTriggerRef.current?.focus({ preventScroll: true });
      });
    }
  };

  // Invalidate & close open confirmation modals immediately if active account identity switches.
  useEffect(() => {
    const currentMaskedEmail = account?.maskedEmail ?? null;
    const identityChanged =
      lastAuthRevisionRef.current !== authRevision ||
      (lastMaskedEmailRef.current !== null &&
        currentMaskedEmail !== null &&
        lastMaskedEmailRef.current !== currentMaskedEmail) ||
      (lastMaskedEmailRef.current !== null && currentMaskedEmail === null);

    lastAuthRevisionRef.current = authRevision;
    lastMaskedEmailRef.current = currentMaskedEmail;

    if (!identityChanged) return;

    setConfirmAction(null);
    if (deleteModalOpen && !deleteSucceededRef.current) {
      setDeleteModalOpen(false);
      setDeletePassword("");
      setDeleteConfirmed(false);
      setDeleteError(null);
      setDeleteErrorCode(null);
      if (currentMaskedEmail) {
        showToast("当前登录账号已变更，已自动关闭注销确认窗口");
      }
    }
  }, [authRevision, account?.maskedEmail, deleteModalOpen]);

  useEffect(() => {
    if (!confirmAction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !devicePending) setConfirmAction(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmAction, devicePending]);

  // Accessible focus management, focus trap, Escape dismiss, and body scroll lock for Delete Account modal
  useEffect(() => {
    if (!deleteModalOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusFrame = requestAnimationFrame(() => {
      deleteDialogRef.current?.focus({ preventScroll: true });
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.isComposing) {
        e.preventDefault();
        if (!deletePendingRef.current) {
          closeDeleteModal(true);
        }
        return;
      }

      if (e.key === "Tab" && deleteDialogRef.current) {
        const focusables = Array.from(
          deleteDialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null);

        if (focusables.length === 0) {
          e.preventDefault();
          deleteDialogRef.current.focus();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (e.shiftKey) {
          if (!active || active === first || !deleteDialogRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !deleteDialogRef.current.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(focusFrame);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [deleteModalOpen]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const togglePanel = (panel: "password" | "email") => {
    setOpenPanel((prev) => (prev === panel ? null : panel));
    setPwdError(null);
    setEmailError(null);
  };

  const handleChangePassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pwdPending) return;
    setPwdError(null);

    if (!pwdCurrent) {
      setPwdError("请输入当前密码。");
      return;
    }
    if (pwdNew.length < MIN_PASSWORD_LENGTH) {
      setPwdError(`新密码长度至少需要 ${MIN_PASSWORD_LENGTH} 位。`);
      return;
    }
    if (pwdNew !== pwdConfirm) {
      setPwdError("两次输入的新密码不一致，请重新核对。");
      return;
    }
    if (pwdNew === pwdCurrent) {
      setPwdError("新密码不能与当前密码相同。");
      return;
    }

    setPwdPending(true);
    try {
      const result = await changePassword({
        currentPassword: pwdCurrent,
        newPassword: pwdNew,
      });
      if (!result.ok) {
        setPwdError(result.error);
        return;
      }
      setPwdCurrent("");
      setPwdNew("");
      setPwdConfirm("");
      setOpenPanel(null);
      showToast("密码已更新");
    } finally {
      setPwdPending(false);
    }
  };

  const handleChangeEmail = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (emailPending) return;
    setEmailError(null);

    const trimmedEmail = newEmail.trim();
    if (!emailCurrentPwd) {
      setEmailError("请输入当前密码以确认身份。");
      return;
    }
    if (!isValidEmailFormat(trimmedEmail)) {
      setEmailError("请输入有效的新邮箱地址。");
      return;
    }

    setEmailPending(true);
    try {
      const result = await changeEmail({
        currentPassword: emailCurrentPwd,
        newEmail: trimmedEmail,
      });
      if (!result.ok) {
        setEmailError(result.error);
        return;
      }
      setEmailCurrentPwd("");
      setNewEmail("");
      setOpenPanel(null);
      showToast("登录邮箱已更新");
    } finally {
      setEmailPending(false);
    }
  };

  const handleConfirmDeviceAction = async () => {
    if (!confirmAction || devicePending) return;
    setDevicePending(true);
    setDeviceError(null);

    try {
      if (confirmAction === "logout-others") {
        const result = await logoutOthers();
        if (!result.ok) {
          setDeviceError(result.error);
          setConfirmAction(null);
          return;
        }
        setConfirmAction(null);
        showToast("已退出其他设备的登录状态");
      } else {
        const result = await logout();
        if (!result.ok) {
          setDeviceError(result.error);
          setConfirmAction(null);
          return;
        }
        setConfirmAction(null);
        setMeFlashToast("已退出当前账号并清除本机旧缓存");
        router.replace("/me");
      }
    } finally {
      setDevicePending(false);
    }
  };

  const openDeleteModal = () => {
    if (!account) return;
    deleteSucceededRef.current = false;
    setDeviceError(null);
    setDeletePassword("");
    setDeleteConfirmed(false);
    setDeleteError(null);
    setDeleteErrorCode(null);
    setDeleteModalOpen(true);
  };

  const handleDeleteAccount = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (deletePendingRef.current) return;

    setDeleteError(null);
    setDeleteErrorCode(null);

    if (!deletePassword) {
      setDeleteError("请输入当前登录密码以确认身份。");
      setDeleteErrorCode("invalid_password");
      return;
    }
    if (!deleteConfirmed) {
      setDeleteError("请先勾选确认永久注销并知晓所有不可逆后果。");
      setDeleteErrorCode("confirm_required");
      return;
    }

    deletePendingRef.current = true;
    setDeletePending(true);
    try {
      const result = await deleteAccount({
        currentPassword: deletePassword,
        confirm: true,
      });

      if (!result.ok) {
        setDeleteError(formatRetryError(result.error, result.retryAfter));
        setDeleteErrorCode(result.code);
        return;
      }

      deleteSucceededRef.current = true;
      setDeleteModalOpen(false);
      setDeletePassword("");
      setDeleteConfirmed(false);
      setDeleteError(null);
      setDeleteErrorCode(null);
      setMeFlashToast("账号已永久注销，已清除本机缓存并切换为访客模式");
      router.replace("/me");
      router.refresh();
    } finally {
      deletePendingRef.current = false;
      setDeletePending(false);
    }
  };

  const syncLabel = syncingState
    ? "正在同步数据…"
    : cloudSyncMode === "cloudflare-d1"
      ? "云端同步已开启"
      : "离线使用中（联网后同步）";

  const syncDotColor = syncingState
    ? "var(--brand)"
    : cloudSyncMode === "cloudflare-d1"
      ? "var(--success)"
      : "var(--muted)";

  return (
    <div style={{ backgroundColor: "var(--bg)", minHeight: "100vh" }}>
      <FloatingMastheadShell
        shellClassName="[--masthead-shell-max-width:720px]"
        frameClassName="grid grid-cols-[minmax(44px,1fr)_auto_minmax(44px,1fr)] items-center gap-2"
      >
        <button
          type="button"
          onClick={() => router.push("/me")}
          aria-label="返回我的页面"
          className="justify-self-start w-11 h-11 rounded-full grid place-items-center cursor-pointer floating-masthead-btn"
        >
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
        </button>

        <span
          className="floating-masthead-title text-[16px] font-bold tracking-[-0.015em] truncate"
          style={{ color: "var(--text)" }}
        >
          账号与安全
        </span>

        <span aria-hidden="true" />
      </FloatingMastheadShell>

      <main className="app-shell pt-4 pb-12 max-w-[720px] flex flex-col gap-[24px]">
        {authStatus === "loading" ? (
          <div
            aria-busy="true"
            aria-label="正在加载账号信息"
            className="rounded-[14px] border p-5 space-y-3"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <div className="skeleton-shimmer h-5 w-44 rounded-md" />
            <div className="skeleton-shimmer h-4 w-32 rounded-md" />
          </div>
        ) : !account ? (
          <section
            aria-label="未登录提示"
            className="anim-rise rounded-[14px] border p-6 text-center space-y-4"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <div className="space-y-1.5">
              <h1 className="m-0 text-[17px] font-bold" style={{ color: "var(--text)" }}>
                当前为访客模式
              </h1>
              <p className="m-0 text-[13.5px] leading-[21px]" style={{ color: "var(--muted)" }}>
                登录见势账号后，可在此管理登录邮箱、修改密码以及控制多设备登录状态。
              </p>
            </div>
            <div className="flex items-center justify-center gap-2.5">
              <Link
                href="/me/auth"
                className="min-h-[44px] px-5 rounded-full inline-flex items-center justify-center text-[14px] font-semibold transition-transform active:scale-95"
                style={{
                  backgroundColor: "var(--chip-active-bg)",
                  color: "var(--chip-active-fg)",
                }}
              >
                登录 / 注册
              </Link>
              <Link
                href="/me"
                className="min-h-[44px] px-5 rounded-full inline-flex items-center justify-center text-[14px] font-semibold transition-transform active:scale-95"
                style={{
                  backgroundColor: "var(--subtle)",
                  color: "var(--text-2)",
                }}
              >
                返回我的
              </Link>
            </div>
          </section>
        ) : (
          <>
            {/* Account Summary Card */}
            <section
              aria-label="账号概览"
              className="anim-rise rounded-[14px] border p-4 sm:p-5 flex items-center justify-between gap-4"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
                boxShadow: "var(--shadow-card)",
              }}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span
                  aria-hidden="true"
                  className="w-11 h-11 rounded-[12px] grid place-items-center shrink-0"
                  style={{
                    backgroundColor: "var(--brand-soft)",
                    color: "var(--brand)",
                  }}
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
                    <path d="m9 12 2 2 4-4" />
                  </svg>
                </span>
                <div className="min-w-0">
                  <div
                    className="text-[16px] font-bold truncate tabular-nums"
                    style={{ color: "var(--text)" }}
                  >
                    {account.maskedEmail}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-[12.5px]">
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: syncDotColor }}
                    />
                    <span style={{ color: "var(--muted)" }}>{syncLabel}</span>
                  </div>
                </div>
              </div>
            </section>

            {/* Credentials Management */}
            <section
              aria-label="登录凭据"
              className="anim-rise flex flex-col gap-2"
              style={{ animationDelay: "50ms" }}
            >
              <h2
                className="m-0 px-1 text-[12.5px] font-semibold tracking-[0.02em]"
                style={{ color: "var(--muted)" }}
              >
                登录凭据
              </h2>
              <div
                className="rounded-[14px] border overflow-hidden divide-y"
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)",
                  boxShadow: "var(--shadow-card)",
                }}
              >
                {/* Change Email Row + Expandable Form */}
                <div style={{ borderColor: "var(--border)" }}>
                  <button
                    type="button"
                    aria-expanded={openPanel === "email"}
                    onClick={() => togglePanel("email")}
                    className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors active:opacity-75"
                  >
                    <div className="min-w-0">
                      <div className="text-[14.5px] font-semibold" style={{ color: "var(--text)" }}>
                        修改邮箱
                      </div>
                      <div
                        className="text-[12px] mt-0.5 truncate tabular-nums"
                        style={{ color: "var(--muted)" }}
                      >
                        当前：{account.maskedEmail}
                      </div>
                    </div>
                    <Chevron open={openPanel === "email"} />
                  </button>

                  <div
                    className="collapsible-grid"
                    data-open={openPanel === "email" ? "true" : "false"}
                    aria-hidden={openPanel !== "email"}
                    inert={openPanel !== "email" ? true : undefined}
                  >
                    <div className="collapsible-inner">
                      <form
                        method="post"
                        onSubmit={(e) => void handleChangeEmail(e)}
                        noValidate
                        className="px-4 pb-5 pt-2 border-t space-y-3.5"
                        style={{ borderColor: "var(--border)" }}
                      >
                      {emailError && (
                        <div
                          role="alert"
                          className="px-3.5 py-2.5 rounded-[12px] border text-[13px] leading-[20px]"
                          style={{
                            backgroundColor: "var(--danger-bg)",
                            borderColor: "var(--danger-border)",
                            color: "var(--danger)",
                          }}
                        >
                          {emailError}
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <label
                          htmlFor="security-email-password"
                          className="block text-[13px] font-semibold"
                          style={{ color: "var(--text-2)" }}
                        >
                          当前密码
                        </label>
                        <PasswordInput
                          id="security-email-password"
                          name="currentPassword"
                          value={emailCurrentPwd}
                          onChange={(v) => {
                            setEmailCurrentPwd(v);
                            setEmailError(null);
                          }}
                          autoComplete="current-password"
                          placeholder="输入当前登录密码"
                          disabled={emailPending}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="security-new-email"
                          className="block text-[13px] font-semibold"
                          style={{ color: "var(--text-2)" }}
                        >
                          新邮箱地址
                        </label>
                        <EmailAutocompleteInput
                          id="security-new-email"
                          name="newEmail"
                          value={newEmail}
                          onChange={(v) => {
                            setNewEmail(v);
                            setEmailError(null);
                          }}
                          autoComplete="email"
                          placeholder="输入新的邮箱地址"
                          disabled={emailPending}
                        />
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => togglePanel("email")}
                          disabled={emailPending}
                          className="h-10 px-4 rounded-full text-[13.5px] font-semibold cursor-pointer transition-transform active:scale-95"
                          style={{
                            backgroundColor: "var(--subtle)",
                            color: "var(--text-2)",
                          }}
                        >
                          取消
                        </button>
                        <button
                          type="submit"
                          disabled={emailPending || !emailCurrentPwd || !newEmail.trim()}
                          className="h-10 px-5 rounded-full text-[13.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-transform active:scale-95 disabled:opacity-50"
                          style={{
                            backgroundColor: "var(--chip-active-bg)",
                            color: "var(--chip-active-fg)",
                          }}
                        >
                          {emailPending && <Spinner />}
                          <span>{emailPending ? "保存中…" : "确认修改"}</span>
                        </button>
                      </div>
                      </form>
                    </div>
                  </div>
                </div>

                {/* Change Password Row + Expandable Form */}
                <div style={{ borderColor: "var(--border)" }}>
                  <button
                    type="button"
                    aria-expanded={openPanel === "password"}
                    onClick={() => togglePanel("password")}
                    className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors active:opacity-75"
                  >
                    <div className="min-w-0">
                      <div className="text-[14.5px] font-semibold" style={{ color: "var(--text)" }}>
                        修改密码
                      </div>
                      <div className="text-[12px] mt-0.5" style={{ color: "var(--muted)" }}>
                        定期更新强密码，保护同步数据安全
                      </div>
                    </div>
                    <Chevron open={openPanel === "password"} />
                  </button>

                  <div
                    className="collapsible-grid"
                    data-open={openPanel === "password" ? "true" : "false"}
                    aria-hidden={openPanel !== "password"}
                    inert={openPanel !== "password" ? true : undefined}
                  >
                    <div className="collapsible-inner">
                      <form
                        method="post"
                        onSubmit={(e) => void handleChangePassword(e)}
                        noValidate
                        className="px-4 pb-5 pt-2 border-t space-y-3.5"
                        style={{ borderColor: "var(--border)" }}
                      >
                      {pwdError && (
                        <div
                          role="alert"
                          className="px-3.5 py-2.5 rounded-[12px] border text-[13px] leading-[20px]"
                          style={{
                            backgroundColor: "var(--danger-bg)",
                            borderColor: "var(--danger-border)",
                            color: "var(--danger)",
                          }}
                        >
                          {pwdError}
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <label
                          htmlFor="security-current-password"
                          className="block text-[13px] font-semibold"
                          style={{ color: "var(--text-2)" }}
                        >
                          当前密码
                        </label>
                        <PasswordInput
                          id="security-current-password"
                          name="currentPassword"
                          value={pwdCurrent}
                          onChange={(v) => {
                            setPwdCurrent(v);
                            setPwdError(null);
                          }}
                          autoComplete="current-password"
                          placeholder="输入当前登录密码"
                          disabled={pwdPending}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="security-new-password"
                            className="block text-[13px] font-semibold"
                            style={{ color: "var(--text-2)" }}
                          >
                            新密码
                          </label>
                          <span
                            className="text-[11.5px] font-medium tabular-nums"
                            style={{
                              color:
                                pwdNew.length >= MIN_PASSWORD_LENGTH
                                  ? "var(--success)"
                                  : "var(--muted)",
                            }}
                          >
                            {pwdNew.length >= MIN_PASSWORD_LENGTH
                              ? "已满 8 位"
                              : `至少 ${MIN_PASSWORD_LENGTH} 位`}
                          </span>
                        </div>
                        <PasswordInput
                          id="security-new-password"
                          name="newPassword"
                          value={pwdNew}
                          onChange={(v) => {
                            setPwdNew(v);
                            setPwdError(null);
                          }}
                          autoComplete="new-password"
                          minLength={MIN_PASSWORD_LENGTH}
                          placeholder={`输入至少 ${MIN_PASSWORD_LENGTH} 位新密码`}
                          disabled={pwdPending}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="security-confirm-password"
                          className="block text-[13px] font-semibold"
                          style={{ color: "var(--text-2)" }}
                        >
                          确认新密码
                        </label>
                        <PasswordInput
                          id="security-confirm-password"
                          name="confirmNewPassword"
                          value={pwdConfirm}
                          onChange={(v) => {
                            setPwdConfirm(v);
                            setPwdError(null);
                          }}
                          autoComplete="new-password"
                          minLength={MIN_PASSWORD_LENGTH}
                          placeholder="再次输入新密码"
                          disabled={pwdPending}
                          invalid={pwdConfirm.length > 0 && pwdConfirm !== pwdNew}
                        />
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => togglePanel("password")}
                          disabled={pwdPending}
                          className="h-10 px-4 rounded-full text-[13.5px] font-semibold cursor-pointer transition-transform active:scale-95"
                          style={{
                            backgroundColor: "var(--subtle)",
                            color: "var(--text-2)",
                          }}
                        >
                          取消
                        </button>
                        <button
                          type="submit"
                          disabled={
                            pwdPending ||
                            !pwdCurrent ||
                            pwdNew.length < MIN_PASSWORD_LENGTH ||
                            pwdNew !== pwdConfirm
                          }
                          className="h-10 px-5 rounded-full text-[13.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-transform active:scale-95 disabled:opacity-50"
                          style={{
                            backgroundColor: "var(--chip-active-bg)",
                            color: "var(--chip-active-fg)",
                          }}
                        >
                          {pwdPending && <Spinner />}
                          <span>{pwdPending ? "保存中…" : "确认修改"}</span>
                        </button>
                      </div>
                      </form>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Session & Device Management */}
            <section
              aria-label="登录设备管理"
              className="anim-rise flex flex-col gap-2"
              style={{ animationDelay: "100ms" }}
            >
              <h2
                className="m-0 px-1 text-[12.5px] font-semibold tracking-[0.02em]"
                style={{ color: "var(--muted)" }}
              >
                登录设备
              </h2>

              {deviceError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-[12px] border text-[13px] leading-[20px]"
                  style={{
                    backgroundColor: "var(--danger-bg)",
                    borderColor: "var(--danger-border)",
                    color: "var(--danger)",
                  }}
                >
                  {deviceError}
                </div>
              )}

              <div
                className="rounded-[14px] border overflow-hidden divide-y"
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)",
                  boxShadow: "var(--shadow-card)",
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setDeviceError(null);
                    setConfirmAction("logout-others");
                  }}
                  className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors active:opacity-75"
                  style={{ borderColor: "var(--border)" }}
                >
                  <div className="min-w-0">
                    <div className="text-[14.5px] font-medium" style={{ color: "var(--text)" }}>
                      退出其他设备
                    </div>
                    <div className="text-[12px] mt-0.5" style={{ color: "var(--muted)" }}>
                      保留当前浏览器登录，使其他设备立即下线
                    </div>
                  </div>
                  <Chevron open={false} />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDeviceError(null);
                    setConfirmAction("logout");
                  }}
                  className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors active:opacity-75"
                  style={{ borderColor: "var(--border)" }}
                >
                  <div className="min-w-0">
                    <div className="text-[14.5px] font-semibold" style={{ color: "var(--danger)" }}>
                      退出当前设备
                    </div>
                    <div className="text-[12px] mt-0.5" style={{ color: "var(--muted)" }}>
                      清除本机旧账号收藏与浏览缓存，并切回访客模式
                    </div>
                  </div>
                  <Chevron open={false} />
                </button>
              </div>
            </section>

            {/* Independent Danger Zone: Permanent Account Deletion */}
            <section
              aria-label="危险操作"
              className="anim-rise flex flex-col gap-2"
              style={{ animationDelay: "150ms" }}
            >
              <h2
                className="m-0 px-1 text-[12.5px] font-semibold tracking-[0.02em]"
                style={{ color: "var(--danger)" }}
              >
                危险操作
              </h2>
              <div
                className="rounded-[14px] border overflow-hidden"
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--danger-border)",
                  boxShadow: "var(--shadow-card)",
                }}
              >
                <button
                  ref={deleteTriggerRef}
                  type="button"
                  aria-haspopup="dialog"
                  aria-controls="delete-account-dialog"
                  onClick={openDeleteModal}
                  className="w-full min-h-[60px] px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors active:opacity-75"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      aria-hidden="true"
                      className="w-9 h-9 rounded-[10px] grid place-items-center shrink-0"
                      style={{
                        backgroundColor: "var(--danger-bg)",
                        color: "var(--danger)",
                      }}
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
                      >
                        <path d="M12 9v4" />
                        <path d="M12 17h.01" />
                        <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                      </svg>
                    </span>
                    <div className="min-w-0">
                      <div
                        className="text-[14.5px] font-semibold"
                        style={{ color: "var(--danger)" }}
                      >
                        注销账号
                      </div>
                      <div className="text-[12px] mt-0.5" style={{ color: "var(--muted)" }}>
                        永久删除账号、头像、全部同步记录及已绑定课程权限，不可恢复
                      </div>
                    </div>
                  </div>
                  <Chevron open={false} />
                </button>
              </div>
            </section>
          </>
        )}
      </main>

      {/* Confirmation Modal */}
      {confirmAction && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="security-confirm-title"
          aria-describedby="security-confirm-desc"
          className="fixed inset-0 z-50 flex items-center justify-center px-6"
        >
          <div
            onClick={() => {
              if (!devicePending) setConfirmAction(null);
            }}
            aria-hidden="true"
            className="absolute inset-0 bg-black/35 backdrop-blur-[4px]"
          />
          <div
            className="anim-card-swap relative z-10 w-full max-w-[332px] rounded-[20px] border p-5 text-center shadow-2xl"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <h2
              id="security-confirm-title"
              className="m-0 text-[17px] font-bold"
              style={{ color: "var(--text)" }}
            >
              {confirmAction === "logout" ? "退出当前账号？" : "退出其他所有设备？"}
            </h2>
            <p
              id="security-confirm-desc"
              className="m-0 mt-2 text-[13.5px] leading-[21px]"
              style={{ color: "var(--muted)" }}
            >
              {confirmAction === "logout"
                ? "退出后将清除本机保存的旧账号收藏、浏览记录与偏好缓存，并切回访客模式。云端数据会保留在你的账号中。"
                : "除当前浏览器外，该账号在其他设备上的登录状态将立即失效，需重新输入密码登录。"}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={devicePending}
                onClick={() => setConfirmAction(null)}
                className="min-h-[44px] rounded-full text-[14px] font-semibold cursor-pointer transition-transform active:scale-95 disabled:opacity-50"
                style={{ backgroundColor: "var(--subtle)", color: "var(--text-2)" }}
              >
                取消
              </button>
              <button
                type="button"
                disabled={devicePending}
                onClick={() => void handleConfirmDeviceAction()}
                className="min-h-[44px] rounded-full text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-transform active:scale-95 disabled:opacity-60"
                style={{
                  backgroundColor:
                    confirmAction === "logout" ? "#DC2626" : "var(--chip-active-bg)",
                  color: confirmAction === "logout" ? "#FFFFFF" : "var(--chip-active-fg)",
                }}
              >
                {devicePending && <Spinner />}
                <span>
                  {devicePending
                    ? "处理中…"
                    : confirmAction === "logout"
                      ? "确认退出"
                      : "确认下线"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Accessible Permanent Account Deletion Confirmation Modal */}
      {deleteModalOpen && account && (
        <div
          id="delete-account-dialog"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
          aria-describedby="delete-account-desc"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
        >
          <div
            onClick={() => closeDeleteModal(true)}
            aria-hidden="true"
            className="absolute inset-0 bg-black/45 backdrop-blur-[4px]"
          />
          <div
            ref={deleteDialogRef}
            tabIndex={-1}
            className="anim-card-swap relative z-10 w-full max-w-[420px] max-h-[calc(100dvh-32px)] overflow-y-auto rounded-[20px] border p-5 text-left shadow-2xl outline-none"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  aria-hidden="true"
                  className="w-9 h-9 rounded-[10px] grid place-items-center shrink-0"
                  style={{
                    backgroundColor: "var(--danger-bg)",
                    color: "var(--danger)",
                  }}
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
                  >
                    <path d="M12 9v4" />
                    <path d="M12 17h.01" />
                    <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                  </svg>
                </span>
                <div className="min-w-0">
                  <h2
                    id="delete-account-title"
                    className="m-0 text-[17px] font-bold leading-snug"
                    style={{ color: "var(--text)" }}
                  >
                    永久注销账号
                  </h2>
                  <p
                    className="m-0 mt-0.5 text-[12px] truncate tabular-nums"
                    style={{ color: "var(--muted)" }}
                  >
                    当前账号：{account.maskedEmail}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={deletePending}
                onClick={() => closeDeleteModal(true)}
                aria-label="关闭注销确认弹窗"
                className="w-9 h-9 -mr-1 -mt-1 rounded-full grid place-items-center shrink-0 cursor-pointer transition-opacity active:opacity-70 disabled:opacity-40"
                style={{ color: "var(--muted)" }}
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

            <div
              id="delete-account-desc"
              className="mt-4 rounded-[12px] border p-3.5 space-y-2 text-[12.5px] leading-[19px]"
              style={{
                backgroundColor: "var(--danger-bg)",
                borderColor: "var(--danger-border)",
                color: "var(--text)",
              }}
            >
              <p className="m-0 font-semibold" style={{ color: "var(--danger)" }}>
                此操作立即生效且永久不可恢复，请务必确认以下后果：
              </p>
              <ul className="m-0 pl-4 space-y-1.5 list-disc" style={{ color: "var(--text-2)" }}>
                <li>永久删除当前账号，以及云端与本机保存的头像、收藏、浏览记录和全部阅读偏好。</li>
                <li>当前浏览器与其他所有已登录设备将立即退出，并清除本机账号缓存。</li>
                <li>
                  已绑定的「股票基础知识」课程将立即失去访问权限，已使用过的课程激活码无法再次使用。
                </li>
                <li>不会发送确认邮件，验证当前密码并提交后将直接完成注销。</li>
              </ul>
            </div>

            <form
              method="post"
              onSubmit={(e) => void handleDeleteAccount(e)}
              noValidate
              className="mt-4 space-y-3.5"
            >
              {deleteError && (
                <div
                  id="delete-account-error"
                  role="alert"
                  aria-live="assertive"
                  className="px-3.5 py-2.5 rounded-[12px] border text-[13px] leading-[20px]"
                  style={{
                    backgroundColor: "var(--danger-bg)",
                    borderColor: "var(--danger-border)",
                    color: "var(--danger)",
                  }}
                >
                  {deleteError}
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="delete-account-password"
                  className="block text-[13px] font-semibold"
                  style={{ color: "var(--text-2)" }}
                >
                  当前密码
                </label>
                <PasswordInput
                  id="delete-account-password"
                  name="currentPassword"
                  value={deletePassword}
                  onChange={(v) => {
                    setDeletePassword(v);
                    setDeleteError(null);
                    setDeleteErrorCode(null);
                  }}
                  autoComplete="current-password"
                  placeholder="输入当前登录密码以验证身份"
                  disabled={deletePending}
                  invalid={
                    deleteErrorCode === "invalid_credentials" ||
                    deleteErrorCode === "invalid_password"
                  }
                  describedBy={deleteError ? "delete-account-error" : undefined}
                />
              </div>

              <label
                htmlFor="delete-account-confirm"
                className="flex items-start gap-2.5 p-3 rounded-[12px] border cursor-pointer select-none"
                style={{
                  backgroundColor: "var(--subtle)",
                  borderColor:
                    deleteErrorCode === "confirm_required"
                      ? "var(--danger)"
                      : "var(--border)",
                }}
              >
                <input
                  id="delete-account-confirm"
                  type="checkbox"
                  checked={deleteConfirmed}
                  disabled={deletePending}
                  aria-invalid={deleteErrorCode === "confirm_required" || undefined}
                  aria-describedby={deleteError ? "delete-account-error" : undefined}
                  onChange={(e) => {
                    setDeleteConfirmed(e.target.checked);
                    if (deleteErrorCode === "confirm_required") {
                      setDeleteError(null);
                      setDeleteErrorCode(null);
                    }
                  }}
                  className="mt-0.5 w-4 h-4 shrink-0 cursor-pointer accent-[#DC2626]"
                />
                <span
                  className="text-[12.5px] leading-[19px]"
                  style={{ color: "var(--text-2)" }}
                >
                  我已充分了解注销将永久删除账号、头像、收藏、浏览记录与偏好，所有设备退出且已绑定股票课程失效（已用激活码不可复用），确认永久注销。
                </span>
              </label>

              {deletePending && (
                <p className="sr-only" role="status">
                  正在永久注销账号，请稍候
                </p>
              )}

              <div className="pt-1 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={deletePending}
                  onClick={() => closeDeleteModal(true)}
                  className="min-h-[44px] rounded-full text-[14px] font-semibold cursor-pointer transition-transform active:scale-95 disabled:opacity-50"
                  style={{
                    backgroundColor: "var(--subtle)",
                    color: "var(--text-2)",
                  }}
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={deletePending || !deletePassword || !deleteConfirmed}
                  className="min-h-[44px] rounded-full text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-transform active:scale-95 disabled:opacity-50"
                  style={{
                    backgroundColor: "#DC2626",
                    color: "#FFFFFF",
                  }}
                >
                  {deletePending && <Spinner />}
                  <span>{deletePending ? "注销中…" : "永久注销账号"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Consistent Top-Center Soft-Glass Toast with smooth exit & swipe-up dismiss */}
      <GlassToast
        message={toastMessage}
        onDismiss={() => {
          if (toastTimerRef.current) {
            window.clearTimeout(toastTimerRef.current);
            toastTimerRef.current = null;
          }
          setToastMessage(null);
        }}
      />
    </div>
  );
}
