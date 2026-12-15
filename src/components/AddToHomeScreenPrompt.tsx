"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { GlassToast } from "./GlassToast";
import { installReminderEligible, snoozeInstallReminder } from "@/lib/install-reminder";
import { SITE_CONFIG } from "@/lib/site-config";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt: () => Promise<void>;
}

type PlatformKind = "ios" | "android" | "mac-safari" | "desktop";

function detectPlatform(): PlatformKind {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent || "";
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (isIOS) return "ios";
  if (/Android/i.test(ua)) return "android";
  const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox/i.test(ua);
  if (isSafari && /Mac/i.test(ua)) return "mac-safari";
  return "desktop";
}

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const mqStandalone = window.matchMedia?.("(display-mode: standalone)").matches;
  const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return Boolean(mqStandalone || iosStandalone);
}

function getManualSteps(platform: PlatformKind): { title: string; steps: string[] } {
  if (platform === "ios") {
    return {
      title: "iPhone / iPad 添加步骤",
      steps: [
        "点击浏览器底部的「分享」图标（方框带向上箭头）",
        "向上滑动菜单，选择「添加到主屏幕」",
        "点击右上角「添加」即可在桌面一键直达",
      ],
    };
  }
  if (platform === "android") {
    return {
      title: "安卓浏览器添加步骤",
      steps: [
        "点击浏览器右上角「⋮」更多菜单",
        "选择「添加到主屏幕」或「安装应用」",
        "确认添加后即可在桌面直接打开",
      ],
    };
  }
  if (platform === "mac-safari") {
    return {
      title: "Safari 添加到程序坞",
      steps: [
        "点击 Safari 顶部地址栏右侧的「分享」按钮",
        "在下拉菜单中选择「添加到程序坞」",
        "确认名称后点击「添加」即可独立窗口打开",
      ],
    };
  }
  return {
    title: "桌面浏览器添加步骤",
    steps: [
      "点击浏览器地址栏右侧的「安装」图标（或右上角「⋮」菜单）",
      `选择「安装${SITE_CONFIG.name}」或「投放、保存和分享 → 安装网页应用」`,
      "确认后将在桌面生成快捷方式，一键打开",
    ],
  };
}

export function AddToHomeScreenPrompt() {
  const pathname = usePathname();
  const suppressPrompt = pathname === "/me/stock-basics" || pathname === "/ledger";
  const [remind, setRemind] = useState(false);
  const [rendered, setRendered] = useState(false);
  const [visible, setVisible] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [platform, setPlatform] = useState<PlatformKind>("desktop");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToastMessage(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 4500);
  }, []);

  const markSeen = useCallback(() => {
    try {
      localStorage.setItem(SITE_CONFIG.storageKeys.installPromptSeen, "1");
    } catch {
      // Ignore storage errors in private browsing
    }
  }, []);

  const closeSheet = useCallback(() => {
    setVisible(false);
    window.setTimeout(() => {
      setRendered(false);
      setShowGuide(false);
    }, 400);
  }, []);

  // Register lightweight service worker & capture native install prompt
  useEffect(() => {
    setPlatform(detectPlatform());

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Silent fallback if service worker registration is blocked
      });
    }

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      deferredPromptRef.current = e as BeforeInstallPromptEvent;
    };

    const onAppInstalled = () => {
      deferredPromptRef.current = null;
      markSeen();
      setRemind(false);
      closeSheet();
      showToast("已成功添加到桌面");
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [closeSheet, showToast, markSeen]);

  useEffect(() => {
    if (isStandaloneMode()) return;
    try {
      if (!installReminderEligible(localStorage, sessionStorage, SITE_CONFIG.storageKeys.installPromptSeen, Date.now())) return;
    } catch { return; }
    const engage = () => {
      try {
        if (installReminderEligible(localStorage, sessionStorage, SITE_CONFIG.storageKeys.installPromptSeen, Date.now())) setRemind(true);
      } catch { /* Optional reminder */ }
    };
    window.addEventListener("pointerup", engage, { once: true });
    window.addEventListener("keydown", engage, { once: true });
    return () => {
      window.removeEventListener("pointerup", engage);
      window.removeEventListener("keydown", engage);
    };
  }, []);

  function dismiss(permanent = false) {
    setRemind(false);
    if (permanent) markSeen();
    else try { snoozeInstallReminder(localStorage); } catch { /* optional */ }
  }

  useEffect(() => {
    const open = () => {
      if (isStandaloneMode()) { showToast("已在独立窗口中打开"); return; }
      try { snoozeInstallReminder(localStorage); } catch { /* optional */ }
      setRemind(false);
      setRendered(true);
      requestAnimationFrame(() => setVisible(true));
    };
    window.addEventListener("trendlens:install", open);
    return () => window.removeEventListener("trendlens:install", open);
  }, [showToast]);

  // Lock body scroll & handle Escape while modal is open
  useEffect(() => {
    if (!rendered || suppressPrompt) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeSheet();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [rendered, closeSheet, suppressPrompt]);

  const handlePrimaryInstall = async () => {
    const promptEvent = deferredPromptRef.current;
    if (promptEvent) {
      setInstalling(true);
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        deferredPromptRef.current = null;
        if (choice.outcome === "accepted") {
          closeSheet();
          showToast("已成功添加到桌面");
        } else {
          setShowGuide(true);
        }
      } catch {
        setShowGuide(true);
      } finally {
        setInstalling(false);
      }
      return;
    }

    // Fallback when browser does not expose native beforeinstallprompt (e.g. iOS Safari)
    setShowGuide(true);
  };

  if (suppressPrompt) return null;
  const reminder = remind && !rendered && ["/", "/me", "/market"].includes(pathname) ? (
        <aside aria-label="安装提醒" className="install-reminder app-shell">
          <b>把见势添加到主屏幕</b>
          <div className="flex gap-5 text-sm">
            <button className="min-h-11 text-[var(--brand)]" onClick={() => window.dispatchEvent(new Event("trendlens:install"))}>查看方法</button>
            <button className="min-h-11" onClick={() => dismiss()}>稍后</button>
            <button className="min-h-11" onClick={() => dismiss(true)}>不再提示</button>
          </div>
        </aside>
  ) : null;
  const guide = getManualSteps(platform);

  return (
    <>
      {reminder}
      {rendered && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="一键添加到桌面"
          className="fixed inset-0 z-[60] flex items-end justify-center"
        >
          {/* Backdrop */}
          <div
            onClick={closeSheet}
            aria-hidden="true"
            className="absolute inset-0 bg-black/38 backdrop-blur-[5px]"
            style={{
              opacity: visible ? 1 : 0,
              transition: "opacity 420ms var(--ease-apple-sheet)",
            }}
          />

          {/* Bottom-Up Sheet */}
          <div
            className="relative z-10 w-full md:max-w-[440px] max-h-[88dvh] rounded-t-[24px] overflow-hidden flex flex-col border-t md:border-x shadow-2xl"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              transform: visible ? "translate3d(0, 0, 0)" : "translate3d(0, 100%, 0)",
              transition: visible
                ? "transform 520ms var(--ease-apple-sheet)"
                : "transform 380ms var(--ease-apple-sheet)",
              willChange: "transform",
            }}
          >
            {/* Grab Handle */}
            <div className="shrink-0 flex justify-center pt-2 pb-0.5">
              <button
                type="button"
                onClick={closeSheet}
                aria-label="关闭添加到桌面弹窗"
                className="px-6 py-1.5 rounded-full cursor-pointer"
              >
                <span
                  className="block w-10 h-1 rounded-full"
                  style={{ backgroundColor: "var(--border-strong)" }}
                />
              </button>
            </div>

            <div className="overflow-y-auto overscroll-contain px-5 pt-1.5 pb-[calc(18px+var(--safe-b))]">
              {!showGuide ? (
                <div className="flex flex-col items-center text-center">
                  {/* App Icon Badge */}
                  <div
                    className="w-[56px] h-[56px] rounded-[14px] overflow-hidden shadow-md border flex items-center justify-center"
                    style={{
                      borderColor: "var(--border)",
                      backgroundColor: "var(--brand)",
                    }}
                  >
                    <img
                      src="/icons/icon-192.png"
                      alt={`${SITE_CONFIG.name} 桌面图标`}
                      width={56}
                      height={56}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div
                    className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                    style={{
                      backgroundColor: "var(--brand-soft)",
                      color: "var(--brand)",
                    }}
                  >
                    <span>桌面快捷访问</span>
                  </div>

                  <h2
                    className="m-0 mt-2 text-[19px] leading-[25px] font-bold tracking-[-0.015em]"
                    style={{ color: "var(--text)" }}
                  >
                    一键添加到桌面
                  </h2>

                  <p
                    className="m-0 mt-1 text-[13px] leading-[19px] max-w-[310px]"
                    style={{ color: "var(--muted)" }}
                  >
                    将「{SITE_CONFIG.name}」固定到主屏幕，像原生 App 一样随时查看实时要闻与大盘走势。
                  </p>

                  {/* Feature Highlights */}
                  <div
                    className="mt-3.5 w-full grid grid-cols-3 gap-2 rounded-[14px] border p-2"
                    style={{
                      backgroundColor: "var(--bg)",
                      borderColor: "var(--border)",
                    }}
                  >
                    {[
                      {
                        label: "秒开直达",
                        sub: "免输网址",
                        icon: (
                          <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" />
                        ),
                      },
                      {
                        label: "全屏沉浸",
                        sub: "原生手感",
                        icon: (
                          <>
                            <rect x="3" y="3" width="18" height="18" rx="4" />
                            <path d="M9 17h6" />
                          </>
                        ),
                      },
                      {
                        label: "不占内存",
                        sub: "轻量零负担",
                        icon: (
                          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                        ),
                      },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="flex flex-col items-center gap-1 py-1.5 px-1 rounded-[10px]"
                        style={{ backgroundColor: "var(--surface)" }}
                      >
                        <span
                          aria-hidden="true"
                          className="w-7 h-7 rounded-full grid place-items-center"
                          style={{
                            backgroundColor: "var(--brand-soft)",
                            color: "var(--brand)",
                          }}
                        >
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.1"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            {item.icon}
                          </svg>
                        </span>
                        <span
                          className="text-[12px] font-semibold leading-tight"
                          style={{ color: "var(--text)" }}
                        >
                          {item.label}
                        </span>
                        <span
                          className="text-[10.5px] leading-tight"
                          style={{ color: "var(--muted)" }}
                        >
                          {item.sub}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Action Buttons */}
                  <div className="mt-4 w-full flex flex-col gap-1.5">
                    <button
                      type="button"
                      disabled={installing}
                      onClick={handlePrimaryInstall}
                      className="w-full h-[44px] rounded-full text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-transform duration-200 active:scale-[0.98] disabled:opacity-65"
                      style={{
                        backgroundColor: "var(--chip-active-bg)",
                        color: "var(--chip-active-fg)",
                        boxShadow: "0 6px 18px rgba(23, 78, 166, 0.24)",
                      }}
                    >
                      <svg
                        width="17"
                        height="17"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <rect x="4" y="4" width="16" height="16" rx="4" />
                        <path d="M12 8v8M8 12h8" />
                      </svg>
                      <span>{installing ? "正在唤起安装…" : "一键添加到桌面"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={closeSheet}
                      className="w-full h-[38px] rounded-full text-[13.5px] font-medium cursor-pointer transition-opacity active:opacity-70"
                      style={{
                        backgroundColor: "transparent",
                        color: "var(--muted)",
                      }}
                    >
                      暂不添加
                    </button>
                  </div>
                </div>
              ) : (
                <div className="anim-fade-soft flex flex-col">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-11 h-11 rounded-[12px] overflow-hidden border shrink-0"
                      style={{ borderColor: "var(--border)" }}
                    >
                      <img
                        src="/icons/icon-192.png"
                        alt={SITE_CONFIG.name}
                        width={44}
                        height={44}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <h2
                        className="m-0 text-[17px] font-bold"
                        style={{ color: "var(--text)" }}
                      >
                        {guide.title}
                      </h2>
                      <p className="m-0 mt-0.5 text-[12px]" style={{ color: "var(--muted)" }}>
                        当前浏览器需通过菜单手动确认添加到桌面
                      </p>
                    </div>
                  </div>

                  <ol
                    className="m-0 mt-4 p-3.5 list-none rounded-[14px] border space-y-3"
                    style={{
                      backgroundColor: "var(--bg)",
                      borderColor: "var(--border)",
                    }}
                  >
                    {guide.steps.map((stepText, idx) => (
                      <li key={stepText} className="flex items-start gap-2.5 text-[13px] leading-[20px]">
                        <span
                          className="w-5 h-5 rounded-full text-[11.5px] font-bold grid place-items-center shrink-0 mt-0.5 tabular-nums"
                          style={{
                            backgroundColor: "var(--brand-soft)",
                            color: "var(--brand)",
                          }}
                        >
                          {idx + 1}
                        </span>
                        <span style={{ color: "var(--text-2)" }}>{stepText}</span>
                      </li>
                    ))}
                  </ol>

                  <div className="mt-5 grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setShowGuide(false)}
                      className="h-[44px] rounded-full text-[14px] font-semibold cursor-pointer transition-transform active:scale-95"
                      style={{
                        backgroundColor: "var(--subtle)",
                        color: "var(--text-2)",
                      }}
                    >
                      返回
                    </button>
                    <button
                      type="button"
                      onClick={closeSheet}
                      className="h-[44px] rounded-full text-[14px] font-semibold cursor-pointer transition-transform active:scale-95"
                      style={{
                        backgroundColor: "var(--chip-active-bg)",
                        color: "var(--chip-active-fg)",
                      }}
                    >
                      我知道了
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Top-Center Success Soft-Glass Toast */}
      <GlassToast
        message={toastMessage}
        zIndexClass="z-[70]"
        onDismiss={() => {
          if (toastTimerRef.current) {
            window.clearTimeout(toastTimerRef.current);
            toastTimerRef.current = null;
          }
          setToastMessage(null);
        }}
      />
    </>
  );
}
