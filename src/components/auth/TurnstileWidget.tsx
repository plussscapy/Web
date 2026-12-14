"use client";

import React, { useEffect, useRef, useState } from "react";
import type { ResolvedTheme } from "@/lib/site-config";

interface TurnstileRenderOptions {
  sitekey: string;
  theme?: "light" | "dark" | "auto";
  language?: string;
  size?: "normal" | "flexible" | "compact";
  callback?: (token: string) => void;
  "expired-callback"?: () => void;
  "error-callback"?: (errorCode?: string) => void;
  "timeout-callback"?: () => void;
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string;
  remove: (widgetId: string) => void;
  reset: (widgetId?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const TURNSTILE_SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let turnstileScriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstileScript(): Promise<TurnstileApi> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Turnstile requires browser environment"));
  }
  if (window.turnstile && typeof window.turnstile.render === "function") {
    return Promise.resolve(window.turnstile);
  }
  if (turnstileScriptPromise) {
    return turnstileScriptPromise;
  }

  turnstileScriptPromise = new Promise<TurnstileApi>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${TURNSTILE_SCRIPT_SRC}"]`
    );

    const resolveReady = () => {
      if (window.turnstile && typeof window.turnstile.render === "function") {
        resolve(window.turnstile);
      } else {
        turnstileScriptPromise = null;
        reject(new Error("人机验证脚本初始化失败"));
      }
    };

    const failLoad = () => {
      turnstileScriptPromise = null;
      reject(new Error("人机验证加载失败，请检查网络后重试"));
    };

    if (existing) {
      existing.addEventListener("load", resolveReady, { once: true });
      existing.addEventListener("error", failLoad, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.addEventListener("load", resolveReady, { once: true });
    script.addEventListener("error", failLoad, { once: true });
    document.head.appendChild(script);
  });

  return turnstileScriptPromise;
}

interface TurnstileWidgetProps {
  siteKey: string | null;
  theme: ResolvedTheme;
  resetKey?: number;
  onTokenChange: (token: string | null) => void;
}

export function TurnstileWidget({
  siteKey,
  theme,
  resetKey = 0,
  onTokenChange,
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onTokenChange);
  onTokenRef.current = onTokenChange;

  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    if (!siteKey) {
      onTokenRef.current(null);
      return;
    }

    let cancelled = false;
    setStatus("loading");
    onTokenRef.current(null);

    const cleanupWidget = () => {
      const widgetId = widgetIdRef.current;
      widgetIdRef.current = null;
      if (widgetId && window.turnstile) {
        try {
          window.turnstile.remove(widgetId);
        } catch {
          // Ignore removal errors if DOM node already detached.
        }
      }
    };

    void loadTurnstileScript()
      .then((turnstile) => {
        if (cancelled) return;
        const container = containerRef.current;
        if (!container) return;

        cleanupWidget();
        container.innerHTML = "";

        const widgetId = turnstile.render(container, {
          sitekey: siteKey,
          theme,
          language: "zh-cn",
          size: "flexible",
          callback: (token: string) => {
            if (!cancelled) onTokenRef.current(token);
          },
          "expired-callback": () => {
            if (!cancelled) onTokenRef.current(null);
          },
          "timeout-callback": () => {
            if (!cancelled) onTokenRef.current(null);
          },
          "error-callback": () => {
            if (!cancelled) {
              onTokenRef.current(null);
              setStatus("error");
            }
          },
        });

        widgetIdRef.current = widgetId;
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) {
          onTokenRef.current(null);
          setStatus("error");
        }
      });

    return () => {
      cancelled = true;
      cleanupWidget();
    };
  }, [siteKey, theme, resetKey, reloadNonce]);

  if (!siteKey) return null;

  return (
    <div className="space-y-1.5">
      <div
        className="min-h-[65px] rounded-[12px] overflow-hidden flex items-center justify-center"
        style={{
          backgroundColor: status === "ready" ? "transparent" : "var(--subtle)",
        }}
      >
        <div
          ref={containerRef}
          className={status === "ready" ? "w-full" : "sr-only"}
        />

        {status === "loading" && (
          <div
            role="status"
            className="flex items-center gap-2 text-[12.5px] py-4"
            style={{ color: "var(--muted)" }}
          >
            <span
              aria-hidden="true"
              className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent anim-spin"
            />
            <span>正在加载安全验证…</span>
          </div>
        )}

        {status === "error" && (
          <div className="flex items-center justify-between gap-3 w-full px-3.5 py-3">
            <span className="text-[12.5px]" style={{ color: "var(--muted)" }}>
              人机验证加载失败
            </span>
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="h-8 px-3 rounded-full text-[12px] font-semibold cursor-pointer transition-transform active:scale-95"
              style={{
                backgroundColor: "var(--brand-soft)",
                color: "var(--brand)",
              }}
            >
              重新加载
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
