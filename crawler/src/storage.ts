import { decodeHistory, encodeHistory } from "./market-history";
import type { MarketHistorySnapshot } from "./types";
import { editorialCandidatesSql, editorialFocusUpdates, type EditorialCandidate } from "./editorial.js";
import { extractArticleEntities, type EntityExtractionInput } from "./entity-extractor.js";
import { FEED_SOURCES } from "./feed-sources.js";
import type { IngestArticle, IngestRunRecord } from "./types.js";

export async function registerFeedSources(db: D1Database): Promise<void> {
  const values = FEED_SOURCES.map(() => "(?, ?, ?, ?, ?, ?, ?, ?)").join(", ");
  await db.prepare(
    `INSERT INTO sources (id, name, tier, market, ingest_type, homepage_url, description, sort_order)
     VALUES ${values}
     ON CONFLICT(id) DO NOTHING`,
  ).bind(...FEED_SOURCES.flatMap((source, index) => [
    source.id, source.name, source.tier, source.market, source.ingestType,
    source.homepageUrl, source.description, 100 + index,
  ])).run();
}

/**
 * 批量幂等写入文章到 Cloudflare D1（保留已有收藏计数）
 */
export async function upsertArticlesBatch(
  db: D1Database,
  articles: IngestArticle[]
): Promise<number> {
  if (articles.length === 0) return 0;

  // D1 批量执行分片（每批最多 25 条，控制单次语句规模）
  const chunkSize = 25;
  let written = 0;

  for (let i = 0; i < articles.length; i += chunkSize) {
    const chunk = articles.slice(i, i + chunkSize);
    const statements = chunk.map((a) =>
      db
        .prepare(
          `INSERT INTO articles (
            id, title, subtitle, channel, source_id, source_name, source_tier,
            sentiment, filing_type, source_url, published_at, published_label,
            read_time, bookmark_count, source_priority, is_lead, is_secondary_focus,
            excerpt, key_points_json, paragraphs_json, cover_json, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
          ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            subtitle = COALESCE(excluded.subtitle, articles.subtitle),
            channel = excluded.channel,
            sentiment = COALESCE(excluded.sentiment, articles.sentiment),
            filing_type = COALESCE(excluded.filing_type, articles.filing_type),
            published_at = COALESCE(NULLIF(excluded.published_at, ''), articles.published_at),
            published_label = CASE WHEN excluded.published_at = '' THEN articles.published_label ELSE excluded.published_label END,
            source_priority = excluded.source_priority,
            excerpt = excluded.excerpt,
            key_points_json = excluded.key_points_json,
            paragraphs_json = CASE
              WHEN length(excluded.paragraphs_json) >= length(articles.paragraphs_json)
              THEN excluded.paragraphs_json
              ELSE articles.paragraphs_json
            END,
            read_time = CASE
              WHEN length(excluded.paragraphs_json) >= length(articles.paragraphs_json)
              THEN excluded.read_time
              ELSE articles.read_time
            END,
            cover_json = COALESCE(excluded.cover_json, articles.cover_json),
            updated_at = datetime('now')
          RETURNING id, title, subtitle, channel, excerpt, filing_type AS filingType, source_id AS sourceId`
        )
        .bind(
          a.id,
          a.title,
          a.subtitle ?? null,
          a.channel,
          a.sourceId,
          a.sourceName,
          a.sourceTier,
          a.sentiment ?? null,
          a.filingType ?? null,
          a.sourceUrl,
          a.publishedAt,
          a.publishedLabel,
          a.readTime,
          a.bookmarkCount,
          a.importanceScore,
          a.isLead ? 1 : 0,
          a.isSecondaryFocus ? 1 : 0,
          a.excerpt,
          JSON.stringify(a.keyPoints),
          JSON.stringify(a.paragraphs),
          a.cover ? JSON.stringify(a.cover) : null
        )
    );

    // Use the persisted fields, including subtitle/filing type retained by COALESCE on updates.
    const saved = await db.batch<EntityExtractionInput & { id: string }>(statements);
    await syncArticleEntitiesBatch(db, saved.map((result, i) => result.results?.[0] ?? chunk[i]));
    written += chunk.length;
  }

  return written;
}

/**
 * 同步写入文章实体倒排索引（article_entities），若表尚未迁移则静默跳过以免中断资讯入库。
 */
export async function syncArticleEntitiesBatch(
  db: D1Database,
  articles: Array<EntityExtractionInput & { id: string }>
): Promise<number> {
  if (articles.length === 0) return 0;

  const maxRowsPerStmt = 20;
  const batches: D1PreparedStatement[][] = [[]];
  let entityCount = 0;

  for (const article of articles) {
    const entities = extractArticleEntities(article);
    // Keep an article's deletion and all replacement rows in the same atomic batch.
    let statements = batches[batches.length - 1];
    if (statements.length && statements.length + 1 + Math.ceil(entities.length / maxRowsPerStmt) > 40) {
      statements = [];
      batches.push(statements);
    }
    statements.push(db.prepare(`DELETE FROM article_entities WHERE article_id = ? AND match_source = 'rule'`).bind(article.id));
    // Keep bind parameters <= 80 per statement (4 params per row * 20 rows = 80)
    for (let i = 0; i < entities.length; i += maxRowsPerStmt) {
      const slice = entities.slice(i, i + maxRowsPerStmt);
      const placeholders = slice.map(() => "(?, ?, ?, ?)").join(", ");
      const params = slice.flatMap((entity) => [
        article.id,
        entity.entityType,
        entity.entityKey,
        entity.matchSource,
      ]);
      statements.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO article_entities (article_id, entity_type, entity_key, match_source)
             VALUES ${placeholders}`
          )
          .bind(...params)
      );
      entityCount += slice.length;
    }
  }

  try {
    for (const batch of batches) await db.batch(batch);
    return entityCount;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("no such table") && message.includes("article_entities")) {
      return 0;
    }
    throw error;
  }
}

export async function refreshEditorialFocus(db: D1Database): Promise<void> {
  const recent = await db.prepare(editorialCandidatesSql).all<EditorialCandidate>();
  const statements = editorialFocusUpdates(recent.results ?? []);
  await db.batch(statements.map(({ sql, params }) => db.prepare(sql).bind(...params)));
}

/**
 * 读取并合并写入行情快照（保留历史未更新的字段，永不因单源抖动覆盖为空）
 */
export async function readMarketSnapshot<T>(db: D1Database, key: string): Promise<T | null> {
  const row = await db
    .prepare(`SELECT payload_json FROM market_snapshots WHERE snapshot_key = ? LIMIT 1`)
    .bind(key)
    .first<{ payload_json: string }>();

  if (!row?.payload_json) return null;
  try {
    return (key === "history" ? decodeHistory(row.payload_json) : JSON.parse(row.payload_json)) as T;
  } catch {
    return null;
  }
}

export async function writeMarketSnapshot(
  db: D1Database,
  key: string,
  payload: unknown,
  source = "cf-crawler"
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO market_snapshots (snapshot_key, payload_json, source, updated_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(snapshot_key) DO UPDATE SET
         payload_json = excluded.payload_json,
         source = excluded.source,
         updated_at = datetime('now')
       WHERE COALESCE(json_extract(excluded.payload_json, '$.updatedAt'), '') >=
             COALESCE(json_extract(market_snapshots.payload_json, '$.updatedAt'), '')`
    )
    .bind(key, JSON.stringify(key === "history" ? encodeHistory(payload as MarketHistorySnapshot) : payload), source)
    .run();
}

export async function recordIngestRuns(db: D1Database, runs: IngestRunRecord[]): Promise<void> {
  if (runs.length === 0) return;
  const stmts = runs.map((r) =>
    db
      .prepare(
        `INSERT INTO ingest_runs (
          id, job_type, source_id, status, fetched_count, written_count,
          duration_ms, error_message, started_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
      )
      .bind(
        r.id,
        r.jobType,
        r.sourceId,
        r.status,
        r.fetchedCount,
        r.writtenCount,
        r.durationMs,
        r.errorMessage ? r.errorMessage.slice(0, 500) : null
      )
  );
  await db.batch(stmts);
}

/**
 * 每日定时清理：删除 30 天前且未被用户收藏的旧资讯 + 14 天前的抓取日志
 */
export async function runDailyCleanup(db: D1Database): Promise<{
  deletedArticles: number;
  deletedRuns: number;
}> {
  const delArticles = await db
    .prepare(
      `DELETE FROM articles
       WHERE COALESCE(datetime(published_at), created_at) < datetime('now', '-30 days')
         AND is_lead = 0
         AND is_secondary_focus = 0
         AND id NOT IN (SELECT DISTINCT article_id FROM user_bookmarks)`
    )
    .run();

  try {
    await db
      .prepare(`DELETE FROM article_entities WHERE article_id NOT IN (SELECT id FROM articles)`)
      .run();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.includes("no such table")) {
      throw error;
    }
  }

  const delRuns = await db
    .prepare(`DELETE FROM ingest_runs WHERE datetime(started_at) < datetime('now', '-14 days')`)
    .run();

  return {
    deletedArticles: delArticles.meta?.changes ?? 0,
    deletedRuns: delRuns.meta?.changes ?? 0,
  };
}
