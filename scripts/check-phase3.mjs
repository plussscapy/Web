import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { build } from "esbuild";

const raw = JSON.parse(readFileSync("src/lib/index-valuations.json", "utf8"));
const db = new DatabaseSync(":memory:");
db.exec(readFileSync("db/schema.sql", "utf8"));
const binding = {
  prepare(sql) {
    return { bind(...params) {
      const stmt = db.prepare(sql);
      return () => stmt.columns().length ? { results: stmt.all(...params) } : { meta: stmt.run(...params) };
    }};
  },
  batch(statements) { return statements.map(run => run()); },
};

// Hold back the last real chart observation from one index for the incremental replay.
const replay = structuredClone(raw);
const sample = replay.find(item => item.code === "000300");
const latest = sample.history.pop();
const prior = sample.history.at(-1);
sample.end = prior.date;
sample.samples = sample.peSamples.lastIndexOf(prior.pe, -2) + 1;
sample.peSamples.length = sample.samples;
assert(sample.samples > 1000);

const { outputFiles } = await build({
  stdin: { contents: `
    export { GET } from "./src/app/api/market/valuations/route";
    export { POST } from "./src/app/api/ledger/calendar-backfill/route";
    export { validSymbol } from "./src/lib/instruments";
    export * from "./src/lib/index-valuations";
  `, resolveDir: process.cwd() },
  bundle: true, platform: "node", write: false,
  plugins: [{ name: "offline", setup(b) {
    b.onResolve({ filter: /^@opennextjs\/cloudflare$/ }, args => ({ path: args.path, namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
      contents: "export const getCloudflareContext = () => ({env:{NEWS_DB:binding}})",
    }));
    b.onLoad({ filter: /index-valuations\.json$/ }, () => ({ contents: JSON.stringify(replay), loader: "json" }));
  }}],
});
function load() {
  const mod = { exports: {} };
  new Function("module", "require", "binding", outputFiles[0].text)(mod, createRequire(import.meta.url), binding);
  return mod.exports;
}
const { GET, POST, validSymbol, computeValuationTemperature, mergeValuationSnapshots, fetchCsiSeries } = load();
const rank = (values, v) => Math.round(1000 * values.filter(n => n <= v).length / values.length) / 10;
assert(new Set(raw.map(i => i.code)).size >= 8);
for (const i of raw) {
  const span = (Date.parse(i.end) - Date.parse(i.start)) / 86400000 / 365.2425;
  assert(span >= 5 && span <= 10.01 && i.samples >= span * 220, i.code);
  assert.equal(i.yearsSpan, Math.round(span * 10) / 10);
  assert.equal(i.samples, i.peSamples.length);
  assert(i.peSamples.every(pe => Number.isFinite(pe) && pe > 0));
  assert.equal(i.peSamples.at(-1), i.pe.value);
  assert.equal(i.pe.percentile, rank(i.peSamples, i.pe.value));
  assert.equal(i.basis, "pe_only");
  assert.equal(new URL(i.source).searchParams.get("indexCode"), i.code);
  assert.equal(i.temperature, computeValuationTemperature(i));
  assert.equal(i.temperature, i.history.at(-1).temperature);
  assert.equal(i.history[0].date, i.start);
  assert.equal(i.history.at(-1).date, i.end);
  assert(i.history.length > 100 && i.history.length <= 520);
  for (const [n, p] of i.history.entries()) {
    assert(!n || p.date > i.history[n - 1].date);
    assert(p.close > 0 && i.peSamples.includes(p.pe));
    assert.equal(p.temperature, Math.round(rank(i.peSamples, p.pe)));
  }
  assert(i.representatives.length && i.representatives.every(r => validSymbol.test(r.symbol)));
}
const delta = { code: sample.code, additions: [prior, latest, latest] };
const merged = mergeValuationSnapshots([delta]);
const updated = merged.find(item => item.code === sample.code);
assert.equal(updated.samples, sample.samples + 1);
const values = [...sample.peSamples, latest.pe];
assert.equal(updated.pe.percentile, rank(values, latest.pe));
for (const p of updated.history) assert.equal(p.temperature, Math.round(rank(values, p.pe)));
assert.deepEqual(mergeValuationSnapshots([delta], merged), merged);
assert.deepEqual(mergeValuationSnapshots([{ ...sample, samples: 20 }], merged), merged);
assert.deepEqual(mergeValuationSnapshots([raw.find(i => i.code === sample.code)]), merged);

// CSI returns a close and P/E despite no trading on Dragon Boat Festival.
globalThis.fetch = async () => Response.json({ code: "200", data: [
  { indexCode: "000905", tradeDate: "20180618", peg: 21.89, close: 5483.95, tradingVol: 0 },
  { indexCode: "000905", tradeDate: "20180619", peg: 20.53, close: 5141.71, tradingVol: 8298635300 },
] });
assert.deepEqual(await fetchCsiSeries("000905", "2018-06-18", "2018-06-19"),
  [{ date: "2018-06-19", pe: 20.53, close: 5141.71 }]);

const NativeDate = Date;
let clock = Date.parse(latest.date + "T10:00:00Z");
globalThis.Date = class extends NativeDate {
  constructor(...args) { super(...(args.length ? args : [clock])); }
  static now() { return clock; }
};
const get = (handler, query = "", headers) => handler(new Request("https://test.local/api/market/valuations" + query, { headers }));
let online = false;
globalThis.fetch = async url => {
  const code = new URL(url).searchParams.get("indexCode");
  if (!online || code !== sample.code) throw new Error("offline");
  return Response.json({ code: "200", data: [prior, latest].map(p => ({
    indexCode: code, tradeDate: p.date.replaceAll("-", ""), peg: p.pe, close: p.close,
  })) });
};
db.exec("ALTER TABLE market_snapshots RENAME TO unavailable");
assert.equal((await (await get(GET)).json()).mode, "static");
db.exec("ALTER TABLE unavailable RENAME TO market_snapshots");
online = true;
const live = await (await get(GET, "?refresh=1&code=000300")).json();
assert.equal(live.mode, "live");
assert.equal(live.items.length, 1);
assert.deepEqual(live.items[0].pe, updated.pe);
assert.equal(live.items[0].samples, updated.samples);
assert(!("peSamples" in live.items[0]) && !("additions" in live.items[0]));
clock += 125000;
assert.equal((await (await get(load().GET, "?refresh=1")).json()).items.length, raw.length);
online = false;
const restarted = load().GET;
const response = await get(restarted, "?code=000300");
const persisted = await response.json();
assert.equal(persisted.mode, "snapshot");
assert.deepEqual(persisted.items, live.items);
assert.equal((await get(restarted, "?code=000300", { "If-None-Match": response.headers.get("ETag") })).status, 304);

// Public unadjusted OHLC rows (Tencent day) and disclosed Eastmoney NAVs, 2026-12-10 to 15.
// Remove one NAV to exercise partial currency coverage. No live network required.
clock = Date.parse("2026-12-16T03:00:00Z");
const dates = ["2026-12-10", "2026-12-11", "2026-12-14", "2026-12-15"];
const quotes = {
  sh510300: [[4.076,4.093,4.135,4.069],[4.060,4.067,4.075,4.025],[4.070,4.070,4.100,4.057],[4.050,4.065,4.080,4.048]],
  sh600519: [[1520,1525.52,1533,1510.8],[1538.68,1542,1550,1510.6],[1535,1539.8,1549.89,1533.01],[1535.8,1525,1558.73,1520.9]],
  hk00700: [[346,349.4,354,344.4],[345.8,347.2,347.6,339.2],[354,351.2,356.6,349.6],[345,345.4,347.8,343.4]],
};
let requests = 0;
globalThis.fetch = async url => {
  requests++;
  const query = new URL(url).searchParams;
  if (query.has("fundCode")) {
    const nav = ["1.6672", "1.6556", "1.6590"];
    return Response.json({ Data: { LSJZList: nav.map((DWJZ, i) => ({ DWJZ, FSRQ: dates[i], NAVTYPE: "1" })).reverse() } });
  }
  const symbol = query.get("param")?.split(",")[0];
  if (!quotes[symbol]) throw new Error("provider unavailable");
  const day = quotes[symbol].map((row, i) => [dates[i], ...row]);
  return Response.json({ data: { [symbol]: { day } } });
};
const post = async body => {
  const res = await POST(new Request("https://test.local/api/ledger/calendar-backfill", {
    method: "POST", body: typeof body === "string" ? body : JSON.stringify(body),
  }));
  assert.equal(res.headers.get("Cache-Control"), "private, no-store");
  return res;
};
const holdings = Object.keys(quotes).map(symbol => ({ symbol, units: 10 })).concat({ symbol: "fund110020", units: 1000 });
for (const invalid of [
  "{", "null", " ".repeat(100000) + JSON.stringify({ holdings }), {}, { holdings: [] },
  { holdings: Array.from({ length: 61 }, (_, i) => ({ symbol: "sh" + (600000 + i), units: 1 })) },
  { holdings: [{ symbol: "BAD", units: 1 }] }, { holdings: [{ symbol: "sh510300", units: 0 }] },
  ...[null, -1, 36, 1.5, "30"].map(days => ({ holdings, days })),
  ...[{}, ["USD2026-02-30"], ["EUR2026-12-11"]].map(existingDays => ({ holdings, existingDays })),
]) assert.equal((await post(invalid)).status, 400);
assert.equal(requests, 0);
const data = await (await post({ holdings, existingDays: ["CNY2026-12-11"] })).json();
assert.deepEqual(data.range, { start: "2026-11-16", end: "2026-12-15" });
assert.deepEqual(Object.keys(data.days).sort(), ["CNY2026-12-14", "HKD2026-12-11", "HKD2026-12-14", "HKD2026-12-15"]);
assert.equal(data.days["CNY2026-12-14"].basis, "mixed");
assert(Math.abs(data.days["CNY2026-12-14"].value - (0.03 - 22 + 3.4)) < 1e-8);
assert.equal(data.days["HKD2026-12-15"].basis, "close");
assert(Math.abs(data.days["HKD2026-12-15"].value + 58) < 1e-8);
assert.deepEqual(data.coverage, [
  { currency: "CNY", totalHoldings: 3, coveredHoldings: 3, missingSymbols: [], backfilledDays: 1 },
  { currency: "HKD", totalHoldings: 1, coveredHoldings: 1, missingSymbols: [], backfilledDays: 3 },
]);
const missing = await (await post({ holdings: [holdings.at(-1), { symbol: "usAAPL", units: 1 }], days: 35 })).json();
assert.equal(missing.days["CNY2026-12-14"].basis, "nav");
assert.deepEqual(missing.coverage[1], { currency: "USD", totalHoldings: 1, coveredHoldings: 0, missingSymbols: ["usAAPL"], backfilledDays: 0 });
let active = 0, peak = 0;
globalThis.fetch = async () => {
  peak = Math.max(peak, ++active);
  await new Promise(resolve => setImmediate(resolve));
  active--;
  return Response.json({ Data: { LSJZList: [] } });
};
const maximum = await post({ holdings: Array.from({ length: 60 }, (_, i) => ({ symbol: "fund" + (110000 + i), units: 1 })) });
assert.equal(maximum.status, 200);
assert(peak > 1 && peak <= 5);
assert.equal((await maximum.json()).coverage[0].missingSymbols.length, 60);
db.close();
console.log("Phase 3 passed:", raw.length, "long-term PE series, incremental D1 replay, API validation and currency coverage");
