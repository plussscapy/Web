import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createRequire } from "node:module";
import { build } from "esbuild";
import { NextRequest } from "next/server.js";

const db = new DatabaseSync(":memory:");
db.exec(readFileSync("db/schema.sql", "utf8"));
db.exec(readFileSync("db/migrations/0008_user_ledgers.sql", "utf8"));
for (const token of ["1", "2"]) {
  db.prepare("INSERT INTO user_identities VALUES (?, 'email', ?, NULL)").run("a_" + token, token);
  db.prepare("INSERT INTO auth_sessions VALUES (?, ?, ?)").run(
    createHash("sha256").update(token.repeat(64)).digest("hex"), "a_" + token, Date.now() + 60000);
}
globalThis.ledgerDb = {
  prepare: sql => ({ bind: (...args) => () => ({ results: db.prepare(sql).all(...args), success: true }) }),
  batch: queries => queries.map(run => run()),
};
const { outputFiles } = await build({
  stdin: {
    contents: `
      export { GET, PUT } from "./src/app/api/user/ledger/route";
      export { GET as readProfile, PATCH as patchProfile } from "./src/app/api/user/state/route";
      export { GET as readInstrument } from "./src/app/api/market/instrument-detail/route";
    `,
    resolveDir: process.cwd(),
  },
  bundle: true, platform: "node", write: false,
  external: ["next/server"],
  plugins: [{ name: "test", setup(b) {
    b.onResolve({ filter: /^(server-only|@opennextjs\/cloudflare)$/ }, args => ({path:args.path, namespace:"stub"}));
    b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
      contents: "export const getCloudflareContext = () => ({env:{NEWS_DB:globalThis.ledgerDb}});"
    }));
  }}],
});
const mod = { exports: {} };
new Function("module", "require", outputFiles[0].text)(mod, createRequire(import.meta.url));
const book = { holdings: [{symbol:"fund000043", name:"测试", units:10000}], hidden:false, days:{} };
async function request(token, revision, owner = token, site = "same-origin", value = book) {
  const method = revision === undefined ? "GET" : "PUT";
  return mod.exports[method](new NextRequest("https://example.org/api/user/ledger", {
    method, headers: { cookie: "ai_news_session=" + token.repeat(64), "content-type":"application/json",
      "x-expected-user-id":"a_" + owner, "sec-fetch-site":site },
    body: method === "PUT" ? JSON.stringify({ revision, book:value }) : undefined,
  }));
}
assert.equal((await request("0")).status, 401);
assert.equal((await request("1",0,"1","cross-site")).status, 403);
assert.equal((await request("1",0,"2")).status, 409);
assert.equal((await request("1",0,"1","same-origin",{})).status, 400);
assert.equal((await request("1",0)).status, 200);
assert.deepEqual((await (await request("1")).json()).book, book);
assert.equal((await (await request("2")).json()).book, null);
assert.equal((await request("1",0)).status, 409);
const withCost = { ...book, holdings: [{ ...book.holdings[0], costPrice: 0.7245 }] };
assert.equal((await request("1",1,"1","same-origin",withCost)).status, 200);
assert.deepEqual((await (await request("1")).json()).book, withCost);
assert.equal((await request("1",2,"1","same-origin",{ ...book, holdings: [{ ...book.holdings[0], costPrice: -1 }] })).status, 400);
assert.equal((await request("1",1)).status, 409);

db.prepare("INSERT INTO user_profiles (user_id, market_watchlist_json) VALUES (?, ?)")
  .run("a_1", JSON.stringify(["us-nvda", "idx-spx"]));
async function watchlistRequest(token, operation, owner = token) {
  return mod.exports[operation ? "patchProfile" : "readProfile"](new NextRequest("https://example.org/api/user/state", {
    method: operation ? "PATCH" : "GET",
    headers: { cookie: "ai_news_session=" + token.repeat(64), "content-type": "application/json",
      "x-expected-user-id": "a_" + owner, "sec-fetch-site": "same-origin" },
    body: operation ? JSON.stringify({ watchlistOperation: operation }) : undefined,
  }));
}
const watchlistItems = async token => (await (await watchlistRequest(token)).json()).state.marketWatchlist?.entries;
assert.deepEqual((await watchlistItems("1")).map(entry => entry.symbol ?? entry.boardId), ["usNVDA", "spx"]);
assert.equal(await watchlistItems("2"), undefined);
const extra = { symbol: "fund110011", name: "示例基金", kind: "基金", addedAt: "2026-12-15T00:00:00Z" };
const other = { symbol: "bj920001", name: "示例北交所股票", kind: "股票", addedAt: "2026-12-15T00:00:00Z" };
assert.equal((await watchlistRequest("1", { action: "add", entry: extra }, "2")).status, 409);
assert.equal((await watchlistRequest("1", { action: "add", entry: { ...extra, symbol: "../x" } })).status, 400);
const edits = await Promise.all([extra, other].map(entry => watchlistRequest("1", { action: "add", entry })));
assert.deepEqual(edits.map(response => response.status), [200, 200]);
assert.deepEqual(new Set((await watchlistItems("1")).map(entry => entry.symbol ?? entry.boardId)),
  new Set(["usNVDA", "spx", extra.symbol, other.symbol]));
const legacyEdit = await mod.exports.patchProfile(new NextRequest("https://example.org/api/user/state", {
  method: "PATCH",
  headers: { cookie: "ai_news_session=" + "1".repeat(64), "content-type": "application/json",
    "x-expected-user-id": "a_1", "sec-fetch-site": "same-origin" },
  body: JSON.stringify({ marketWatchlistIds: ["us-aapl"] }),
}));
assert.equal(legacyEdit.status, 200);
assert.deepEqual(new Set((await watchlistItems("1")).map(entry => entry.symbol ?? entry.boardId)),
  new Set(["usAAPL", extra.symbol, other.symbol]));
assert.equal((await watchlistRequest("2", { action: "merge", watchlist: { version: 1, entries: [] } })).status, 200);
assert.deepEqual(await watchlistItems("2"), []);

const fetchOriginal = globalThis.fetch;
try {
  globalThis.fetch = async url => {
    const requestUrl = new URL(url);
    if (requestUrl.hostname === "searchapi.eastmoney.com") {
      return Response.json({ QuotationCodeTable: { Status: 0, Data: [
        { Code: "600519", Name: "贵州茅台", Classify: "AStock", MktNum: "1", QuoteID: "1.600519" },
      ] } });
    }
    if (requestUrl.hostname === "qt.gtimg.cn") throw new Error("Quote temporarily unavailable");
    if (requestUrl.pathname.includes("fqkline")) {
      return Response.json({ data: { sh600519: { qfqday: [
        ["2026-12-07", "100", "105", "106", "90", "30"],
        ["2026-12-08", "105", "110", "114", "104", "40"],
        ["2026-12-14", "110", "113", "116", "108", "50"],
      ] } } });
    }
    throw new Error("Unexpected test request");
  };
  const invalidRange = await mod.exports.readInstrument(new Request("https://example.org/api/market/instrument-detail?symbol=sh600519&range=3m"));
  assert.equal(invalidRange.status, 400);
  const detail = await mod.exports.readInstrument(new Request("https://example.org/api/market/instrument-detail?symbol=sh600519&range=week"));
  assert.equal(detail.status, 200);
  const body = await detail.json();
  assert.equal(body.instrument.symbol, "sh600519");
  assert.equal(body.price.status, "unavailable");
  assert.equal(body.series.data.adjustment, "前复权");
  assert.deepEqual(body.series.data.points.map(({ time, open, value, high, low, volume }) => [time, open, value, high, low, volume]),
    [["2026-12-08", 100, 110, 114, 90, 70], ["2026-12-14", 110, 113, 116, 108, 50]]);
} finally {
  globalThis.fetch = fetchOriginal;
}
db.exec("DELETE FROM user_identities WHERE user_id='a_1'");
assert.equal(db.prepare("SELECT COUNT(*) n FROM user_ledgers").get().n, 0);
db.close();
console.log("Ledger, watchlist synchronization and instrument detail checks passed");
