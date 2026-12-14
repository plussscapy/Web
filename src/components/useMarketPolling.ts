"use client";

import { useEffect, useRef } from "react";

const POLL_MS = 1_000;

export function useMarketPolling<T>(
  url: string | (() => string) | null,
  onData: (data: T) => void,
  onFailure?: () => void,
) {
  const handlers = useRef({ onData, onFailure });
  handlers.current = { onData, onFailure };

  useEffect(() => {
    if (!url) return;
    let request: AbortController | undefined;
    let timer: number | undefined;
    let etag: string | null = null;

    const refresh = async () => {
      if (request || document.hidden) return;
      const started = Date.now();
      const controller = new AbortController();
      request = controller;
      const timeout = window.setTimeout(() => controller.abort(), 8_000);
      try {
        const response = await fetch(typeof url === "function" ? url() : url, {
          cache: "no-store", signal: controller.signal,
          headers: etag ? { "If-None-Match": etag } : undefined,
        });
        if (response.status === 304) return;
        if (!response.ok) throw new Error(`Market HTTP ${response.status}`);
        const data: T = await response.json();
        if (request === controller && !controller.signal.aborted) {
          etag = response.headers.get("ETag");
          handlers.current.onData(data);
        }
      } catch {
        if (request === controller) handlers.current.onFailure?.();
      } finally {
        window.clearTimeout(timeout);
        if (request === controller) {
          request = undefined;
          if (!document.hidden) timer = window.setTimeout(refresh, Math.max(0, POLL_MS - (Date.now() - started)));
        }
      }
    };

    const cancel = () => {
      const current = request;
      request = undefined;
      current?.abort();
      window.clearTimeout(timer);
    };
    const onVisibility = () => {
      if (document.hidden) cancel();
      else {
        window.clearTimeout(timer);
        void refresh();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onVisibility);
    void refresh();
    return () => {
      cancel();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onVisibility);
    };
  }, [url]);
}
