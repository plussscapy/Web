/// <reference path="./workers-ambient.d.ts" />

export type ArticleChannel = "A股" | "港股" | "美股" | "宏观政策" | "财报研报";
export type SourceTier = "primary" | "media";
export type PublicationType = "personal";
export type MarketSentiment = "bullish" | "bearish";
export type MarketRange = "1d" | "5d" | "1m" | "1y";

export interface ArticleCover {
  aspect: "4/3" | "3/2" | "16/10";
  tone: "cobalt" | "indigo" | "teal" | "violet";
  label: string;
  tag: string;
  pattern: "grid" | "nodes" | "waves" | "chips";
  imageUrl?: string;
}

export interface IngestArticle {
  id: string;
  title: string;
  subtitle?: string;
  channel: ArticleChannel;
  sourceId: string;
  sourceName: string;
  sourceTier: SourceTier;
  sentiment?: MarketSentiment;
  filingType?: string;
  sourceUrl: string;
  publishedAt: string;
  publishedLabel: string;
  readTime: string;
  bookmarkCount: number;
  isLead: boolean;
  isSecondaryFocus: boolean;
  excerpt: string;
  keyPoints: string[];
  paragraphs: string[];
  cover?: ArticleCover;
  importanceScore: number;
}

export interface TrendPoint {
  label: string;
  value: number;
  volume?: number;
  volumeCheck?: "matched" | "conflict";
  provider?: "tencent" | "yahoo" | "eastmoney" | "ths" | "mixed";
  time: string;
  open?: number;
  high?: number;
  low?: number;
}

export interface BoardQuotePatch {
  id: string;
  price: number;
  prevClose: number;
  open: number;
  high: number;
  low: number;
  change: number;
  changePct: number;
  turnover?: string;
  amplitude?: string;
  turnoverRate?: string;
  updatedAt: string;
  quoteSource?: string;
  breadth?: {
    title?: string;
    up: number;
    flat: number;
    down: number;
    totalTurnover?: string;
    leadingSectors?: string[];
  };
  series?: Partial<Record<MarketRange, TrendPoint[]>>;
}

export interface WatchlistQuotePatch {
  id: string;
  price: number;
  changePct: number;
  changeVal: number;
  open: number;
  high: number;
  low: number;
  turnover?: string;
  spark?: number[];
  updatedAt?: string;
  quoteSource?: string;
  preMarket?: {
    label: string;
    price: number;
    changePct: number;
    changeVal: number;
  };
}

export interface RegionTilePatch {
  id: string;
  changePct: number;
  pointValue?: string;
}

export interface GlobalSectorPatch {
  id: string;
  changePct: number;
}

export interface MarketBoardsSnapshot {
  updatedAt: string;
  quotes: Record<string, BoardQuotePatch>;
}

export interface MarketHistorySnapshot {
  updatedAt: string;
  series: Record<string, { daily?: TrendPoint[]; fiveDay?: TrendPoint[]; dailyObservedAt?: string }>;
}

export interface MarketWatchlistSnapshot {
  updatedAt: string;
  quotes: Record<string, WatchlistQuotePatch>;
}

export interface MarketRegionsSnapshot {
  updatedAt: string;
  koreaIndices: Record<string, RegionTilePatch>;
  koreaSectors: Record<string, RegionTilePatch>;
  japanIndices: Record<string, RegionTilePatch>;
  japanSectors: Record<string, RegionTilePatch>;
}

export interface MarketGlobalSectorsSnapshot {
  updatedAt: string;
  sectors: Record<string, GlobalSectorPatch>;
}

export interface IngestRunRecord {
  id: string;
  jobType: "news" | "market" | "sectors" | "cleanup";
  sourceId: string;
  status: "ok" | "partial" | "error" | "skipped";
  fetchedCount: number;
  writtenCount: number;
  durationMs: number;
  errorMessage?: string;
}

export interface SourceFetchResult {
  sourceId: string;
  articles: IngestArticle[];
  durationMs: number;
  error?: string;
}

export interface Env {
  DB: D1Database;
  CRON_SECRET?: string;
}
