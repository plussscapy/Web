import { d1Query, isD1Configured } from "@/lib/db/d1-client";
import { getSourceById } from "@/lib/sources";
import { fetchArticleMentions, type ArticleMention } from "@/lib/db/articles-store";
import { ALL_WATCHLIST_CATALOG, type WatchlistItem } from "@/lib/market-data";
import type { PublicationType, SourceTier } from "@/lib/types";
import type { Instrument } from "@/lib/instruments";

type MatchType = "symbol" | "theme";

export interface RelatedMarketNewsItem {
  id: string;
  title: string;
  source: string;
  sourceTier: SourceTier;
  publicationType?: PublicationType;
  publishedAt: string;
  filingType?: string;
  matchType: MatchType;
}

const ETF_THEMES: Readonly<Record<string, readonly string[]>> = {
  "159687": ["亚太低碳精选"],
  "581000": ["大盘成长ETF"],
  "520660": ["港股通央企红利", "港股央企红利"],
  "513530": ["港股通红利", "港股通高股息", "港股高股息"],
  "512890": ["红利低波"],
  "513100": ["纳指100", "纳指ETF", "NASDAQ-100", "NDX"],
  "513500": ["标普五百", "S&P 500", "SPX"],
};

const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;
const MAX_ITEMS = 6;

export function findRelatedNewsEtf(code: string) {
  return ALL_WATCHLIST_CATALOG.find((item) => item.id === `etf-${code}`);
}

function makeThemePattern(theme: string): RegExp {
  const parts = theme.match(/[a-z0-9]+|[^a-z0-9\s]/gi) ?? [];
  const literal = parts.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s*");
  const start = /^[a-z]/i.test(theme) ? "(?<![a-z0-9])" : "";
  const end = /[a-z0-9]$/i.test(theme) ? "(?![a-z0-9])" : "";
  return new RegExp(`${start}${literal}${end}`, "i");
}

export async function loadInstrumentNews(instrument: Instrument, now = new Date()): Promise<RelatedMarketNewsItem[]> {
  let indexed: ArticleMention[] = [];
  if (instrument.symbol && isD1Configured()) {
    try {
      const rows = await d1Query<ArticleMention & { sourceId: string }>(
        `SELECT a.id, title, subtitle, source_id AS sourceId, source_name AS source, source_tier AS sourceTier,
                filing_type AS filingType, published_at AS publishedAt, excerpt
         FROM article_entities e INDEXED BY idx_article_entities_key
         CROSS JOIN articles a ON a.id = e.article_id
         WHERE e.entity_type = 'symbol' AND e.entity_key = ?
           AND julianday(published_at) BETWEEN julianday(?) AND julianday(?)
         ORDER BY julianday(published_at) DESC, a.id DESC LIMIT ?`,
        [instrument.symbol, new Date(now.getTime() - 14 * 86400000).toISOString(), now.toISOString(), MAX_ITEMS],
      );
      indexed = rows.map(row => ({ ...row, publicationType: getSourceById(row.sourceId)?.publicationType }));
    } catch {
      // Deployments without migration 0010 still have the time-window matcher.
    }
  }
  const candidates = indexed.length >= MAX_ITEMS ? [] : await fetchArticleMentions(
    new Date(now.getTime() - 7 * 86400000).toISOString(), now.toISOString(),
  ).catch(error => {
    if (indexed.length) return [];
    throw error;
  });
  const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const code = escape(instrument.code);
  const symbol = escape(instrument.symbol ?? instrument.code);
  const needsContext = instrument.symbol?.startsWith("us") && instrument.code.length <= 3;
  const codePattern = new RegExp(needsContext
    ? `(?:^|[^a-z0-9.])(?:\\$${code}|(?:nasdaq|nyse|amex|us)[.: ]?${code})(?![a-z0-9.])`
    : `(?:^|[^a-z0-9.])(?:${symbol}|${code})(?![a-z0-9]|\\.\\d)`, "i");
  const normalize = (value: string) => value.normalize("NFKC").toLowerCase();
  const name = normalize(instrument.name).trim();
  const compactName = name.replace(/\s+/g, "");
  const namePattern = /^[a-z0-9 .-]+$/.test(name) && name.length >= 4 ? makeThemePattern(name) : undefined;
  const matches = candidates.filter(article => [article.title, article.subtitle ?? "", article.excerpt].some(raw => {
    const field = normalize(raw);
    return codePattern.test(field) || Boolean(namePattern?.test(field)) ||
      (/[^\x00-\x7f]/.test(name) && field.replace(/\s+/g, "").includes(compactName));
  }));
  const byId = new Map([...indexed, ...matches].map(article => [article.id, article]));
  return [...byId.values()].sort((a, b) => Date.parse(b.publishedAt ?? "") - Date.parse(a.publishedAt ?? ""))
    .slice(0, MAX_ITEMS).flatMap(article => article.publishedAt ? [{
      id: article.id, title: article.title, source: article.source, sourceTier: article.sourceTier,
      publicationType: article.publicationType, publishedAt: article.publishedAt,
      filingType: article.filingType ?? undefined, matchType: "symbol" as const,
    }] : []);
}

export async function loadRelatedMarketNews(
  etf: WatchlistItem,
  now = new Date()
): Promise<RelatedMarketNewsItem[]> {
  const beijingDate = new Date(now.getTime() + BEIJING_OFFSET_MS).toISOString().slice(0, 10);
  const candidates = await fetchArticleMentions(`${beijingDate}T00:00:00+08:00`, now.toISOString());
  const codePattern = new RegExp(`(?:^|[^a-z0-9.])(?:(?:sh|sz)[.: ]?)?${etf.code}(?![a-z0-9]|\\.\\d)`, "i");
  const fundName = etf.name.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
  const themePatterns = [etf.sector, ...(ETF_THEMES[etf.code] ?? [])].map(makeThemePattern);

  const matches: RelatedMarketNewsItem[] = [];
  for (const article of candidates) {
    if (!article.publishedAt) continue;
    const fields = [article.title, article.subtitle ?? "", article.excerpt].map((value) =>
      value.normalize("NFKC").toLowerCase()
    );
    const direct = fields.some((field) => codePattern.test(field) || field.replace(/\s+/g, "").includes(fundName));
    if (!direct && !fields.some((field) => themePatterns.some((pattern) => pattern.test(field)))) continue;

    matches.push({
      id: article.id,
      title: article.title,
      source: article.source,
      sourceTier: article.sourceTier,
      publicationType: article.publicationType,
      publishedAt: article.publishedAt,
      filingType: article.filingType ?? undefined,
      matchType: direct ? "symbol" : "theme",
    });
  }

  return matches.sort((a, b) =>
    Number(b.matchType === "symbol") - Number(a.matchType === "symbol") ||
    Date.parse(b.publishedAt) - Date.parse(a.publishedAt) ||
    Number(b.sourceTier === "primary") - Number(a.sourceTier === "primary") ||
    a.id.localeCompare(b.id)
  ).slice(0, MAX_ITEMS);
}
