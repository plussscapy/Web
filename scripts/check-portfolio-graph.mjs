import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { build } from "esbuild";
import { NextRequest } from "next/server.js";
import { backfill } from "./backfill-article-entities.mjs";

const db = new DatabaseSync(":memory:");
const migration = readFileSync("db/migrations/0010_portfolio_news_graph.sql", "utf8");
db.exec(readFileSync("db/schema.sql", "utf8"));
const graphObjects = () => db.prepare(`SELECT name FROM sqlite_master WHERE name IN
  ('article_entities','fund_disclosures','idx_article_entities_key','article_entities_cleanup')`).all().length;
assert.equal(graphObjects(), 4);
db.exec("DROP TRIGGER article_entities_cleanup; DROP TABLE article_entities; DROP TABLE fund_disclosures;");
db.exec(migration);
db.exec(migration);
assert.equal(graphObjects(), 4);
db.exec(`INSERT INTO sources VALUES ('test','测试','media','A股','rss','','',0,datetime('now'))`);
const queries = [];
function execute(sql, params = []) {
  assert.ok(params.length <= 80, "D1 bind budget");
  queries.push({ sql, params });
  const statement = db.prepare(sql);
  if (statement.columns().length) return { results: statement.all(...params), success: true };
  return { results: [], success: true, meta: statement.run(...params) };
}
const binding = globalThis.graphDb = {
  prepare(sql) {
    let params = [];
    return {
      bind(...values) { params = values; return this; },
      run() { return execute(sql, params); },
      all() { return this.run(); },
    };
  },
  batch(statements) {
    db.exec("BEGIN");
    try {
      const result = statements.map(statement => statement.run());
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  },
};
const { outputFiles } = await build({
  stdin: { contents: `
    export { GET, POST } from "./src/app/api/feed/portfolio/route";
    export { extractArticleEntities } from "./crawler/src/entity-extractor";
    export { upsertArticlesBatch, runDailyCleanup } from "./crawler/src/storage";
    export { loadInstrumentNews } from "./src/lib/market-related-news";
    export { loadFundDisclosuresBatch, loadFundDisclosureCached } from "./src/lib/db/fund-disclosures-store";
  `, resolveDir: process.cwd() },
  bundle: true, platform: "node", write: false, external: ["next/server"],
  plugins: [{ name: "test", setup(b) {
    b.onResolve({ filter: /^(server-only|@opennextjs\/cloudflare)$/ }, args => ({ path: args.path, namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
      contents: "export const getCloudflareContext = () => ({env:{NEWS_DB:globalThis.graphDb}});",
    }));
  }}],
});
const mod = { exports: {} };
new Function("module", "require", outputFiles[0].text)(mod, createRequire(import.meta.url));
const { GET, POST, extractArticleEntities, upsertArticlesBatch, runDailyCleanup,
  loadInstrumentNews, loadFundDisclosuresBatch, loadFundDisclosureCached } = mod.exports;

const keys = (title, channel) => extractArticleEntities({ title, channel }).map(e => e.entityKey);
for (const [title, expected] of [
  ["600519.SH 宁德时代 (512890) 159915", ["sh600519", "sz300750", "sh512890", "sz159915", "market:cn"]],
  ["腾讯 9988.HK 港股 03690", ["hk00700", "hk09988", "hk03690", "market:hk"]],
  ["NVDA 苹果公司 $TSLA NASDAQ:MSFT", ["usNVDA", "usAAPL", "usTSLA", "usMSFT", "market:us"]],
  ["基金代码 005827 fund110011 红利低波ETF", ["fund005827", "fund110011", "sh512890", "theme:dividend"]],
  ["英伟达 AI 芯片 美联储 非农", ["usNVDA", "theme:ai", "theme:semiconductor", "theme:fed", "market:macro"]],
]) {
  const actual = keys(title);
  for (const key of expected) assert.ok(actual.includes(key), title + " -> " + key);
  assert.equal(new Set(actual).size, actual.length);
}
assert.deepEqual(keys("2026-12-01 (202612) 20261201 GDP EPS CPI ETF AI CEO USD IPO Fed $API $GPU 0.600519")
  .filter(k => !k.includes(":")), []);
assert.deepEqual(keys("公司公告", "港股"), ["market:hk"]);

const ago = hours => new Date(Date.now() - hours * 3600000).toISOString();
function news(id, title, hours, overrides = {}) {
  return {
    id, title, publishedAt: ago(hours), channel: "A股", sourceId: "test", sourceName: "测试", sourceTier: "media",
    sourceUrl: "https://example.org", publishedLabel: "", readTime: "", bookmarkCount: 0, importanceScore: 0,
    excerpt: "", paragraphs: [], keyPoints: [], ...overrides,
  };
}
const count = () => db.prepare("SELECT count(*) AS n FROM article_entities").get().n;
const entities = id => db.prepare("SELECT entity_key FROM article_entities WHERE article_id=?").all(id).map(e => e.entity_key);
db.exec("PRAGMA foreign_keys = OFF");
await upsertArticlesBatch(binding, [news("del", "贵州茅台", 1, { subtitle: "腾讯" }), news("old", "苹果公司", 800)]);
await upsertArticlesBatch(binding, [news("del", "宁德时代", 2)]);
assert.ok(!entities("del").includes("sh600519") && entities("del").includes("hk00700"));
db.exec("DELETE FROM articles WHERE id = 'del'");
assert.deepEqual(entities("del"), []);
db.exec("INSERT INTO article_entities VALUES ('orphan','symbol','usAMD','rule')");
assert.equal((await runDailyCleanup(binding)).deletedArticles, 1);
assert.equal(count(), 0);
db.exec("PRAGMA foreign_keys = ON");

const stories = [
  news("direct", "贵州茅台", 42), news("high", "宁德时代", 28), news("low", "腾讯", 1),
  news("watch", "英伟达", 0.8), news("primary", "半导体产业", 0.6, { sourceTier: "primary" }),
  news("lead", "美联储", 0.4, { isLead: true }), news("focus", "消费复苏", 0.2, { isSecondaryFocus: true }),
  news("noise", "算力芯片", 0.1), news("outside", "贵州茅台", 340), news("future", "贵州茅台", -1),
];
await upsertArticlesBatch(binding, stories);
const baseline = count();
await upsertArticlesBatch(binding, stories);
assert.equal(count(), baseline);
db.exec("DELETE FROM article_entities");
const client = async payload => payload.batch
  ? binding.batch(payload.batch.map(({ sql, params }) => binding.prepare(sql).bind(...params)))
  : execute(payload.sql, payload.params).results;
assert.deepEqual(await backfill(["--dry-run", "--days=14", "--limit=3"], client),
  { dryRun: true, days: 14, articles: 3, entities: 8 });
assert.equal(count(), 0);
const first = await backfill([], client);
assert.equal(first.articles, stories.length - 1);
assert.equal(first.entities, count());
await backfill([], client);
assert.equal(first.entities, count());

const token = "1".repeat(64);
db.exec("INSERT INTO user_identities VALUES ('a_1','email','test@example.org',NULL)");
db.prepare("INSERT INTO auth_sessions VALUES (?, 'a_1', ?)").run(createHash("sha256").update(token).digest("hex"), Date.now() + 60000);
db.prepare("INSERT INTO user_profiles(user_id, market_watchlist_json) VALUES ('a_1', ?)").run(JSON.stringify(["us-nvda", "idx-spx"]));
db.prepare("INSERT INTO user_ledgers(user_id, revision, book) VALUES ('a_1',1,?)").run(JSON.stringify({
  holdings: [{ symbol: "fund005827", name: "主动基金", units: 12 }], days: {}, hidden: false,
}));
async function request(body, login = false, status = 200, search = "") {
  const method = body === undefined ? "GET" : "POST";
  const response = await (method === "GET" ? GET : POST)(new NextRequest("https://example.org/api/feed/portfolio" + search, {
    method, headers: { cookie: login ? "ai_news_session=" + token : "", "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
  assert.equal(response.status, status);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  return response.json();
}
const originalFetch = globalThis.fetch;
let active = 0, peak = 0;
const calls = [];
globalThis.fetch = async input => {
  if (new URL(input).hostname === "stockanalysis.com") {
    return new Response(`CSOP FTSE Asia Pacific Select Index ETF
      <span>Updated</span> Sep 30, 2026<table><tbody>
      <tr><td>1</td><td>HKG:700</td><td>腾讯</td><td>3.2%</td></tr>
      </tbody></table>`);
  }
  const code = new URL(input).searchParams.get("FCODE");
  calls.push(code);
  peak = Math.max(peak, ++active);
  await new Promise(resolve => setTimeout(resolve, 1));
  active--;
  if (code === "159687") return Response.json({ Success: false });
  if (code === "999999") throw new Error("test timeout");
  const stock = (GPDM, GPJC, NEWTEXCH, JZBL) => ({ GPDM, GPJC, NEWTEXCH, JZBL });
  return Response.json({ Success: true, Expansion: code === "512890" ? "2026-06-30" : "2026-09-30",
    Datas: { fundStocks: code === "512890" ? [stock("600519", "贵州茅台", "1", "5")] : [
      stock("300750", "宁德时代", "0", "9.8"), stock("00700", "腾讯", "116", "3"),
      stock("600519", "贵州茅台", "1", "7"),
    ] } });
};
try {
  const guest = await request();
  assert.deepEqual(guest.items, []);
  assert.deepEqual(guest.holdingAlerts, {});
  const logged = await request(undefined, true, 200, "?includeDiagnosis=1&limit=40");
  assert.equal(logged.meta.heldCount, 1);
  assert.equal(logged.meta.watchCount, 1);
  assert.equal(logged.meta.usedEntityIndex, true);
  assert.equal(logged.diagnosis.byCurrency[0].totalValue, 0);
  assert.equal(logged.diagnosis.byCurrency[0].valuedHoldingCount, 0);
  assert.deepEqual(logged.diagnosis.byCurrency[0].topConstituents, []);
  assert.deepEqual(logged.items[0].reasons[0], { level: "constituent", holdingName: "主动基金", holdingSymbol: "fund005827",
    constituentName: "宁德时代", constituentSymbol: "sz300750", weight: 9.8 });
  assert.equal((await request({}, true)).meta.watchCount, 1);
  assert.deepEqual(calls, ["005827"]);
  db.exec("UPDATE fund_disclosures SET updated_at = datetime('now','-8 days')");
  await loadFundDisclosureCached("005827");
  assert.deepEqual(calls, ["005827", "005827"]);
  const apac = await loadFundDisclosureCached("sz159687");
  assert.equal(apac.holdings[0].symbol, "hk00700");
  assert.deepEqual(await loadFundDisclosureCached("159687"), apac);
  const input = {
    holdings: [{ symbol: "sh600519", value: 200 }, { symbol: "fund005827", value: 500, name: "主动基金" },
      { symbol: "sh512890", value: 300 }, { symbol: "usMSFT", currency: "USD", value: 90 },
      { symbol: "hk00005", value: 120 }, { symbol: "hk01299" }],
    watchlist: [{ symbol: "usNVDA" }, { symbol: "sh600519" }], includeDiagnosis: true,
  };
  const feed = await request(input, true);
  assert.deepEqual(feed.items.map(i => [i.article.id, i.tier]), [
    ["direct", 1], ["high", 2], ["low", 2], ["watch", 3], ["focus", 4], ["lead", 4], ["primary", 4],
  ]);
  const capped = await request({ holdings: [{ symbol: "usMSFT" }], limit: 4 });
  assert.equal(capped.items.length, 1);
  assert.equal(capped.items[0].tier, 4);
  assert.equal(feed.items[1].maxWeight, 9.8);
  assert.equal(feed.meta.expandedConstituentCount, 3);
  assert.equal(feed.meta.watchCount, 1);
  assert.deepEqual(feed.holdingAlerts.fund005827.map(a => a.id), ["high", "direct"]);
  assert.deepEqual(feed.holdingAlerts.sh600519.map(a => a.id), ["direct"]);
  const [cny, usd, hkd] = feed.diagnosis.byCurrency;
  assert.deepEqual([cny.totalValue, usd.totalValue, hkd.totalValue], [1000, 90, 120]);
  assert.equal(hkd.valuedHoldingCount, 1);
  assert.deepEqual(cny.categories.map(c => c.pct), [20, 30, 50]);
  assert.deepEqual(cny.disclosureDates, ["2026-09-30", "2026-06-30"]);
  assert.equal(cny.topConstituents[0].weightPct, 25);
  assert.equal(cny.topConstituents[0].sources.length, 3);
  assert.equal(cny.overlappingCount, 1);
  assert.equal(usd.topConstituents[0].weightPct, 100);
  const unpriced = await request({ ...input, holdings: [{ symbol: "sh600519" }, { symbol: "fund005827" }] });
  assert.equal(unpriced.diagnosis.byCurrency[0].overlappingCount, 1);
  assert.deepEqual(unpriced.diagnosis.byCurrency[0].topConstituents, []);
  const small = await request({ ...input, limit: 1 });
  assert.equal(small.items.length, 1);
  assert.deepEqual(small.holdingAlerts, feed.holdingAlerts);
  await upsertArticlesBatch(binding, [
    news("fund-direct", "基金代码 005827", 47),
    news("stale", "基金代码 005827", 49),
    news("tie-a", "贵州茅台", 2, { publishedAt: stories[0].publishedAt }),
    news("tie-b", "贵州茅台", 2, { publishedAt: stories[0].publishedAt }),
  ]);
  const tied = await request(input);
  assert.deepEqual(tied.items.slice(0, 3).map(i => i.article.id), ["tie-b", "tie-a", "direct"]);
  assert.deepEqual(tied.holdingAlerts.fund005827.map(a => a.id), ["fund-direct", "high"]);
  db.exec("DELETE FROM articles WHERE id IN ('tie-a','tie-b','stale','fund-direct')");
  for (const bad of ["{", " ".repeat(65537), [], { holdings: [{ symbol: "../x" }] },
    { watchlist: Array(61).fill({ symbol: "usAAPL" }) }, { holdings: [{ symbol: "usNVDA" }],
      watchlist: Array.from({ length: 60 }, (_, i) => ({ symbol: "sh" + (600000 + i) })) }]) {
    await request(bad, false, 400);
  }

  const extra = Array.from({ length: 55 }, (_, i) => news("more-" + i, "普通新闻", 4, { publishedAt: stories[1].publishedAt }));
  await upsertArticlesBatch(binding, extra);
  db.exec("DELETE FROM article_entities");
  const empty = await request(input);
  assert.equal(empty.meta.usedEntityIndex, false);
  assert.deepEqual(empty.items.map(i => i.article.id), feed.items.map(i => i.article.id));
  assert.equal((await backfill(["--days=14"], client)).articles, 63);
  for (const item of extra.slice(0, 6)) {
    db.prepare("INSERT INTO article_entities VALUES (?,'symbol','usAAPL','rule')").run(item.id);
  }
  const instrument = { name: "苹果公司", code: "AAPL", symbol: "usAAPL" };
  queries.length = 0;
  assert.equal((await loadInstrumentNews(instrument)).length, 6);
  assert.equal(queries.length, 1);
  const plan = db.prepare("EXPLAIN QUERY PLAN " + queries[0].sql).all(...queries[0].params);
  assert.ok(plan.some(row => row.detail.includes("SEARCH e USING INDEX idx_article_entities_key")));
  db.exec("DELETE FROM article_entities WHERE article_id='more-0' AND entity_key='usAAPL'");
  await upsertArticlesBatch(binding, [news("exact", "苹果公司", 3)]);
  db.exec("DELETE FROM article_entities WHERE article_id='exact'");
  const filled = await loadInstrumentNews(instrument);
  assert.equal(filled.length, 6);
  assert.ok(filled.some(item => item.id === "exact"));
  db.exec("DELETE FROM articles WHERE id='exact'");
  db.exec("DROP TABLE article_entities");
  await upsertArticlesBatch(binding, [news("fallback", "苹果公司", 3)]);
  assert.deepEqual((await loadInstrumentNews(instrument)).map(n => n.id), ["fallback"]);
  assert.equal((await request(input)).meta.usedEntityIndex, false);
  db.exec("DROP TABLE fund_disclosures");
  const many = await loadFundDisclosuresBatch(["fund999999", "sz159915", "fund110011", "fund110012", "fund110013", "fund110014", "sh600519"]);
  assert.equal(peak, 4);
  assert.equal(many.size, 5);
  const before = calls.length;
  await loadFundDisclosureCached("fund110011");
  assert.equal(calls.length, before);
  globalThis.graphDb = undefined;
  for (const key of ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_D1_DATABASE_ID", "CLOUDFLARE_API_TOKEN"]) delete process.env[key];
  const demo = await request(input);
  assert.equal(demo.meta.sourceMode, "demo-fallback");
  assert.equal(demo.meta.usedEntityIndex, false);
} finally {
  globalThis.fetch = originalFetch;
  db.close();
}
console.log("Portfolio graph checks passed (migration, ingestion, backfill, cache, feed, diagnosis, index and fallback).");
