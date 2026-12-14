"use client";

import { useState } from "react";
import type { StockBasicsLessonContent } from "@/lib/stock-basics/catalog";
import styles from "./stock-basics.module.css";

type Exercise = NonNullable<StockBasicsLessonContent["exercise"]>;

function CandlestickExercise({ open, high, low, close: initialClose }: Extract<Exercise, { kind: "candlestick" }>) {
  const [close, setClose] = useState(initialClose);
  const candleName = close === open ? "十字线" : close > open ? "阳线" : "阴线";
  const color = close === open ? "var(--muted)" : close > open ? "var(--bull-fg)" : "var(--bear-fg)";
  const scale = (price: number) => 92 - ((price - low) / (high - low)) * 78;

  return (
    <section className={styles.exercise} aria-labelledby="stock-candle-title">
      <h3 id="stock-candle-title">试一试，改变收盘价</h3>
      <div className={styles.candle}>
        <svg viewBox="0 0 88 106" width="88" height="106" aria-hidden="true">
          <path d="M8 14h72M8 53h72M8 92h72" stroke="var(--border-strong)" strokeDasharray="3 4" />
          <path
            d="M44 14v78"
            stroke={color}
            strokeWidth="2"
            style={{ transition: "stroke 180ms var(--ease-apple)" }}
          />
          <rect
            x="30"
            y={Math.min(scale(open), scale(close))}
            width="28"
            height={Math.max(2, Math.abs(scale(open) - scale(close)))}
            rx="1"
            fill={color}
            style={{ transition: "fill 180ms var(--ease-apple)" }}
          />
        </svg>
        <dl>
          <div><dt>开盘</dt><dd>{open.toFixed(1)}</dd></div>
          <div><dt>最高</dt><dd>{high.toFixed(1)}</dd></div>
          <div><dt>最低</dt><dd>{low.toFixed(1)}</dd></div>
          <div><dt>收盘</dt><dd>{close.toFixed(1)}</dd></div>
        </dl>
      </div>
      <label htmlFor="stock-candle-close">收盘价 <strong>{close.toFixed(1)} 元</strong></label>
      <input id="stock-candle-close" type="range" min={low} max={high} step={0.1} value={close} onChange={(event) => setClose(event.target.valueAsNumber)} />
      <output htmlFor="stock-candle-close">当前形态为{candleName}。</output>
    </section>
  );
}

function PriceToEarningsExercise({ price, earningsPerShare: initialEarnings }: Extract<Exercise, { kind: "price-to-earnings" }>) {
  const [earnings, setEarnings] = useState(initialEarnings);

  return (
    <section className={styles.exercise} aria-labelledby="stock-pe-title">
      <h3 id="stock-pe-title">试一试，改变每股盈利</h3>
      <p>假设股价固定为每股 {price} 元。</p>
      <label htmlFor="stock-earnings">每股盈利 <strong>{earnings.toFixed(1)} 元</strong></label>
      <input id="stock-earnings" type="range" min={-2} max={6} step={0.1} value={earnings} onChange={(event) => setEarnings(event.target.valueAsNumber)} />
      <output htmlFor="stock-earnings">
        {earnings > 0
          ? `市盈率为 ${(price / earnings).toLocaleString("zh-CN", { maximumFractionDigits: 1 })} 倍。`
          : "每股盈利为零或为负，无法按正倍数比较市盈率。"}
      </output>
    </section>
  );
}

export function StockBasicsExercise({ exercise }: { exercise: Exercise }) {
  return exercise.kind === "candlestick"
    ? <CandlestickExercise {...exercise} />
    : <PriceToEarningsExercise {...exercise} />;
}
