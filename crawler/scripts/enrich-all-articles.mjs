/**
 * 批量补全脚本：
 * 1. 为 D1 中所有华尔街见闻 & 第一财经文章拉取完整来源网站原文（全部自然段，不截断）
 * 2. 按策略 A 升级版多空规则全量重算全部 640+ 篇文章的利好/利空标签、阅读时长与核心要点
 *
 * 用法：
 *   node crawler/scripts/enrich-all-articles.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildExcerpt,
  buildKeyPoints,
  detectSentiment,
  estimateReadTime,
} from "../dist/rules.js";
import {
  fetchWallstreetcnFullParagraphs,
  fetchYicaiFullParagraphs,
} from "../dist/news-sources.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "../..");
const ENV_LOCAL = path.join(PROJECT_ROOT, ".env.local");

function loadEnvLocal() {
  if (!fs.existsSync(ENV_LOCAL)) return;
  for (const line of fs.readFileSync(ENV_LOCAL, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[k]) process.env[k] = v;
  }
}

loadEnvLocal();

const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
const DATABASE_ID = process.env.CLOUDFLARE_D1_DATABASE_ID?.trim();
const API_TOKEN = process.env.CLOUDFLARE_API_TOKEN?.trim();

if (!ACCOUNT_ID || !DATABASE_ID || !API_TOKEN) {
  console.error("缺少 Cloudflare D1 环境变量");
  process.exit(1);
}

async function d1Query(sql, params = []) {
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/d1/database/${DATABASE_ID}/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${API_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ sql, params }),
    }
  );
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(`D1 error: ${JSON.stringify(data.errors || data)}`);
  }
  return data.result?.[0]?.results ?? [];
}

async function d1Batch(statements) {
  if (statements.length === 0) return;
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/d1/database/${DATABASE_ID}/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${API_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ batch: statements }),
    }
  );
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(`D1 batch error: ${JSON.stringify(data.errors || data)}`);
  }
}

async function mapConcurrent(items, concurrency, worker) {
  const results = new Array(items.length);
  let nextIdx = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const idx = nextIdx++;
      if (idx >= items.length) break;
      results[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
  return results;
}

async function main() {
  const rows = await d1Query(
    `SELECT id, title, source_id, source_name, filing_type, source_url, excerpt, paragraphs_json
     FROM articles
     ORDER BY published_at DESC`
  );
  console.log(`读取 D1 全量文章共 ${rows.length} 条，开始拉取完整原文并按策略 A 重算多空标签...`);

  let fullTextUpdated = 0;
  let wscnHits = 0;
  let yicaiHits = 0;

  const updates = await mapConcurrent(rows, 10, async (row) => {
    let existingParagraphs = [];
    try {
      existingParagraphs = JSON.parse(row.paragraphs_json || "[]");
    } catch {
      existingParagraphs = [];
    }

    let fullParagraphs = [];

    // 1. 华尔街见闻深度文章完整原文
    const wscnMatch = row.source_url?.match(/wallstreetcn\.com\/articles\/(\d+)/);
    if (wscnMatch) {
      fullParagraphs = await fetchWallstreetcnFullParagraphs(wscnMatch[1]);
      if (fullParagraphs.length > 0) wscnHits += 1;
    }

    // 2. 第一财经文章页完整原文
    if (fullParagraphs.length === 0 && row.source_url?.includes("yicai.com/news/")) {
      fullParagraphs = await fetchYicaiFullParagraphs(row.source_url);
      if (fullParagraphs.length > 0) yicaiHits += 1;
    }

    const finalParagraphs =
      fullParagraphs.length > 0 && fullParagraphs.join("").length >= existingParagraphs.join("").length
        ? fullParagraphs
        : existingParagraphs;

    if (fullParagraphs.length > 0 && finalParagraphs === fullParagraphs) {
      fullTextUpdated += 1;
    }

    const fullText = finalParagraphs.join("\n");
    const sentiment = detectSentiment(row.title, fullText || row.excerpt || "");
    const excerpt = buildExcerpt(row.title, fullText || row.excerpt || row.title);
    const keyPoints = buildKeyPoints(
      row.title,
      fullText || row.excerpt || row.title,
      row.source_name,
      row.filing_type || undefined
    );
    const readTime = estimateReadTime(`${row.title} ${fullText}`);

    return {
      id: row.id,
      sentiment: sentiment ?? null,
      excerpt,
      keyPointsJson: JSON.stringify(keyPoints),
      paragraphsJson: JSON.stringify(finalParagraphs),
      readTime,
    };
  });

  console.log(
    `原文移植完成：成功补全完整正文 ${fullTextUpdated} 篇（华尔街见闻 ${wscnHits} 篇 + 第一财经 ${yicaiHits} 篇），开始批量写回 D1...`
  );

  // 分批写回 D1（每批 15 条，防止大正文超单次 payload 限制）
  const chunkSize = 15;
  for (let i = 0; i < updates.length; i += chunkSize) {
    const chunk = updates.slice(i, i + chunkSize);
    await d1Batch(
      chunk.map((u) => ({
        sql: `UPDATE articles
              SET sentiment = ?,
                  excerpt = ?,
                  key_points_json = ?,
                  paragraphs_json = ?,
                  read_time = ?,
                  updated_at = datetime('now')
              WHERE id = ?`,
        params: [u.sentiment, u.excerpt, u.keyPointsJson, u.paragraphsJson, u.readTime, u.id],
      }))
    );
  }

  const dist = await d1Query(
    "SELECT COALESCE(sentiment, 'neutral/none') as sentiment, COUNT(*) as cnt FROM articles GROUP BY sentiment ORDER BY cnt DESC"
  );
  const lengthStats = await d1Query(
    `SELECT
       COUNT(*) as total,
       SUM(CASE WHEN length(paragraphs_json) >= 600 THEN 1 ELSE 0 END) as rich_full_articles,
       ROUND(AVG(length(paragraphs_json))) as avg_bytes
     FROM articles`
  );

  console.log("=== 策略 A 标签新分布 ===");
  console.table(dist);
  console.log("=== 正文完整度统计 ===");
  console.table(lengthStats);
}

main().catch((err) => {
  console.error("Enrich failed:", err);
  process.exit(1);
});
