import type { ArticleChannel } from "./site-config";

export type CoverAspect = "4/3" | "3/2" | "16/10";
export type CoverTone = "cobalt" | "indigo" | "teal" | "violet";
export type SourceTier = "primary" | "media";
export type MarketSentiment = "bullish" | "bearish";

export interface NewsSource {
  id: string;
  name: string;
  tier: SourceTier;
  market: ArticleChannel;
  ingestType: string;
  homepageUrl: string;
  description: string;
}

export interface ArticleCover {
  aspect: CoverAspect;
  tone: CoverTone;
  label: string;
  tag: string;
  pattern: "grid" | "nodes" | "waves" | "chips";
  imageUrl?: string;
}

export interface Article {
  id: string;
  title: string;
  subtitle?: string;
  channel: ArticleChannel;
  sourceId: string;
  source: string;
  sourceTier: SourceTier;
  sentiment?: MarketSentiment;
  filingType?: string;
  sourceUrl: string;
  publishedAt: string;
  publishedLabel: string;
  readTime: string;
  bookmarkCount: number;
  isLead?: boolean;
  isSecondaryFocus?: boolean;
  excerpt: string;
  keyPoints: string[];
  paragraphs: string[];
  cover?: ArticleCover;
}
