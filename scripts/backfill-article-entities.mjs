// node scripts/backfill-article-entities.mjs [--dry-run] [--days=30] [--limit=100]
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { build } from "esbuild";

const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL("../crawler/src/entity-extractor.ts", import.meta.url))],
  bundle: true, platform: "node", format: "esm", write: false,
});
const { extractArticleEntities } = await import("data:text/javascript;base64," +
  Buffer.from(outputFiles[0].contents).toString("base64"));

function positive(raw) {
  const n = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(n) || n <= 0) throw new Error("--days 和 --limit 需为正整数");
  return n;
}

function restClient() {
  const envFile = fileURLToPath(new URL("../.env.local", import.meta.url));
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const account = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const database = process.env.CLOUDFLARE_D1_DATABASE_ID?.trim();
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!account || !database || !token) throw new Error("请在环境变量或 .env.local 设置 CLOUDFLARE_ACCOUNT_ID、CLOUDFLARE_D1_DATABASE_ID、CLOUDFLARE_API_TOKEN");
  return async payload => {
    const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${database}/query`, {
      method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify(payload), signal: AbortSignal.timeout(30000),
    });
    const data = await response.json();
    if (!response.ok || !data.success || !Array.isArray(data.result) ||
        data.result.length !== (payload.batch?.length ?? 1) || data.result.some(row => !row.success)) {
      throw new Error(`D1 HTTP ${response.status} ${data.errors?.map(e => e.message).join(", ") ?? "请求失败"}`);
    }
    return data.result[0].results;
  };
}

export async function backfill(args, client) {
  const { values } = parseArgs({ args, options: {
    days: { type: "string", default: "30" }, limit: { type: "string" }, "dry-run": { type: "boolean" },
  } });
  const days = positive(values.days);
  const limit = values.limit === undefined ? Infinity : positive(values.limit);
  const query = client ?? restClient();
  const end = new Date().toISOString();
  const start = new Date(Date.parse(end) - days * 86400000).toISOString();
  let cursor;
  let articles = 0, entities = 0;
  while (articles < limit) {
    const size = Math.min(50, limit - articles);
    const page = await query({
      sql: `SELECT id, title, subtitle, excerpt, channel, source_id AS sourceId, filing_type AS filingType,
                   published_at AS publishedAt, updated_at AS updatedAt
            FROM articles WHERE julianday(published_at) BETWEEN julianday(?) AND julianday(?)
            ${cursor ? "AND (julianday(published_at), id) < (julianday(?), ?)" : ""}
            ORDER BY julianday(published_at) DESC, id DESC LIMIT ?`,
      params: [start, end, ...(cursor ? [cursor.publishedAt, cursor.id] : []), size],
    });
    if (!page.length) break;
    const rows = page.flatMap(article => extractArticleEntities(article).map(entity =>
      [article.id, entity.entityType, entity.entityKey, article.updatedAt]));
    if (!values["dry-run"]) {
      // Replace only rules for articles unchanged since the read. Each page is one transaction.
      const batch = [{
        sql: `DELETE FROM article_entities WHERE match_source = 'rule' AND article_id IN (
                SELECT a.id FROM json_each(?) AS page JOIN articles a
                ON a.id = page.key AND a.updated_at = page.value)`,
        params: [JSON.stringify(Object.fromEntries(page.map(a => [a.id, a.updatedAt])))],
      }];
      for (let i = 0; i < rows.length; i += 20) {
        const chunk = rows.slice(i, i + 20);
        batch.push({
          sql: `WITH incoming(id, type, key, stamp) AS (VALUES ${chunk.map(() => "(?,?,?,?)").join(",")})
                INSERT OR IGNORE INTO article_entities (article_id, entity_type, entity_key, match_source)
                SELECT a.id, i.type, i.key, 'rule' FROM incoming i JOIN articles a
                ON a.id = i.id AND a.updated_at = i.stamp`,
          params: chunk.flat(),
        });
      }
      await query({ batch });
    }
    articles += page.length;
    entities += rows.length;
    cursor = page.at(-1);
    if (page.length < size) break;
  }
  return { dryRun: Boolean(values["dry-run"]), days, articles, entities };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(await backfill(process.argv.slice(2)));
}
