// Run with node scripts/check-ledger.mjs from the project root.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const bundle = await build({
  stdin: {
    contents: `
    export * from "./src/lib/ledger";
    export * from "./src/lib/instruments";
    export * from "./src/lib/instrument-prices";
  `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: "node",
  write: false,
  format: "cjs",
});
const mod = { exports: {} };
new Function("module", "require", bundle.outputFiles[0].text)(mod, require);
const { isHolding, ledgerSummary, searchInstruments, instrumentPrices } = mod.exports;
const holding = { symbol: "sh510300", units: 100, cost: 3, name: "沪深300ETF" };
assert.ok(isHolding(holding));
for (const changes of [{ units: 0 }, { cost: NaN }, { symbol: "sh510300&x" }]) {
  assert.ok(!isHolding({ ...holding, ...changes }));
}
const day = "2026-12-14";
const quote = { symbol: holding.symbol, price: 4, prevClose: 3.5, updatedAt: day };
const { totals } = ledgerSummary([holding, { ...holding, symbol: "usAAPL" }], [quote], day);
assert.deepEqual(totals[0], { currency: "CNY", value: 400, profit: 100, daily: 50 });
assert.equal(totals[1].currency, "USD");
assert.equal(totals[1].value, undefined);
assert.equal(ledgerSummary([holding], [quote], "2026-12-15").totals[0].daily, undefined);
const originalFetch = globalThis.fetch;
try {
  globalThis.fetch = async () => {
    throw new Error("offline");
  };
  const fallback = await searchInstruments("NVDA");
  assert.equal(fallback.items[0].symbol, "usNVDA");
  assert.equal(fallback.unavailable.length, 2);
  globalThis.fetch = async () =>
    Response.json({
      Data: {
        FundType: "005",
        SYType: "每万份收益",
        LSJZList: [{ NAVTYPE: "1", DWJZ: "0.2013", FSRQ: day }],
      },
    });
  assert.deepEqual((await instrumentPrices(["fund000198"])).unavailable, ["fund000198"]);
} finally {
  globalThis.fetch = originalFetch;
}

const split = ledgerSummary(
  [holding, { ...holding, symbol: "fund110022" }],
  [quote, { ...quote, symbol: "fund110022", updatedAt: "2026-12-11" }],
  day,
);
assert.equal(split.totals[0].value, 800);
assert.equal(split.totals[0].daily, undefined);
assert.equal(split.rows[0].daily, 50);
assert.equal(split.rows[1].daily, undefined);

try {
  globalThis.fetch = async (url) =>
    String(url).includes("fundsuggest")
      ? Response.json({ ErrCode: 0, Datas: [{ CODE: "000001", NAME: "华夏成长混合", FundBaseInfo: {} }] })
      : Response.json({
          QuotationCodeTable: {
            Status: 0,
            Data: [
              { Code: "000001", Name: "平安银行", Classify: "AStock", MktNum: "0" },
              { Code: "000001", Name: "上证指数", Classify: "Index", QuoteID: "1.000001" },
            ],
          },
        });
  const result = await searchInstruments("000001");
  assert.deepEqual(result.items.map((item) => item.id).sort(), ["fund000001", "sse", "sz000001"]);
} finally {
  globalThis.fetch = originalFetch;
}
console.log("Ledger and instrument checks passed");
