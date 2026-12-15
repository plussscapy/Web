"use client";

import { useEffect, useRef, useState } from "react";
import { currencyFor, holdingCandidates, resolveHolding, type Instrument } from "@/lib/instruments";
import { isHolding, type Holding } from "@/lib/ledger";
import s from "./ledger.module.css";

export type EntryTarget = { symbol: string; name: string };
export type Editor = { target?: EntryTarget; screenshot?: boolean };

export function Entry({
  editor,
  holdings,
  close,
  save,
}: {
  editor: Editor;
  holdings: Holding[];
  close: () => void;
  save: (next: Holding[]) => Promise<string>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [target, setTarget] = useState(editor.target);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Instrument[]>([]);
  const [info, setInfo] = useState("");
  const [error, setError] = useState("");
  const [recognized, setRecognized] = useState("");
  const [suggestion, setSuggestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const resolved = target ?? resolveHolding(query, results);
  const current = holdings.find(h => h.symbol === resolved?.symbol);
  const [units, setUnits] = useState(current ? String(current.units) : "");
  const [remove, setRemove] = useState(false);
  const worker = useRef<import("tesseract.js").Worker | null>(null);
  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);

  const requestClose = () => {
    if (closingRef.current || saving) return;
    closingRef.current = true;
    const el = dialog.current;
    if (el?.open) el.close();
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      close();
      return;
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      close();
    }, 260);
  };

  useEffect(() => {
    const el = dialog.current!;
    const viewport = window.visualViewport;
    function fit() {
      const height = viewport?.height ?? window.innerHeight;
      const bottom = Math.max(0, window.innerHeight - height - (viewport?.offsetTop ?? 0));
      el.style.setProperty("--visible", height + "px");
      el.style.setProperty("--keyboard", bottom + "px");
      el.dataset.compact = String(height < 550);
    }
    fit();
    viewport?.addEventListener("resize", fit);
    viewport?.addEventListener("scroll", fit);
    window.addEventListener("resize", fit);
    el.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      viewport?.removeEventListener("resize", fit);
      viewport?.removeEventListener("scroll", fit);
      window.removeEventListener("resize", fit);
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      if (el.open) el.close();
      document.body.style.overflow = old;
      void worker.current?.terminate();
      worker.current = null;
    };
  }, []);
  useEffect(() => {
    setResults([]);
    if (!query.trim() || target) {
      setInfo("");
      return;
    }
    const controller = new AbortController();
    setInfo("搜索中…");
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/market/instruments?q=" + encodeURIComponent(query.trim()), {
          signal: controller.signal,
        });
        const data: { items: Instrument[]; unavailable: string[] } = await res.json();
        if (controller.signal.aborted) return;
        const matches = holdingCandidates(query, data.items);
        setResults(matches);
        setInfo(
          data.unavailable.length
            ? data.unavailable.join("、") + "暂不可用"
            : matches.length
              ? ""
              : "未找到标的，请换个名称或代码",
        );
      } catch {
        if (!controller.signal.aborted) {
          setResults(holdingCandidates(query, []));
          setInfo("检索失败，可带市场前缀录入，如 fund000043");
        }
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, target]);

  async function recognize(file: File) {
    setError("");
    setRecognized("");
    setSuggestion("");
    setTarget(undefined);
    setUnits("");
    setQuery("");
    if (file.size > 12_000_000) {
      setError("请使用小于 12 MB 的截图");
      return;
    }
    setBusy(true);
    try {
      const { createWorker, OEM, PSM } = await import("tesseract.js");
      const base = location.origin + "/ocr";
      const task = await createWorker(["chi_sim", "eng"], OEM.LSTM_ONLY, {
        workerPath: base + "/worker.min.js",
        corePath: base + "/tesseract-core-lstm.wasm.js",
        langPath: base,
        workerBlobURL: false,
        errorHandler: () => {},
      });
      if (!dialog.current?.open) {
        await task.terminate();
        return;
      }
      worker.current = task;
      await task.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
      const { data } = await task.recognize(file);
      const raw = data.text.trim();
      if (!raw) throw new Error();
      setRecognized(raw.replace(/\n+/g, "\n"));
      const compact = raw.replace(/[ ,，]/g, "");
      const code = compact.match(/(?:^|[^\d.])(\d{5,6})(?![\d.])/m)?.[1];
      const read = (pattern: RegExp) => compact.match(pattern)?.[1] ?? "";
      setUnits(read(/(?:持有份额|持仓数量|股数|份额|数量)[:：]?([\d.]+)/));
      // The user must explicitly run a lookup before a recognized symbol leaves the device.
      if (code) setSuggestion(code);
    } catch {
      setError("未能识别，请换一张清晰截图或手动录入。");
    } finally {
      await worker.current?.terminate();
      worker.current = null;
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className={s.dialog}
      aria-labelledby="entry-title"
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) {
          const rect = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < rect.left ||
            e.clientX > rect.right ||
            e.clientY < rect.top ||
            e.clientY > rect.bottom
          )
            requestClose();
        }
      }}
    >
      <div className={s.sheetHandle} aria-hidden="true" />
      <div className={s.dialogHeader}>
        <h2 id="entry-title">{current ? "编辑持仓" : editor.screenshot ? "截图导入" : "添加持仓"}</h2>
        <button type="button" className={s.closeButton} aria-label="关闭" onClick={requestClose}>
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
      {editor.screenshot && (
        <div className={s.screenshotSection}>
          <p className={s.dialogIntro}>每次核对一只标的。仅在本机识别，不上传截图。首次使用需下载识别模型。</p>
          <label className={`${s.secondary} ${s.uploadButton}`}>
            {busy ? "正在本机识别…" : "选择持仓截图"}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={busy || saving}
              className="absolute inset-0 w-full opacity-0 cursor-pointer"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void recognize(f);
                e.target.value = "";
              }}
            />
          </label>
          {recognized && (
            <div className={`${s.recognizedBox} anim-fade-soft`}>
              <pre>{recognized}</pre>
              {suggestion && (
                <button
                  type="button"
                  className={s.secondary + " " + s.lookup}
                  onClick={() => {
                    setTarget(undefined);
                    setQuery(suggestion);
                  }}
                >
                  查询代码 {suggestion}
                </button>
              )}
              <p className={s.muted}>请逐项核对名称、份额，确认后再保存。</p>
            </div>
          )}
        </div>
      )}
      {!target ? (
        <div className={s.fieldGroup}>
          <div className={s.fieldHeader}>
            <label htmlFor="instrument" className={s.fieldLabel}>
              股票、ETF 或基金
            </label>
          </div>
          <input
            id="instrument"
            value={query}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="next"
            onKeyDown={e => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                dialog.current?.querySelector<HTMLInputElement>("#units")?.focus();
              }
            }}
            onChange={(e) => { setResults([]); setError(""); setQuery(e.target.value); }}
            maxLength={80}
            placeholder="输入名称或代码，如 000043"
          />
          {info && (
            <small role="status" className={s.statusHint}>
              {info}
            </small>
          )}
          {resolved && <small role="status" className={s.statusHint}>{resolved.name} · {resolved.symbol}{current ? " · 已持有 " + current.units + "，保存将更新份额" : ""}</small>}
          {!resolved && results.length > 0 && (
            <div className={`${s.results} anim-fade-soft`}>
              {results.map((i) => (
                <button
                  type="button"
                  key={i.id}
                  onClick={() => {
                    const existing = holdings.find((h) => h.symbol === i.symbol);
                    setTarget({ symbol: i.symbol!, name: i.name });
                    dialog.current?.querySelector<HTMLInputElement>("#units")?.focus();
                    setError("");
                    setRemove(false);
                    if (existing) {
                      setUnits(String(existing.units));
                    }
                  }}
                >
                  {i.name}
                  <br />
                  <small>
                    {i.code} · {i.market} · {i.kind}
                  </small>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className={s.selectedCard}>
          <div>
            <strong>{target.name}</strong>
            <br />
            <small>
              {target.symbol} · {currencyFor(target.symbol)}
            </small>
          </div>
          <button
            type="button"
            className={s.inlineLink}
            onClick={() => {
              setTarget(undefined);
              setUnits("");
              setRemove(false);
            }}
          >
            更换
          </button>
        </div>
      )}
      <form
        className={s.entryForm}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || saving) return;
          if (!resolved) return setError("请先选择匹配的股票、ETF 或基金");
          const item = { symbol: resolved.symbol, name: resolved.name, units: Number(units) };
          if (!isHolding(item)) return setError("请填写大于 0 的有效份额");
          setSaving(true);
          const message = await save(current ? holdings.map(h => h === current ? item : h) : [item, ...holdings]);
          setSaving(false);
          if (!message) requestClose();
          else setError(message);
        }}
      >
        <div className={s.fieldGroup}>
          <label htmlFor="units" className={s.fieldLabel}>
            持有份额 / 股数
          </label>
          <input
            id="units"
            type="number"
            required
            step="any"
            min="0"
            inputMode="decimal"
            placeholder="例如 1000"
            value={units}
            onChange={(e) => setUnits(e.target.value)}
          />
        </div>
        {error && (
          <div role="alert" className={`${s.alert} anim-fade-soft mt-1`}>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="shrink-0 mt-0.5"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="M12 8v4M12 16h.01" />
            </svg>
            <span>{error}</span>
          </div>
        )}
        <div className={s.actions}>
          <button type="button" className={s.secondary} onClick={requestClose}>
            取消
          </button>
          <button
            className={s.primary}
            disabled={busy || saving || !resolved || !isHolding({ ...resolved, units: Number(units) })}
          >
            {saving ? "保存中…" : current ? "更新持仓" : "确认添加"}
          </button>
        </div>
      </form>
      {current && target && (
        <button
          type="button"
          className={`${s.link} ${s.deleteButton}`}
          style={{ color: "var(--danger)" }}
          disabled={busy || saving}
          onClick={async () => {
            if (!remove) {
              setRemove(true);
              return;
            }
            setSaving(true);
            const message = await save(holdings.filter(h => h !== current));
            setSaving(false);
            if (!message) requestClose();
            else setError(message);
          }}
        >
          {remove ? "再次点击确认删除该持仓" : "删除持仓"}
        </button>
      )}
    </dialog>
  );
}
