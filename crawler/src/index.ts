import { fetchCoreMarketData, fetchSectorsAndHistory } from "./market-sources.js";
import { fetchAllNewsSources } from "./news-sources.js";
import { getBeijingParts, isActiveMarketWindow, isLiveIndexWindow } from "./rules.js";
import {
  refreshEditorialFocus,
  readMarketSnapshot,
  recordIngestRuns,
  registerFeedSources,
  runDailyCleanup,
  upsertArticlesBatch,
  writeMarketSnapshot,
} from "./storage.js";
import type {
  Env,
  IngestArticle,
  IngestRunRecord,
  MarketBoardsSnapshot,
  MarketGlobalSectorsSnapshot,
  MarketHistorySnapshot,
  MarketRegionsSnapshot,
  MarketWatchlistSnapshot,
} from "./types.js";

const CRON_NEWS = "*/5 * * * *";
const CRON_MARKET = "* * * * *";
const CRON_SECTORS = "4-59/15 * * * *";
const CRON_CLEANUP = "0 19 * * *"; // 每日北京时间 03:00

function logJson(event: string, payload: Record<string, unknown>): void {
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      service: "ai-news-crawler",
      event,
      ...payload,
    })
  );
}

/**
 * 常量时间比较 Secret，避免时序侧信道
 */
async function verifyBearerToken(request: Request, expectedSecret?: string): Promise<boolean> {
  if (!expectedSecret) return false;
  const authHeader = request.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) return false;

  const enc = new TextEncoder();
  const [aHash, bHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(token)),
    crypto.subtle.digest("SHA-256", enc.encode(expectedSecret)),
  ]);
  const a = new Uint8Array(aHash);
  const b = new Uint8Array(bHash);
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function runNewsJob(db: D1Database, includeSupplementalFeeds = true): Promise<{
  totalFetched: number;
  totalWritten: number;
  sources: Array<{ sourceId: string; count: number; error?: string; durationMs: number }>;
}> {
  const results = await fetchAllNewsSources(includeSupplementalFeeds);
  if (includeSupplementalFeeds) await registerFeedSources(db);
  const allArticles: IngestArticle[] = [];
  const runs: IngestRunRecord[] = [];

  for (const res of results) {
    allArticles.push(...res.articles);
    runs.push({
      id: crypto.randomUUID(),
      jobType: "news",
      sourceId: res.sourceId,
      status: res.error ? "error" : "ok",
      fetchedCount: res.articles.length,
      writtenCount: res.articles.length,
      durationMs: res.durationMs,
      errorMessage: res.error,
    });
  }

  // 按时间降序排序并批量幂等写入
  allArticles.sort((a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0));
  const written = await upsertArticlesBatch(db, allArticles);

  await refreshEditorialFocus(db);
  await recordIngestRuns(db, runs);

  const summary = {
    totalFetched: allArticles.length,
    totalWritten: written,
    sources: results.map((r) => ({
      sourceId: r.sourceId,
      count: r.articles.length,
      durationMs: r.durationMs,
      ...(r.error ? { error: r.error } : {}),
    })),
  };
  logJson("job.news.completed", summary);
  return summary;
}

async function runMarketJob(db: D1Database, force = false): Promise<{
  skipped?: boolean;
  fetchedCount: number;
  boardsCount: number;
  watchlistCount: number;
  errors: string[];
}> {
  const t0 = Date.now();
  const { minute } = getBeijingParts();
  const refreshWatchlist = force || (minute % 5 === 2 && (isActiveMarketWindow() || minute < 10));
  if (!refreshWatchlist && !isLiveIndexWindow()) {
    return { skipped: true, fetchedCount: 0, boardsCount: 0, watchlistCount: 0, errors: [] };
  }

  const previousBoards = await readMarketSnapshot<MarketBoardsSnapshot>(db, "boards");
  const previousWatchlist = refreshWatchlist
    ? await readMarketSnapshot<MarketWatchlistSnapshot>(db, "watchlist")
    : null;
  const data = await fetchCoreMarketData(previousBoards, previousWatchlist, refreshWatchlist);

  await Promise.all([
    data.boards.updatedAt && writeMarketSnapshot(db, "boards", data.boards),
    refreshWatchlist && data.watchlist.updatedAt && writeMarketSnapshot(db, "watchlist", data.watchlist),
    recordIngestRuns(db, [
      {
        id: crypto.randomUUID(),
        jobType: "market",
        sourceId: "core-market",
        status: data.errors.length === 0 ? "ok" : data.fetchedCount > 0 ? "partial" : "error",
        fetchedCount: data.fetchedCount,
        writtenCount: Object.keys(data.boards.quotes).length + Object.keys(data.watchlist.quotes).length,
        durationMs: Date.now() - t0,
        errorMessage: data.errors.length > 0 ? data.errors.join("; ") : undefined,
      },
    ]),
  ]);

  const summary = {
    fetchedCount: data.fetchedCount,
    boardsCount: Object.keys(data.boards.quotes).length,
    watchlistCount: Object.keys(data.watchlist.quotes).length,
    errors: data.errors,
  };
  logJson("job.market.completed", summary);
  return summary;
}

async function runSectorsJob(db: D1Database, force = false): Promise<{
  skipped?: boolean;
  fetchedCount: number;
  errors: string[];
}> {
  const t0 = Date.now();
  const { minute } = getBeijingParts();
  if (!force && !isActiveMarketWindow() && minute >= 20) {
    return { skipped: true, fetchedCount: 0, errors: [] };
  }

  const [prevHistory, prevRegions, prevGlobal] = await Promise.all([
    readMarketSnapshot<MarketHistorySnapshot>(db, "history"),
    readMarketSnapshot<MarketRegionsSnapshot>(db, "regions"),
    readMarketSnapshot<MarketGlobalSectorsSnapshot>(db, "global_sectors"),
  ]);

  const historyGroup = minute % 30 < 15 ? 0 : 1;
  const data = await fetchSectorsAndHistory(prevHistory, prevRegions, prevGlobal, historyGroup);

  const writes: Promise<unknown>[] = [
    writeMarketSnapshot(db, "regions", data.regions, "cf-crawler"),
    writeMarketSnapshot(db, "global_sectors", data.globalSectors, "cf-crawler"),
  ];
  if (data.history.updatedAt) {
    writes.push(writeMarketSnapshot(db, "history", data.history));
  }
  writes.push(
    recordIngestRuns(db, [
      {
        id: crypto.randomUUID(),
        jobType: "sectors",
        sourceId: "regions-and-sectors",
        status: data.errors.length === 0 ? "ok" : data.fetchedCount > 0 ? "partial" : "error",
        fetchedCount: data.fetchedCount,
        writtenCount: data.fetchedCount,
        durationMs: Date.now() - t0,
        errorMessage: data.errors.length > 0 ? data.errors.join("; ") : undefined,
      },
    ])
  );
  await Promise.all(writes);

  const summary = { fetchedCount: data.fetchedCount, errors: data.errors };
  logJson("job.sectors.completed", summary);
  return summary;
}

async function runCleanupJob(db: D1Database): Promise<{
  deletedArticles: number;
  deletedRuns: number;
}> {
  const t0 = Date.now();
  const res = await runDailyCleanup(db);
  await recordIngestRuns(db, [
    {
      id: crypto.randomUUID(),
      jobType: "cleanup",
      sourceId: "d1-retention",
      status: "ok",
      fetchedCount: 0,
      writtenCount: res.deletedArticles + res.deletedRuns,
      durationMs: Date.now() - t0,
    },
  ]);
  logJson("job.cleanup.completed", res);
  return res;
}

export default {
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const cron = controller.cron;
    logJson("cron.triggered", { cron, scheduledTime: controller.scheduledTime });

    const work = (async () => {
      try {
        if (cron === CRON_NEWS) {
          // 休市深夜（北京时间 01:00-06:59）降频为每 30 分钟抓取新闻，其余时段每 5 分钟
          const { hour, minute } = getBeijingParts();
          if (hour >= 1 && hour < 7 && minute % 30 !== 0) {
            logJson("job.news.throttled", { hour, minute });
            return;
          }
          await runNewsJob(env.DB, minute % 30 === 0);
        } else if (cron === CRON_MARKET) {
          await runMarketJob(env.DB, false);
        } else if (cron === CRON_SECTORS) {
          await runSectorsJob(env.DB, false);
        } else if (cron === CRON_CLEANUP) {
          await runCleanupJob(env.DB);
        } else {
          // 手动测试未匹配特定表达式时，执行新闻 + 核心行情
          await runNewsJob(env.DB);
          await runMarketJob(env.DB, true);
        }
      } catch (err) {
        logJson("cron.failed", {
          cron,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    })();

    ctx.waitUntil(work);
  },

  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health" || url.pathname === "/") {
      const [counts, latestRuns] = await Promise.all([
        env.DB.batch([
          env.DB.prepare("SELECT COUNT(*) AS count FROM articles"),
          env.DB.prepare("SELECT snapshot_key, updated_at FROM market_snapshots ORDER BY snapshot_key ASC"),
        ]),
        env.DB.prepare(
          `SELECT job_type, source_id, status, fetched_count, written_count, duration_ms, error_message, started_at
           FROM ingest_runs
           ORDER BY started_at DESC
           LIMIT 12`
        ).all(),
      ]);

      return Response.json({
        ok: true,
        service: "ai-news-crawler",
        articleCount: (counts[0]?.results?.[0] as { count?: number } | undefined)?.count ?? 0,
        snapshots: counts[1]?.results ?? [],
        recentRuns: latestRuns.results ?? [],
        checkedAt: new Date().toISOString(),
      });
    }

    if (url.pathname === "/trigger" && request.method === "POST") {
      const authorized = await verifyBearerToken(request, env.CRON_SECRET);
      if (!authorized) {
        return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
      }

      const job = url.searchParams.get("job") ?? "all";
      const output: Record<string, unknown> = { ok: true, job };

      if (job === "news" || job === "all") {
        output.news = await runNewsJob(env.DB);
      }
      if (job === "market" || job === "all") {
        output.market = await runMarketJob(env.DB, true);
      }
      if (job === "sectors" || job === "all") {
        output.sectors = await runSectorsJob(env.DB, true);
      }
      if (job === "cleanup") {
        output.cleanup = await runCleanupJob(env.DB);
      }

      return Response.json(output);
    }

    return Response.json({ ok: false, error: "Not Found" }, { status: 404 });
  },
} satisfies ExportedHandler<Env>;
