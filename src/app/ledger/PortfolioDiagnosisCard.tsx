"use client";

import React, { useState } from "react";
import Link from "next/link";
import { instrumentPath } from "@/lib/instruments";
import type { PortfolioDiagnosis } from "@/lib/portfolio-types";
import s from "./ledger.module.css";

interface PortfolioDiagnosisCardProps {
  diagnosis?: PortfolioDiagnosis;
  currency: string;
  hidden: boolean;
  loading: boolean;
  hasHoldings: boolean;
}

const CATEGORY_COLORS: Record<"stock" | "etf" | "fund", string> = {
  stock: "var(--brand)",
  etf: "#0ea5e9",
  fund: "#6366f1",
};

function formatCompactMoney(value: number): string {
  return value.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function PortfolioDiagnosisCard({
  diagnosis,
  currency,
  hidden,
  loading,
  hasHoldings,
}: PortfolioDiagnosisCardProps) {
  const [open, setOpen] = useState(false);

  if (!hasHoldings) return null;

  const active =
    diagnosis?.byCurrency.find((item) => item.currency === currency) ??
    diagnosis?.byCurrency[0];

  const multiCurrency = (diagnosis?.byCurrency.length ?? 0) > 1;
  const maxWeight = active?.topConstituents[0]?.weightPct ?? 0;

  return (
    <section className={s.card} aria-label="持仓穿透诊断">
      <button
        type="button"
        className={s.diagnosisToggle}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <div className={s.diagnosisHeaderMain}>
          <div className="flex items-center gap-2 flex-wrap">
            <h2>持仓穿透诊断</h2>
            {active && active.overlappingCount > 0 && (
              <span className={s.overlapBadge}>
                {active.overlappingCount} 只重叠重仓
              </span>
            )}
          </div>
          <p className={s.muted}>
            {loading && !active
              ? "正在穿透基金前十大重仓股…"
              : active
                ? [
                    `${active.currency} 币种`,
                    active.fundCount > 0
                      ? `已穿透 ${active.disclosedFundCount}/${active.fundCount} 只基金`
                      : `${active.holdingCount} 只直持标的`,
                    maxWeight > 0 ? `第一大敞口 ${maxWeight.toFixed(1)}%` : undefined,
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : "展开查看合并后的真实前十大重仓股与大类分布"}
          </p>
        </div>
        <span className={s.diagnosisChevron} data-open={open ? "true" : "false"} aria-hidden="true">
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
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </button>

      <div
        className="collapsible-grid"
        data-open={open ? "true" : "false"}
        aria-hidden={!open}
      >
        <div className="collapsible-inner">
          <div className={s.diagnosisBody}>
            {loading && !active ? (
              <div className="space-y-2.5 pt-3" aria-busy="true">
                <div className="h-3 rounded-full skeleton" />
                <div className="h-12 rounded-xl skeleton" />
                <div className="h-12 rounded-xl skeleton" />
              </div>
            ) : !active ? (
              <p className={`${s.muted} pt-3`}>
                暂未获取到可用于穿透诊断的持仓市值，请等待行情刷新后重试。
              </p>
            ) : (
              <>
                {/* 1. Asset category breakdown for active currency */}
                {active.categories.length > 0 && (
                  <div className={s.diagnosisSection}>
                    <div className={s.diagnosisSectionHead}>
                      <span>资产大类分布（{active.currency}）</span>
                      <span className={s.muted}>
                        已估值 {active.valuedHoldingCount}/{active.holdingCount} 只
                      </span>
                    </div>
                    <div className={s.categoryBar} role="img" aria-label="资产大类占比条">
                      {active.categories.map((cat) => (
                        <div
                          key={cat.key}
                          style={{
                            width: `${Math.max(cat.pct, 2)}%`,
                            backgroundColor: CATEGORY_COLORS[cat.key],
                          }}
                          title={`${cat.label} ${cat.pct.toFixed(1)}%`}
                        />
                      ))}
                    </div>
                    <div className={s.categoryLegend}>
                      {active.categories.map((cat) => (
                        <div key={cat.key} className={s.categoryLegendItem}>
                          <span
                            className={s.categoryDot}
                            style={{ backgroundColor: CATEGORY_COLORS[cat.key] }}
                            aria-hidden="true"
                          />
                          <span>{cat.label}</span>
                          <strong>{cat.pct.toFixed(1)}%</strong>
                          {!hidden && (
                            <span className={s.muted}>{formatCompactMoney(cat.value)}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 2. Multi-currency isolated overview (no fabricated FX conversion) */}
                {multiCurrency && diagnosis && (
                  <div className={s.diagnosisSection}>
                    <div className={s.diagnosisSectionHead}>
                      <span>多币种分布</span>
                      <span className={s.muted}>分币种独立统计，不跨币种换算</span>
                    </div>
                    <div className={s.currencyPills}>
                      {diagnosis.byCurrency.map((item) => (
                        <div
                          key={item.currency}
                          className={s.currencyPill}
                          data-active={item.currency === active.currency ? "true" : undefined}
                        >
                          <span>
                            {item.currency} · {item.holdingCount} 只
                          </span>
                          <strong>
                            {hidden
                              ? "••••"
                              : item.totalValue > 0
                                ? formatCompactMoney(item.totalValue)
                                : "—"}
                          </strong>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3. Top 10 penetrated constituents */}
                <div className={s.diagnosisSection}>
                  <div className={s.diagnosisSectionHead}>
                    <span>穿透后真实前十大重仓股</span>
                    <span className={s.muted}>直持 + 基金重仓加权</span>
                  </div>
                  {active.topConstituents.length === 0 ? (
                    <p className={s.muted}>
                      当前币种持仓暂未取得有效估值或基金重仓披露，待行情和披露就绪后自动计算。
                    </p>
                  ) : (
                    <ol className={s.constituentList}>
                      {active.topConstituents.map((item, idx) => {
                        const isOverlap = item.sources.length >= 2;
                        const barPct = maxWeight > 0 ? Math.min(100, (item.weightPct / maxWeight) * 100) : 0;
                        const titleEl = item.symbol ? (
                          <Link
                            href={`${instrumentPath(item.symbol)}?back=%2Fledger`}
                            className={s.constituentNameLink}
                          >
                            {item.name}
                          </Link>
                        ) : (
                          <span className={s.constituentName}>{item.name}</span>
                        );
                        return (
                          <li key={item.symbol ?? `${item.code}-${item.name}`} className={s.constituentRow}>
                            <div className={s.constituentTop}>
                              <span className={s.constituentRank}>{idx + 1}</span>
                              <div className={s.constituentTitleWrap}>
                                {titleEl}
                                <span className={s.constituentCode}>{item.code}</span>
                                {isOverlap && <span className={s.miniOverlapTag}>重叠</span>}
                              </div>
                              <strong className={s.constituentPct}>
                                {item.weightPct.toFixed(2)}%
                              </strong>
                            </div>
                            <div className={s.constituentTrack} aria-hidden="true">
                              <div
                                className={s.constituentFill}
                                style={{ width: `${Math.max(barPct, 3)}%` }}
                              />
                            </div>
                            <div className={s.constituentSources}>
                              {item.sources.map((src) => (
                                <span
                                  key={`${src.holdingSymbol}-${src.kind}`}
                                  className={s.sourceChip}
                                >
                                  {src.kind === "direct"
                                    ? `直持 ${src.portfolioWeightPct?.toFixed(1) ?? "—"}%`
                                    : `${src.holdingName} 占 ${src.portfolioWeightPct?.toFixed(1) ?? "—"}%`}
                                </span>
                              ))}
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>

                <p className={s.muted}>
                  {active.disclosureDates.length > 0
                    ? `基金重仓股依据最近披露报告期（${active.disclosureDates.join(" / ")}）的前十大持仓按市值加权合并，未披露的其余仓位未计入。`
                    : "仅按当前已取得报价的持仓市值计算占比；基金重仓穿透需基金已披露前十大持仓。"}
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
