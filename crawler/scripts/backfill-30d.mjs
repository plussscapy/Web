/**
 * 一次性回填脚本：抓取近 30 天真实财经新闻（含真实新闻配图）+ 全量真实行情与 1d/5d/1m/1y 走势写入 Cloudflare D1
 *
 * 用法：
 *   node crawler/scripts/backfill-30d.mjs
 */
import { encodeHistory } from "../dist/market-history.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createIngestArticle, normalizeWhitespace, stripHtml, toBeijingIso } from "../dist/rules.js";
import { editorialCandidatesSql, editorialFocusUpdates } from "../dist/editorial.js";
import { fetchAllNewsSources } from "../dist/news-sources.js";
import {
  fetchCoreMarketData,
  fetchEastmoneyDailyCandles,
  fetchSectorsAndHistory,
} from "../dist/market-sources.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "../..");
const ENV_LOCAL = path.join(PROJECT_ROOT, ".env.local");

function loadEnvLocal() {
  if (!fs.existsSync(ENV_LOCAL)) return;
  const content = fs.readFileSync(ENV_LOCAL, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvLocal();

const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
const DATABASE_ID = process.env.CLOUDFLARE_D1_DATABASE_ID?.trim();
const API_TOKEN = process.env.CLOUDFLARE_API_TOKEN?.trim();

if (!ACCOUNT_ID || !DATABASE_ID || !API_TOKEN) {
  console.error("缺少 CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_D1_DATABASE_ID / CLOUDFLARE_API_TOKEN");
  process.exit(1);
}

const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const NOW_MS = Date.now();
const THIRTY_DAYS_AGO_MS = NOW_MS - 30 * 24 * 60 * 60 * 1000;

async function d1Query(sql, params = []) {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/d1/database/${DATABASE_ID}/query`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${API_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ sql, params }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(`D1 error: ${JSON.stringify(data.errors || data)}`);
  }
  return data.result?.[0]?.results ?? [];
}

async function d1Batch(statements) {
  if (statements.length === 0) return;
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/d1/database/${DATABASE_ID}/query`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${API_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ batch: statements }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(`D1 batch error: ${JSON.stringify(data.errors || data)}`);
  }
  return data.result;
}

async function fetchJson(url, init) {
  const res = await fetch(url, {
    ...init,
    headers: {
      "User-Agent": BROWSER_UA,
      Accept: "application/json, text/plain, */*",
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return await res.json();
}

/**
 * 1. 华尔街见闻 30 天图文深度报道分页回填（每篇均带真实新闻配图）
 */
async function backfillWallstreetcn30d() {
  const channels = [
    { apiChannel: "global", defaultChannel: "美股", maxPages: 12 },
    { apiChannel: "a-stock", defaultChannel: "A股", maxPages: 6 },
    { apiChannel: "us-stock", defaultChannel: "美股", maxPages: 6 },
    { apiChannel: "hk-stock", defaultChannel: "港股", maxPages: 5 },
    { apiChannel: "macro", defaultChannel: "宏观政策", maxPages: 6 },
  ];

  const seen = new Set();
  const articles = [];

  for (const ch of channels) {
    let cursor = "";
    for (let page = 0; page < ch.maxPages; page++) {
      const url = `https://api-one-wscn.awtmt.com/apiv1/content/information-flow?channel=${ch.apiChannel}&accept=article&limit=25${
        cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""
      }`;
      let data;
      try {
        data = await fetchJson(url);
      } catch (e) {
        console.warn(`[wscn:${ch.apiChannel}] page ${page} failed:`, e.message);
        break;
      }

      const items = data.data?.items ?? [];
      if (items.length === 0) break;

      let oldestInPage = NOW_MS;
      for (const item of items) {
        const r = item.resource;
        if (!r?.id || !r.title) continue;
        const ts = (r.display_time || 0) * 1000;
        if (ts > 0 && ts < oldestInPage) oldestInPage = ts;
        if (ts < THIRTY_DAYS_AGO_MS) continue;
        if (seen.has(r.id)) continue;
        seen.add(r.id);

        const title = normalizeWhitespace(r.title);
        if (title.length < 6) continue;
        const body = stripHtml(r.content_short || title);
        const imgUrl = r.image?.uri?.startsWith("http") ? r.image.uri : undefined;

        articles.push(
          await createIngestArticle({
            sourceId: "wallstreetcn",
            sourceName: "华尔街见闻",
            sourceTier: "media",
            defaultChannel: ch.defaultChannel,
            uniqueKey: `art-${r.id}`,
            rawTitle: title,
            rawBody: body,
            sourceUrl: r.uri || `https://wallstreetcn.com/articles/${r.id}`,
            publishedAt: ts || undefined,
            filingTypeHint: "深度要闻",
            coverImageUrl: imgUrl,
          })
        );
      }

      cursor = data.data?.next_cursor || "";
      if (!cursor || oldestInPage < THIRTY_DAYS_AGO_MS) break;
    }
  }
  return articles;
}

/**
 * 2. 第一财经近 30 天财经要闻分页回填（带真实新闻配图）
 */
async function backfillYicai30d() {
  const articles = [];
  const seen = new Set();

  for (let page = 1; page <= 12; page++) {
    let items;
    try {
      items = await fetchJson(
        `https://www.yicai.com/api/ajax/getlatest?page=${page}&pagesize=30`,
        { headers: { Referer: "https://www.yicai.com/" } }
      );
    } catch (e) {
      console.warn(`[yicai] page ${page} failed:`, e.message);
      break;
    }
    if (!Array.isArray(items) || items.length === 0) break;

    let oldest = NOW_MS;
    for (const item of items) {
      const title = normalizeWhitespace(item.NewsTitle || "");
      if (!title || title.length < 8) continue;
      const pic = item.originPic || item.NewsPic;
      // 优先收录带真实配图或重要长文，避免太多 10 字极短快讯冲淡列表
      if (!pic && (!item.NewsNotes || item.NewsNotes.length < 24)) continue;

      const parsed = Date.parse(toBeijingIso(item.CreateDate));
      const ts = Number.isFinite(parsed) ? parsed : NOW_MS;
      if (ts < oldest) oldest = ts;
      if (ts < THIRTY_DAYS_AGO_MS) continue;
      if (seen.has(item.NewsID || title)) continue;
      seen.add(item.NewsID || title);

      const url = item.url?.startsWith("http")
        ? item.url
        : item.url
          ? `https://www.yicai.com${item.url.startsWith("/") ? "" : "/"}${item.url}`
          : "https://www.yicai.com";

      articles.push(
        await createIngestArticle({
          sourceId: "yicai",
          sourceName: "第一财经",
          sourceTier: "media",
          defaultChannel: item.ChannelName && /宏观|政策|经济/.test(item.ChannelName) ? "宏观政策" : "A股",
          uniqueKey: String(item.NewsID || url),
          rawTitle: title,
          rawBody: stripHtml(item.NewsNotes || title),
          sourceUrl: url,
          publishedAt: item.CreateDate,
          filingTypeHint: item.ChannelName || "财经报道",
          coverImageUrl: pic,
        })
      );
    }
    if (oldest < THIRTY_DAYS_AGO_MS) break;
  }
  return articles;
}

/**
 * 3. 巨潮资讯近 30 天 A 股法定业绩预告/定期财报/重大公告
 */
async function backfillCninfo30d() {
  const fmt = (ms) => {
    const d = new Date(ms + 8 * 3600 * 1000);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
      d.getUTCDate()
    ).padStart(2, "0")}`;
  };
  const seDate = `${fmt(THIRTY_DAYS_AGO_MS)}~${fmt(NOW_MS)}`;
  const articles = [];

  for (let page = 1; page <= 3; page++) {
    const form = new URLSearchParams({
      pageNum: String(page),
      pageSize: "20",
      column: "szse",
      tabName: "fulltext",
      plate: "",
      stock: "",
      searchkey: "",
      secid: "",
      category: "category_yjyg_szsh;category_ndbg_szsh;category_sjdbg_szsh;category_zdsx_szsh",
      trade: "",
      seDate,
      sortName: "",
      sortType: "",
      isHLtitle: "false",
    });

    try {
      const data = await fetchJson("https://www.cninfo.com.cn/new/hisAnnouncement/query", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          Origin: "https://www.cninfo.com.cn",
          Referer: "https://www.cninfo.com.cn/new/commonUrl/pageOfSearch?url=disclosure/list/search",
        },
        body: form.toString(),
      });
      for (const item of data.announcements ?? []) {
        const cleanTitle = normalizeWhitespace(item.announcementTitle || "");
        if (!cleanTitle) continue;
        const prefix = item.secName ? `${item.secName}(${item.secCode ?? ""})：` : "";
        const url = item.adjunctUrl
          ? `https://static.cninfo.com.cn/${item.adjunctUrl.replace(/^\/+/, "")}`
          : "https://www.cninfo.com.cn";
        articles.push(
          await createIngestArticle({
            sourceId: "cninfo",
            sourceName: "巨潮资讯 CNINFO",
            sourceTier: "primary",
            defaultChannel: "A股",
            uniqueKey: item.announcementId || url,
            rawTitle: `${prefix}${cleanTitle}`,
            rawBody: `证监会指定披露平台巨潮资讯（CNINFO）发布 ${item.secName ?? "上市公司"} 法定公告《${cleanTitle}》。点击下方“查看原文”可直达官方 PDF 公告文件核对明细。`,
            sourceUrl: url,
            publishedAt: item.announcementTime,
            filingTypeHint: "A股法定公告",
          })
        );
      }
    } catch (e) {
      console.warn(`[cninfo] page ${page} failed:`, e.message);
      break;
    }
  }
  return articles;
}

const WATCHLIST_EM_SECIDS = {
  "etf-159687": "0.159687",
  "etf-581000": "1.581000",
  "etf-520660": "1.520660",
  "etf-513530": "1.513530",
  "etf-512890": "1.512890",
  "etf-513100": "1.513100",
  "etf-513500": "1.513500",
  "cn-600887": "1.600887",
  "cn-600900": "1.600900",
  "cn-300750": "0.300750",
  "cn-688981": "1.688981",
  "hk-00700": "116.00700",
  "hk-09988": "116.09988",
  "us-nvda": "105.NVDA",
  "us-tsm": "106.TSM",
  "us-aapl": "105.AAPL",
  "us-msft": "105.MSFT",
  "idx-spx": "100.SPX",
  "idx-n225": "100.N225",
  "idx-ks11": "100.KS11",
};

async function main() {
  console.log("=== 1/4 抓取近 30 天真实新闻（含真实新闻配图与官方一手披露） ===");
  const [wscn30, yicai30, cninfo30, liveBatch] = await Promise.all([
    backfillWallstreetcn30d(),
    backfillYicai30d(),
    backfillCninfo30d(),
    fetchAllNewsSources(),
  ]);

  const byId = new Map();
  for (const a of [...wscn30, ...yicai30, ...cninfo30]) {
    if ((!a.publishedAt || Date.parse(a.publishedAt) >= THIRTY_DAYS_AGO_MS)) {
      byId.set(a.id, a);
    }
  }
  for (const res of liveBatch) {
    console.log(`  [live:${res.sourceId}] count=${res.articles.length} err=${res.error || "none"}`);
    for (const a of res.articles) {
      if ((!a.publishedAt || Date.parse(a.publishedAt) >= THIRTY_DAYS_AGO_MS)) {
        // 如果已有带真实图版本则保留真实图
        const existing = byId.get(a.id);
        if (!existing || (!existing.cover?.imageUrl && a.cover?.imageUrl)) {
          byId.set(a.id, a);
        }
      }
    }
  }

  const allArticles = Array.from(byId.values()).sort(
    (a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0)
  );
  const withRealPhoto = allArticles.filter((a) => a.cover?.imageUrl?.startsWith("https://")).length;
  const oldestDate = allArticles[allArticles.length - 1]?.publishedAt;
  const newestDate = allArticles[0]?.publishedAt;
  console.log(
    `共汇总近 30 天真实资讯 ${allArticles.length} 条（其中含真实新闻配图 ${withRealPhoto} 条），时间跨度：${oldestDate} ~ ${newestDate}`
  );

  // 清理早期演示占位文章（仅删静态演示 ID，不影响真实抓取的文章）
  const DEMO_IDS = [
    "a-share-growth-liquidity-2026",
    "us-tech-semiconductor-guidance",
    "a-share-ipo-ma-restructuring",
    "macro-fiscal-monetary-coordination",
    "us-fed-treasury-yield-watch",
    "hk-tech-southbound-inflow",
    "annual-earnings-preview-dividend",
    "macro-export-grid-equipment",
    "a-share-broker-margin-watch",
    "us-ai-cloud-capex-earnings",
    "hk-biotech-license-out-deal",
    "macro-bond-yield-curve-note",
    "earnings-auto-export-margin",
    "a-share-dividend-bank-report",
    "us-consumer-retail-cpi-read",
    "hk-ev-delivery-monthly-update",
  ];
  await d1Query(
    `DELETE FROM articles WHERE id IN (${DEMO_IDS.map(() => "?").join(",")})`,
    DEMO_IDS
  );
  console.log("已清理旧演示占位文章。");

  console.log("=== 2/4 批量写入近 30 天真实文章到 Cloudflare D1 ===");
  const chunkSize = 20;
  for (let i = 0; i < allArticles.length; i += chunkSize) {
    const chunk = allArticles.slice(i, i + chunkSize);
    await d1Batch(
      chunk.map((a) => ({
        sql: `INSERT INTO articles (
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
          paragraphs_json = excluded.paragraphs_json,
          cover_json = COALESCE(excluded.cover_json, articles.cover_json),
          updated_at = datetime('now')`,
        params: [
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
          0,
          a.importanceScore,
          0,
          0,
          a.excerpt,
          JSON.stringify(a.keyPoints),
          JSON.stringify(a.paragraphs),
          a.cover ? JSON.stringify(a.cover) : null,
        ],
      }))
    );
  }

  await d1Batch(editorialFocusUpdates(await d1Query(editorialCandidatesSql)));

  console.log("=== 3/4 抓取全量 16 大盘板块 + 20 自选 + 真实分时与历史 K 线 ===");
  const core = await fetchCoreMarketData(null, null);

  // 为全部 20 个自选标的补全真实近 8 日 Sparkline 走势
  await Promise.allSettled(
    Object.entries(WATCHLIST_EM_SECIDS).map(async ([itemId, secid]) => {
      const k = await fetchEastmoneyDailyCandles(secid, 8);
      if (k.length >= 4 && core.watchlist.quotes[itemId]) {
        core.watchlist.quotes[itemId].spark = k.map((p) => p.value);
      }
    })
  );

  // 抓取日韩指数/板块 + 30 个全球热门赛道实时涨跌幅
  const first = await fetchSectorsAndHistory(null, null, null, 0);
  const secData = await fetchSectorsAndHistory(first.history, first.regions, first.globalSectors, 1);

  console.log("=== 4/4 写入全量真实行情快照到 Cloudflare D1 ===");
  await d1Batch([
    {
      sql: `INSERT INTO market_snapshots (snapshot_key, payload_json, source, updated_at)
            VALUES (?, ?, 'backfill-30d', datetime('now'))
            ON CONFLICT(snapshot_key) DO UPDATE SET payload_json = excluded.payload_json, source = excluded.source, updated_at = datetime('now')`,
      params: ["boards", JSON.stringify(core.boards)],
    },
    {
      sql: `INSERT INTO market_snapshots (snapshot_key, payload_json, source, updated_at)
            VALUES (?, ?, 'backfill-30d', datetime('now'))
            ON CONFLICT(snapshot_key) DO UPDATE SET payload_json = excluded.payload_json, source = excluded.source, updated_at = datetime('now')`,
      params: ["watchlist", JSON.stringify(core.watchlist)],
    },
    {
      sql: `INSERT INTO market_snapshots (snapshot_key, payload_json, source, updated_at)
            VALUES (?, ?, 'backfill-30d', datetime('now'))
            ON CONFLICT(snapshot_key) DO UPDATE SET payload_json = excluded.payload_json, source = excluded.source, updated_at = datetime('now')`,
      params: ["history", JSON.stringify(encodeHistory(secData.history))],
    },
    {
      sql: `INSERT INTO market_snapshots (snapshot_key, payload_json, source, updated_at)
            VALUES (?, ?, 'backfill-30d', datetime('now'))
            ON CONFLICT(snapshot_key) DO UPDATE SET payload_json = excluded.payload_json, source = excluded.source, updated_at = datetime('now')`,
      params: ["regions", JSON.stringify(secData.regions)],
    },
    {
      sql: `INSERT INTO market_snapshots (snapshot_key, payload_json, source, updated_at)
            VALUES (?, ?, 'backfill-30d', datetime('now'))
            ON CONFLICT(snapshot_key) DO UPDATE SET payload_json = excluded.payload_json, source = excluded.source, updated_at = datetime('now')`,
      params: ["global_sectors", JSON.stringify(secData.globalSectors)],
    },
    {
      sql: `INSERT INTO ingest_runs (id, job_type, source_id, status, fetched_count, written_count, duration_ms, started_at)
            VALUES (?, 'news', 'backfill-30d', 'ok', ?, ?, ?, datetime('now'))`,
      params: [crypto.randomUUID(), allArticles.length, allArticles.length, Date.now() - NOW_MS],
    },
    {
      sql: `INSERT INTO ingest_runs (id, job_type, source_id, status, fetched_count, written_count, duration_ms, started_at)
            VALUES (?, 'market', 'backfill-full-series', 'ok', ?, ?, ?, datetime('now'))`,
      params: [
        crypto.randomUUID(),
        Object.keys(core.boards.quotes).length + Object.keys(core.watchlist.quotes).length,
        Object.keys(core.boards.quotes).length + Object.keys(core.watchlist.quotes).length,
        Date.now() - NOW_MS,
      ],
    },
  ]);

  const counts = await d1Query("SELECT channel, COUNT(*) as cnt FROM articles GROUP BY channel ORDER BY cnt DESC");
  console.log("=== 完成！D1 各频道真实文章分布 ===");
  console.table(counts);
  console.log(
    "大盘板块:",
    Object.keys(core.boards.quotes).length,
    "| 自选标的:",
    Object.keys(core.watchlist.quotes).length,
    "| 全球板块:",
    Object.keys(secData.globalSectors.sectors).length,
    "| 日韩指数:",
    Object.keys(secData.regions.koreaIndices).length + Object.keys(secData.regions.japanIndices).length
  );
}

main().catch((err) => {
  console.error("Backfill failed:", err);
  process.exit(1);
});
