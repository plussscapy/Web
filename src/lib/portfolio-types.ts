import type { Article, MarketSentiment, SourceTier } from "@/lib/types";

export type PortfolioNewsReason =
  | { level: "direct"; holdingName: string; symbol: string; isHeld: boolean }
  | {
      level: "constituent";
      holdingName: string;
      holdingSymbol: string;
      constituentName: string;
      constituentSymbol?: string;
      weight?: number;
    }
  | { level: "theme"; key: string; label: string };

export interface PortfolioFeedItem {
  article: Article;
  reasons: PortfolioNewsReason[];
  /** 1 = L1持仓直击, 2 = L2基金重仓穿透, 3 = L1自选直击, 4 = L3赛道宏观 */
  tier: 1 | 2 | 3 | 4;
  maxWeight: number;
}

export interface PortfolioHoldingAlert {
  id: string;
  title: string;
  source: string;
  sourceTier: SourceTier;
  publishedAt: string | null;
  publishedLabel: string;
  sentiment?: MarketSentiment;
  reason: PortfolioNewsReason;
}

export interface PenetrationSource {
  holdingSymbol: string;
  holdingName: string;
  kind: "direct" | "fund";
  /** Contribution to total currency portfolio (%) when valued */
  portfolioWeightPct?: number;
  /** Weight inside the fund disclosure (%) if kind === "fund" */
  fundWeightPct?: number;
  reportDate?: string;
}

export interface PenetratedConstituent {
  symbol?: string;
  code: string;
  name: string;
  /** Combined penetration weight % within that currency's valued holdings */
  weightPct: number;
  sources: PenetrationSource[];
}

export interface CurrencyDiagnosis {
  currency: "CNY" | "HKD" | "USD";
  totalValue: number;
  holdingCount: number;
  valuedHoldingCount: number;
  fundCount: number;
  disclosedFundCount: number;
  disclosureDates: string[];
  categories: Array<{
    key: "stock" | "etf" | "fund";
    label: string;
    value: number;
    pct: number;
  }>;
  topConstituents: PenetratedConstituent[];
  overlappingCount: number;
}

export interface PortfolioDiagnosis {
  asOf: string;
  byCurrency: CurrencyDiagnosis[];
}

export interface PortfolioFeedHoldingInput {
  symbol: string;
  name?: string;
  value?: number;
  currency?: "CNY" | "HKD" | "USD";
  kind?: string;
}

export interface PortfolioFeedWatchlistInput {
  symbol: string;
  name?: string;
  kind?: string;
}

export interface PortfolioFeedRequest {
  holdings?: PortfolioFeedHoldingInput[];
  watchlist?: PortfolioFeedWatchlistInput[];
  limit?: number;
  includeDiagnosis?: boolean;
}

export interface PortfolioFeedResponse {
  items: PortfolioFeedItem[];
  holdingAlerts: Record<string, PortfolioHoldingAlert[]>;
  diagnosis?: PortfolioDiagnosis;
  meta: {
    sourceMode: "cloudflare-d1" | "demo-fallback";
    usedEntityIndex: boolean;
    heldCount: number;
    watchCount: number;
    expandedConstituentCount: number;
    checkedAt: string;
  };
}
