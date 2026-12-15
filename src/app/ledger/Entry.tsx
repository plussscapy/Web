"use client";

import { useEffect, useRef, useState } from "react";
import { currencyFor, holdingCandidates, resolveHolding, type Instrument } from "@/lib/instruments";
import { holdingFromAmount, isHolding, type Holding } from "@/lib/ledger";
import { fetchInstrumentPrices } from "@/components/useInstrumentPrices";
import type { InstrumentPrice } from "@/lib/instrument-prices";
import s from "./ledger.module.css";

export type EntryTarget = { symbol: string; name: string };
export type Editor = { target?: EntryTarget; screenshot?: boolean; locked?: boolean };

export function Entry({
  editor,
  holdings,
  price,
  close,
  save,
}: {
  editor: Editor;
  holdings: Holding[];
  price?: InstrumentPrice;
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
  const [cost, setCost] = useState(current?.costPrice?.toString() ?? "");
  const [mode, setMode] = useState<"units" | "amount">("units");
  const [amount, setAmount] = useState("");
  const [profit, setProfit] = useState("");
  const [quote, setQuote] = useState<InstrumentPrice>();
  const [requestingQuote, setRequestingQuote] = useState(false);
  const [quoteAttempt, setQuoteAttempt] = useState(0);
  const symbol = resolved?.symbol;
  const currentCost = current?.costPrice;
  const currentUnits = current?.units;
  const startingQuote = useRef(price);
  const quoted = quote?.symbol === symbol ? quote : undefined;
  const amountItem = mode === "amount" && resolved && quoted
    ? holdingFromAmount(resolved, Number(amount), quoted.price, profit.trim() ? Number(profit) : undefined)
    : undefined;
  const shareItem = resolved ? {
    ...resolved, units: Number(units), ...(cost.trim() ? { costPrice: Number(cost) } : {}),
  } : undefined;
  const item = mode === "amount" ? amountItem : shareItem;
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

  useEffect(() => {
    setCost(currentCost?.toString() ?? "");
    if (currentUnits) setUnits(previous => previous || String(currentUnits));
  }, [symbol, currentCost, currentUnits]);

  useEffect(() => {
    if (mode !== "amount" || !symbol) return;
    setQuote(undefined);
    const initial = startingQuote.current;
    if (quoteAttempt === 0 && initial?.symbol === symbol) {
      setQuote(initial);
      setRequestingQuote(false);
      return;
    }
    const controller = new AbortController();
    setRequestingQuote(true);
    void fetchInstrumentPrices([symbol], controller.signal).then(([next]) => {
      if (controller.signal.aborted) return;
      setQuote(next);
      setRequestingQuote(false);
    });
    return () => controller.abort();
  }, [mode, symbol, quoteAttempt]);

  async function recognize(file: File) {
    setError("");
    setRecognized("");
    setSuggestion("");
    setTarget(undefined);
    setUnits("");
    setCost("");
    setMode("units");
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
                dialog.current?.querySelector<HTMLInputElement>(mode === "amount" ? "#amount" : "#units")?.focus();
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
                    dialog.current?.querySelector<HTMLInputElement>(mode === "amount" ? "#amount" : "#units")?.focus();
                    setError("");
                    setRemove(false);
                    if (existing) setUnits(String(existing.units));
                    setAmount("");
                    setProfit("");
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
          {!editor.locked && (
            <button
              type="button"
              className={s.inlineLink}
              onClick={() => {
                setTarget(undefined);
                setUnits("");
                setCost("");
                setAmount("");
                setProfit("");
                setRemove(false);
              }}
            >
              更换
            </button>
          )}
        </div>
      )}
      <form
        className={s.entryForm}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || saving) return;
          if (!resolved) return setError("请先选择匹配的股票、ETF 或基金");
          if (!item || !isHolding(item)) {
            return setError(mode === "amount" ? "请核对持有金额、收益与计价快照。" : "请核对份额与成本价。");
          }
          setSaving(true);
          const message = await save(current ? holdings.map(h => h === current ? item : h) : [item, ...holdings]);
          setSaving(false);
          if (!message) requestClose();
          else setError(message);
        }}
      >
        <div className={s.entryModes} role="group" aria-label="录入方式">
          <button type="button" aria-pressed={mode === "units"} disabled={saving} onClick={() => { setMode("units"); setError(""); }}>按份额录入</button>
          <button type="button" aria-pressed={mode === "amount"} disabled={saving} onClick={() => { setMode("amount"); setError(""); }}>按金额录入</button>
        </div>
        <div className={s.entryInputs}>
          {mode === "units" ? (
            <>
              <label className={s.fieldGroup}>
                <span className={s.fieldLabel}>持有份额 / 股数</span>
                <input id="units" type="number" required step="any" min="0" inputMode="decimal" value={units}
                  onChange={e => setUnits(e.target.value)} />
              </label>
              <label className={s.fieldGroup}>
                <span className={s.fieldLabel}>单位成本（选填）</span>
                <input type="number" step="any" min="0" inputMode="decimal" value={cost} onChange={e => setCost(e.target.value)} />
              </label>
            </>
          ) : (
            <>
              <label className={s.fieldGroup}>
                <span className={s.fieldLabel}>当前持有金额</span>
                <input id="amount" type="number" required step="any" min="0" inputMode="decimal" value={amount}
                  onChange={e => setAmount(e.target.value)} />
              </label>
              <label className={s.fieldGroup}>
                <span className={s.fieldLabel}>持有收益（选填）</span>
                <input type="number" step="any" inputMode="decimal" value={profit} onChange={e => setProfit(e.target.value)} />
              </label>
            </>
          )}
        </div>
        {mode === "amount" && (
          <div className={s.entryPreview} role="status" aria-live="polite">
            {quoted ? (
              <>
                <div>{quoted.source} {quoted.price} · {quoted.updatedAt}{quoted.nav ? " · 估算不代表实际净值" : ""}</div>
                <dl>
                  <div><dt>反算份额</dt><dd>{amountItem?.units.toLocaleString("zh-CN", { maximumFractionDigits: 6 }) ?? "—"}</dd></div>
                  <div><dt>反算单位成本</dt><dd>{amountItem?.costPrice?.toLocaleString("zh-CN", { maximumFractionDigits: 6 }) ?? "—"}</dd></div>
                </dl>
                {amount && !amountItem && <small>金额与反算成本必须大于 0。收益可以为负数。</small>}
              </>
            ) : (
              <>
                {requestingQuote ? "正在查询计价快照…" : symbol ? "暂未取得报价，可改按份额录入。" : "请先选择标的。"}
                {symbol && !requestingQuote && <button type="button" className={s.inlineLink} onClick={() => setQuoteAttempt(value => value + 1)}>重试报价</button>}
              </>
            )}
          </div>
        )}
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
            disabled={busy || saving || !item || !isHolding(item)}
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
