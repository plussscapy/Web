import { d1Execute, d1Query, isD1Configured, type D1Param } from "@/lib/db/d1-client";
import {
  getAllArticles as getDemoArticles,
  getArticleById as getDemoArticleById,
  getRelatedArticles as getDemoRelatedArticles,
  queryArticles as queryDemoArticles,
} from "@/lib/news-repository";
import { withNewsCover } from "@/lib/news-covers";
import type { ArticleChannel, Channel } from "@/lib/site-config";
import { getSourceById, NEWS_SOURCES } from "@/lib/sources";
import type { Article, ArticleCover, MarketSentiment, NewsSource, SourceTier } from "@/lib/types";

export type DataSourceMode = "cloudflare-d1" | "demo-fallback";

export type ArticleMention = Pick<
  Article,
  "id" | "title" | "subtitle" | "source" | "sourceTier" | "publicationType" | "filingType" | "publishedAt" | "excerpt"
>;

interface ArticleRow {
  id: string;
  title: string;
  subtitle: string | null;
  channel: string;
  source_id: string;
  source_name: string;
  source_tier: string;
  sentiment: string | null;
  filing_type: string | null;
  source_url: string;
  published_at: string;
  published_label: string;
  read_time: string;
  bookmark_count: number;
  is_lead: number;
  is_secondary_focus: number;
  excerpt: string;
  key_points_json: string;
  paragraphs_json?: string | null;
  cover_json: string | null;
}

interface SourceRow {
  id: string;
  name: string;
  tier: string;
  market: string;
  ingest_type: string;
  homepage_url: string;
  description: string;
}

// 轻量列投影：列表页不回传体积庞大的 paragraphs_json（点击阅读时按需拉取全文），体积缩小 15 倍+
const ARTICLE_LIST_COLUMNS = `
  id, title, subtitle, channel, source_id, source_name, source_tier,
  sentiment, filing_type, source_url, published_at, published_label,
  read_time, bookmark_count, is_lead, is_secondary_focus,
  excerpt, key_points_json, cover_json
`;

// 30 秒服务端内存短缓存，Tab 切换无需每次重复跨海请求 D1 REST API
const CACHE_TTL_MS = 30_000;
let articlesListCache: {
  items: Article[];
  sourceMode: DataSourceMode;
  expiresAt: number;
} | null = null;

let sourcesCache: {
  items: NewsSource[];
  sourceMode: DataSourceMode;
  expiresAt: number;
} | null = null;

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function formatDynamicPublishedLabel(publishedAt: string | null, fallback: string): string {
  if (!publishedAt) return "发布时间未知";
  const ts = Date.parse(publishedAt);
  if (Number.isNaN(ts)) return fallback;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "刚刚";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}分钟前`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}小时前`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay}天前`;
  const bj = new Date(ts + 8 * 60 * 60 * 1000);
  return `${String(bj.getUTCMonth() + 1).padStart(2, "0")}-${String(bj.getUTCDate()).padStart(2, "0")}`;
}

function mapRowToArticle(row: ArticleRow): Article {
  const cover = safeJsonParse<ArticleCover | null>(row.cover_json, null);
  return withNewsCover({
    id: row.id,
    title: row.title,
    subtitle: row.subtitle ?? undefined,
    channel: row.channel as ArticleChannel,
    sourceId: row.source_id,
    source: row.source_name,
    sourceTier: (row.source_tier === "primary" ? "primary" : "media") as SourceTier,
    publicationType: getSourceById(row.source_id)?.publicationType,
    sentiment:
      row.sentiment === "bullish" || row.sentiment === "bearish"
        ? (row.sentiment as MarketSentiment)
        : undefined,
    filingType: row.filing_type ?? undefined,
    sourceUrl: row.source_url,
    publishedAt: row.published_at || null,
    publishedLabel: formatDynamicPublishedLabel(row.published_at, row.published_label),
    readTime: row.read_time,
    bookmarkCount: Number(row.bookmark_count) || 0,
    isLead: Boolean(row.is_lead),
    isSecondaryFocus: Boolean(row.is_secondary_focus),
    excerpt: row.excerpt,
    keyPoints: safeJsonParse<string[]>(row.key_points_json, []),
    paragraphs: safeJsonParse<string[]>(row.paragraphs_json, []),
    cover: cover ?? undefined,
  });
}

function mapRowToSource(row: SourceRow): NewsSource {
  return {
    id: row.id,
    name: row.name,
    tier: (row.tier === "primary" ? "primary" : "media") as SourceTier,
    publicationType: getSourceById(row.id)?.publicationType,
    market: row.market as ArticleChannel,
    ingestType: row.ingest_type,
    homepageUrl: row.homepage_url,
    description: row.description,
  };
}

export async function fetchAllSources(): Promise<{
  items: NewsSource[];
  sourceMode: DataSourceMode;
}> {
  if (!isD1Configured()) {
    return { items: NEWS_SOURCES, sourceMode: "demo-fallback" };
  }

  if (sourcesCache && sourcesCache.expiresAt > Date.now()) {
    return { items: sourcesCache.items, sourceMode: sourcesCache.sourceMode };
  }

  try {
    const rows = await d1Query<SourceRow>(
      `SELECT id, name, tier, market, ingest_type, homepage_url, description
       FROM sources
       ORDER BY sort_order ASC, id ASC`
    );
    const items = rows.length === 0 ? NEWS_SOURCES : rows.map(mapRowToSource);
    sourcesCache = { items, sourceMode: "cloudflare-d1", expiresAt: Date.now() + CACHE_TTL_MS * 4 };
    return { items, sourceMode: "cloudflare-d1" };
  } catch (error) {
    console.error("[D1] fetchAllSources failed, falling back to local sources:", error);
    return { items: NEWS_SOURCES, sourceMode: "demo-fallback" };
  }
}

export async function fetchAllArticles(): Promise<{
  items: Article[];
  sourceMode: DataSourceMode;
}> {
  if (!isD1Configured()) {
    return { items: getDemoArticles().map(withNewsCover), sourceMode: "demo-fallback" };
  }

  if (articlesListCache && articlesListCache.expiresAt > Date.now()) {
    return {
      items: articlesListCache.items.map((a) => ({
        ...a,
        publishedLabel: formatDynamicPublishedLabel(a.publishedAt, a.publishedLabel),
      })),
      sourceMode: articlesListCache.sourceMode,
    };
  }

  try {
    const rows = await d1Query<ArticleRow>(
      `SELECT ${ARTICLE_LIST_COLUMNS}
       FROM articles
       ORDER BY is_lead DESC, is_secondary_focus DESC, julianday(published_at) DESC, id DESC
       LIMIT 120`
    );
    const items = rows.map(mapRowToArticle);
    articlesListCache = { items, sourceMode: "cloudflare-d1", expiresAt: Date.now() + CACHE_TTL_MS };
    return { items, sourceMode: "cloudflare-d1" };
  } catch (error) {
    console.error("[D1] fetchAllArticles failed, falling back to demo data:", error);
    if (articlesListCache) {
      return { items: articlesListCache.items, sourceMode: articlesListCache.sourceMode };
    }
    return { items: getDemoArticles().map(withNewsCover), sourceMode: "demo-fallback" };
  }
}

export async function fetchArticleMentions(start: string, end: string): Promise<ArticleMention[]> {
  if (!isD1Configured()) {
    const from = Date.parse(start);
    const to = Date.parse(end);
    return getDemoArticles().filter(({ publishedAt }) => {
      const time = Date.parse(publishedAt ?? "");
      return time >= from && time <= to;
    });
  }

  const rows = await d1Query<ArticleMention & { source_id: string }>(
    `SELECT id, title, subtitle, source_id, source_name AS source, source_tier AS sourceTier,
            filing_type AS filingType, published_at AS publishedAt, excerpt
     FROM articles
     WHERE julianday(published_at) BETWEEN julianday(?) AND julianday(?)`,
    [start, end]
  );

  return rows.map(({ source_id, ...item }) => ({
    ...item,
    publicationType: getSourceById(source_id)?.publicationType,
  }));
}

export async function fetchArticleSummaries(ids: string[]): Promise<Article[]> {
  if (!ids.length) return [];
  if (!isD1Configured()) return getDemoArticles().filter((item) => ids.includes(item.id)).map(withNewsCover);
  const rows = await d1Query<ArticleRow>(
    `SELECT ${ARTICLE_LIST_COLUMNS} FROM articles WHERE id IN (${ids.map(() => "?").join(",")})`,
    ids
  );
  return rows.map(mapRowToArticle);
}

export async function fetchQueryArticles(params?: {
  channel?: Channel | string;
  q?: string;
  tier?: SourceTier;
  limit?: number;
}): Promise<{
  items: Article[];
  sourceMode: DataSourceMode;
}> {
  if (!isD1Configured()) {
    return { items: queryDemoArticles(params).map(withNewsCover), sourceMode: "demo-fallback" };
  }

  const hasFilters = Boolean(
    (params?.channel && params.channel !== "全部") ||
      params?.tier ||
      params?.q?.trim()
  );

  // 无筛选条件的默认列表查询直接复用热缓存，大幅加速前端初始化与 Tab 切换
  if (!hasFilters && !params?.limit) {
    return fetchAllArticles();
  }

  try {
    const conditions: string[] = [];
    const sqlParams: D1Param[] = [];

    const channel = params?.channel && params.channel !== "全部" ? params.channel : undefined;
    if (channel) {
      conditions.push("channel = ?");
      sqlParams.push(channel);
    }

    if (params?.tier) {
      conditions.push("source_tier = ?");
      sqlParams.push(params.tier);
    }

    const q = params?.q?.trim();
    if (q) {
      const fields = ["title", "subtitle", "excerpt", "source_name", "filing_type", "channel", "key_points_json", "paragraphs_json"];
      const pattern = `%${q.replace(/[!%_]/g, "!$&")}%`;
      conditions.push("(" + fields.map(field => `${field} LIKE ? ESCAPE '!'`).join(" OR ") + ")");
      sqlParams.push(...fields.map(() => pattern));
    }

    const limit = Math.min(Math.max(params?.limit ?? 120, 1), 200);
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const rows = await d1Query<ArticleRow>(
      `SELECT ${ARTICLE_LIST_COLUMNS}
       FROM articles
       ${whereClause}
       ORDER BY is_lead DESC, is_secondary_focus DESC, julianday(published_at) DESC, id DESC
       LIMIT ?`,
      [...sqlParams, limit]
    );

    return { items: rows.map(mapRowToArticle), sourceMode: "cloudflare-d1" };
  } catch (error) {
    console.error("[D1] fetchQueryArticles failed, falling back to demo data:", error);
    return { items: queryDemoArticles(params).map(withNewsCover), sourceMode: "demo-fallback" };
  }
}

function demoArticleWithIllustration(id: string): Article | undefined {
  const article = getDemoArticleById(id);
  return article ? withNewsCover(article) : undefined;
}

export async function fetchArticleById(id: string): Promise<{
  article: Article | undefined;
  sourceMode: DataSourceMode;
}> {
  if (!isD1Configured()) {
    return { article: demoArticleWithIllustration(id), sourceMode: "demo-fallback" };
  }

  try {
    const rows = await d1Query<ArticleRow>(`SELECT * FROM articles WHERE id = ? LIMIT 1`, [id]);
    return {
      article: rows[0] ? mapRowToArticle(rows[0]) : undefined,
      sourceMode: "cloudflare-d1",
    };
  } catch (error) {
    console.error("[D1] fetchArticleById failed, falling back to demo data:", error);
    return { article: demoArticleWithIllustration(id), sourceMode: "demo-fallback" };
  }
}

export async function fetchRelatedArticles(article: Article, limit = 4): Promise<Article[]> {
  if (!isD1Configured()) {
    return getDemoRelatedArticles(article, limit).map(withNewsCover);
  }

  try {
    const rows = await d1Query<ArticleRow>(
      `SELECT ${ARTICLE_LIST_COLUMNS}
       FROM articles
       WHERE id != ?
       ORDER BY CASE WHEN channel = ? THEN 0 ELSE 1 END ASC, julianday(published_at) DESC, id DESC
       LIMIT ?`,
      [article.id, article.channel, limit]
    );
    return rows.map(mapRowToArticle);
  } catch (error) {
    console.error("[D1] fetchRelatedArticles failed, falling back to demo data:", error);
    return getDemoRelatedArticles(article, limit).map(withNewsCover);
  }
}

export async function upsertArticle(article: Article): Promise<void> {
  articlesListCache = null;
  await d1Execute(
    `INSERT INTO articles (
      id, title, subtitle, channel, source_id, source_name, source_tier,
      sentiment, filing_type, source_url, published_at, published_label,
      read_time, bookmark_count, is_lead, is_secondary_focus,
      excerpt, key_points_json, paragraphs_json, cover_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      subtitle = excluded.subtitle,
      channel = excluded.channel,
      source_id = excluded.source_id,
      source_name = excluded.source_name,
      source_tier = excluded.source_tier,
      sentiment = excluded.sentiment,
      filing_type = excluded.filing_type,
      source_url = excluded.source_url,
      published_at = COALESCE(NULLIF(excluded.published_at, ''), articles.published_at),
      published_label = CASE WHEN excluded.published_at = '' THEN articles.published_label ELSE excluded.published_label END,
      read_time = excluded.read_time,
      is_lead = excluded.is_lead,
      is_secondary_focus = excluded.is_secondary_focus,
      excerpt = excluded.excerpt,
      key_points_json = excluded.key_points_json,
      paragraphs_json = excluded.paragraphs_json,
      cover_json = excluded.cover_json,
      updated_at = datetime('now')`,
    [
      article.id,
      article.title,
      article.subtitle ?? null,
      article.channel,
      article.sourceId,
      article.source,
      article.sourceTier,
      article.sentiment ?? null,
      article.filingType ?? null,
      article.sourceUrl,
      article.publishedAt ?? "",
      article.publishedLabel,
      article.readTime,
      article.bookmarkCount,
      article.isLead ? 1 : 0,
      article.isSecondaryFocus ? 1 : 0,
      article.excerpt,
      JSON.stringify(article.keyPoints),
      JSON.stringify(article.paragraphs),
      article.cover ? JSON.stringify(article.cover) : null,
    ]
  );
}
