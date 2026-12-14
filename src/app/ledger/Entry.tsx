"use client";

import { useEffect, useRef, useState } from "react";
import { currencyFor, validSymbol, type Instrument } from "@/lib/instruments";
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
  save: (next: Holding[]) => boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [target, setTarget] = useState(editor.target);
  const current = holdings.find((h) => h.symbol === target?.symbol);
  const [manualMode, setManualMode] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Instrument[]>([]);
  const [info, setInfo] = useState("");
  const [error, setError] = useState("");
  const [recognized, setRecognized] = useState("");
  const [suggestion, setSuggestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [units, setUnits] = useState(current ? String(current.units) : "");
  const [cost, setCost] = useState(current ? String(current.cost) : "");
  const [remove, setRemove] = useState(false);
  const worker = useRef<import("tesseract.js").Worker | null>(null);
  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);

  const requestClose = () => {
    if (closingRef.current) return;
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
    el.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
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
    if (!query.trim() || target || manualMode) {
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
        const matches = data.items.filter((i) => i.symbol);
        setResults(matches);
        setInfo(
          data.unavailable.length
            ? data.unavailable.join("、") + "暂不可用"
            : matches.length
              ? ""
              : "未找到标的，请换个名称或代码",
        );
      } catch {
        if (!controller.signal.aborted) setInfo("检索失败，请稍后重试");
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, target, manualMode]);

  async function recognize(file: File) {
    setError("");
    setRecognized("");
    setSuggestion("");
    setManualMode(false);
    setTarget(undefined);
    setUnits("");
    setCost("");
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
      setCost(read(/(?:单位成本|成本价|持仓成本价|平均成本)[:：]?([\d.]+)/));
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

  const manual = query
    .trim()
    .replace(/^(sh|sz|bj|hk|us|fund)(.*)$/i, (_, prefix, code) => prefix.toLowerCase() + code.toUpperCase());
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
              disabled={busy}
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
                    setManualMode(false);
                    setQuery(suggestion);
                  }}
                >
                  查询代码 {suggestion}
                </button>
              )}
              <p className={s.muted}>请逐项核对名称、份额和单位成本，确认后再保存。</p>
            </div>
          )}
        </div>
      )}
      {!target ? (
        <div className={s.fieldGroup}>
          <div className={s.fieldHeader}>
            <label htmlFor="instrument" className={s.fieldLabel}>
              {manualMode ? "市场前缀及代码" : "股票、ETF 或基金"}
            </label>
            <button
              type="button"
              className={s.inlineLink}
              onClick={() => {
                setQuery("");
                setManualMode(!manualMode);
              }}
            >
              {manualMode ? "返回搜索" : "直接输代码"}
            </button>
          </div>
          <input
            id="instrument"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            maxLength={80}
            placeholder={manualMode ? "例如 sh510300" : "输入名称或代码"}
          />
          {info && (
            <small role="status" className={s.statusHint}>
              {info}
            </small>
          )}
          {manualMode && (
            <div className={s.manualHint}>
              <small>示例： sh510300、sz000001、bj920001、hk00700、usAAPL 或 fund110022。</small>
              {validSymbol.test(manual) && (
                <button
                  type="button"
                  className={s.inlineLink}
                  onClick={() => {
                    const existing = holdings.find((h) => h.symbol === manual);
                    setTarget(existing ?? { symbol: manual, name: manual });
                    setError("");
                    setRemove(false);
                    if (existing) {
                      setUnits(String(existing.units));
                      setCost(String(existing.cost));
                    }
                  }}
                >
                  按代码录入 {manual}
                </button>
              )}
            </div>
          )}
          {results.length > 0 && (
            <div className={`${s.results} anim-fade-soft`}>
              {results.map((i) => (
                <button
                  type="button"
                  key={i.id}
                  onClick={() => {
                    const existing = holdings.find((h) => h.symbol === i.symbol);
                    setTarget({ symbol: i.symbol!, name: i.name });
                    setError("");
                    setRemove(false);
                    if (existing) {
                      setUnits(String(existing.units));
                      setCost(String(existing.cost));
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
              setCost("");
              setRemove(false);
            }}
          >
            更换
          </button>
        </div>
      )}
      <form
        className={s.entryForm}
        onSubmit={(e) => {
          e.preventDefault();
          if (!target) return;
          const item = { ...target, units: Number(units), cost: Number(cost) };
          if (!units.trim() || !cost.trim() || !isHolding(item)) {
            setError("请核对份额和单位成本");
            return;
          }
          if (save(current ? holdings.map((h) => (h === current ? item : h)) : [item, ...holdings]))
            requestClose();
          else setError("本机存储不可用，未能保存。");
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
        <div className={s.fieldGroup}>
          <label htmlFor="cost" className={s.fieldLabel}>
            单位成本{target ? " · " + currencyFor(target.symbol) : ""}
          </label>
          <input
            id="cost"
            type="number"
            required
            step="any"
            min="0"
            inputMode="decimal"
            placeholder="每份或每股成本"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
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
            disabled={
              !target ||
              busy ||
              !units.trim() ||
              !cost.trim() ||
              !isHolding({ ...target, units: Number(units), cost: Number(cost) })
            }
          >
            {current ? "更新持仓" : "确认添加"}
          </button>
        </div>
      </form>
      {current && (
        <button
          type="button"
          className={`${s.link} ${s.deleteButton}`}
          style={{ color: "var(--danger)" }}
          onClick={() => {
            if (!remove) {
              setRemove(true);
              return;
            }
            if (save(holdings.filter((h) => h !== current))) requestClose();
            else setError("本机存储不可用，未能删除。");
          }}
        >
          {remove ? "再次点击确认删除该持仓" : "删除持仓"}
        </button>
      )}
    </dialog>
  );
}
