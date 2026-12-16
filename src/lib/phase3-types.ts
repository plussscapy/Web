export interface ValuationRepresentativeFund {
  symbol: string;
  name: string;
  kind: "ETF" | "基金";
}

export interface ValuationMetric {
  value: number;
  percentile: number;
}

export interface ValuationHistoryPoint {
  date: string;
  /** Valuation temperature (0-100) computed with the exact same口径 as the gauge */
  temperature: number;
  /** Primary metric value (PE-TTM when available; PB or close when noted by basis) */
  pe?: number;
  pb?: number;
  dividendYield?: number;
  /** Optional index close/level for dual-axis reference */
  close?: number;
}

export type ValuationBasis = "pe_div" | "pe_pb" | "pe_only" | "price_only";

export interface IndexValuationItem {
  code: string;
  name: string;
  market: "A股" | "港股" | "美股";
  category: "宽基" | "成长" | "红利" | "海外";
  source: string;
  /** Clear human-readable basis label e.g. "PE-TTM + 股息率综合分位" */
  basis: ValuationBasis;
  basisLabel: string;
  start: string;
  end: string;
  samples: number;
  /** Exact span in years rounded to 1 decimal, e.g. 9.8 */
  yearsSpan: number;
  pe: ValuationMetric;
  pb?: ValuationMetric;
  dividendYield?: ValuationMetric;
  /** Precomputed 0-100 temperature consistent with history[].temperature */
  temperature: number;
  boardId?: string;
  boardCode?: string;
  representatives: ValuationRepresentativeFund[];
  /** Long-term sampled valuation temperature curve (e.g. weekly/biweekly over 5-10 years) */
  history?: ValuationHistoryPoint[];
}

export interface LiveValuationsResponse {
  items: IndexValuationItem[];
  checkedAt: string | null;
  mode: "live" | "snapshot" | "static";
}

export interface CalendarBackfillHoldingInput {
  symbol: string;
  units: number;
}

export interface CalendarBackfillRequest {
  holdings: CalendarBackfillHoldingInput[];
  /** Keys already saved in book.days (`${currency}${YYYY-MM-DD}`), skipped during backfill */
  existingDays?: string[];
  /** Lookback window in calendar days (default 30, max 35) */
  days?: number;
}

export interface CalendarBackfillDay {
  value: number;
  basis: "close" | "nav" | "mixed";
}

export interface CalendarBackfillCurrencyCoverage {
  currency: "CNY" | "HKD" | "USD";
  totalHoldings: number;
  coveredHoldings: number;
  missingSymbols: string[];
  backfilledDays: number;
}

export interface CalendarBackfillResponse {
  /** Keyed by `${currency}${YYYY-MM-DD}` */
  days: Record<string, CalendarBackfillDay>;
  coverage: CalendarBackfillCurrencyCoverage[];
  range: {
    start: string;
    end: string;
  };
}
