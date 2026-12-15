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
    export * from "./src/lib/watchlist";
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
const { cleanBook, mergeBooks, holdingCandidates, resolveHolding, isHolding, ledgerSummary, searchInstruments,
  instrumentPrices, holdingFromAmount, fundNavHistory, readWatchlist, updateWatchlist, watchlistKey } = mod.exports;
const holding = { symbol: "sh510300", units: 100, name: "沪深300ETF" };
assert.ok(isHolding(holding));
for (const changes of [{ units: 0 }, { units: NaN }, { symbol: "sh510300&x" }]) {
  assert.ok(!isHolding({ ...holding, ...changes }));
}
const day = "2026-12-14";
const quote = { symbol: holding.symbol, price: 4, prevClose: 3.5, updatedAt: day };
const { totals } = ledgerSummary([holding, { ...holding, symbol: "usAAPL" }], [quote], day);
assert.deepEqual(totals[0], {
  currency: "CNY", value: 400, date: day, latest: 50, percent: 50 / 350 * 100, daily: 50,
  cost: undefined, profit: undefined, returnPct: undefined,
});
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

const priced = { ...holding, costPrice: 2 };
const second = { ...holding, symbol: "sz159919", units: 50, costPrice: 3 };
const secondQuote = { ...quote, symbol: second.symbol };
const costing = ledgerSummary([priced, second], [quote, secondQuote], day);
assert.equal(costing.rows[0].profit, 200);
assert.equal(costing.rows[0].returnPct, 100);
assert.equal(costing.rows[0].weightPct, 400 / 600 * 100);
assert.equal(costing.totals[0].cost, 350);
assert.equal(costing.totals[0].profit, 250);
assert.equal(costing.totals[0].returnPct, 250 / 350 * 100);
assert.equal(ledgerSummary([holding, second], [quote, secondQuote], day).totals[0].profit, undefined);
assert.equal(ledgerSummary([priced, second], [quote], day).rows[0].weightPct, undefined);

const input = { symbol: holding.symbol, name: holding.name };
assert.deepEqual(holdingFromAmount(input, 400, 4, 200), priced);
assert.deepEqual(holdingFromAmount(input, 400, 4, 0), { ...holding, costPrice: 4 });
assert.deepEqual(holdingFromAmount(input, 400, 4, -100), { ...holding, costPrice: 5 });
assert.deepEqual(holdingFromAmount(input, 400, 4), holding);
for (const [amount, price, profit] of [[400, 4, 400], [400, 0, 0], [0, 4, 0], [400, 4, Infinity]]) {
  assert.equal(holdingFromAmount(input, amount, price, profit), undefined);
}

const legacyWatchlist = readWatchlist(["etf-512890", "us-nvda", "sh512890", "idx-spx", "hk-00700"]);
assert.deepEqual(legacyWatchlist.entries.map(watchlistKey), ["sh512890", "usNVDA", "spx", "hk00700"]);
assert.equal(readWatchlist([]), null);
assert.deepEqual(readWatchlist({ version: 1, entries: [] }), { version: 1, entries: [] });
const mergedWatchlist = updateWatchlist(legacyWatchlist, { action: "merge", watchlist: readWatchlist(["hk-00700", "fund110011"]) });
assert.deepEqual(mergedWatchlist.entries.map(watchlistKey), ["sh512890", "usNVDA", "spx", "hk00700", "fund110011"]);
assert.equal(updateWatchlist(readWatchlist(["us-nvda"]), { action: "remove", key: "usNVDA" }).entries.length, 0);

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
  assert.equal(resolveHolding("000001", holdingCandidates("000001", result.items)), undefined);
  assert.deepEqual(result.items.map((item) => item.id).sort(), ["fund000001", "sse", "sz000001"]);
} finally {
  globalThis.fetch = originalFetch;
}

const target = { symbol: "fund000043", name: "嘉实美国成长股票人民币" };
const fund = { ...target, code: "000043" };
assert.deepEqual(resolveHolding("000043", holdingCandidates("000043", [fund, { code: "000043" }])), target);
assert.deepEqual(resolveHolding("ＦＵＮＤ００００４３", holdingCandidates("ＦＵＮＤ００００４３", [fund])), target);
assert.equal(resolveHolding("USaapl", holdingCandidates("USaapl", [])).symbol, "usAAPL");
const book = { holdings: [{ ...target, units: 10000 }], hidden: false, days: {} };
assert.deepEqual(cleanBook({ ...book, holdings: [{ ...book.holdings[0], cost: 1 }] }), book);
assert.deepEqual(cleanBook({ ...book, holdings: [{ ...priced, cost: 9 }] }), { ...book, holdings: [priced] });
assert.equal(cleanBook({ ...book, holdings: [{ ...priced, costPrice: 0 }] }), null);
assert.equal(cleanBook({ ...book, holdings: [...book.holdings, ...book.holdings] }), null);
assert.deepEqual(mergeBooks(book, { ...book, holdings: [{ ...target, units: 1 }] }), book);
assert.deepEqual(mergeBooks(book, { ...book, holdings: [{ ...book.holdings[0], costPrice: 2 }, priced] }).holdings,
  [book.holdings[0], priced]);
try {
  const date = new Date();
  while ([6, 0].includes(date.getUTCDay())) date.setUTCDate(date.getUTCDate() - 1);
  const session = date.toISOString().slice(0, 10);
  do date.setUTCDate(date.getUTCDate() - 1); while ([6, 0].includes(date.getUTCDay()));
  const base = date.toISOString().slice(0, 10);
  let fail = false;
  globalThis.fetch = async url => {
    if (url.includes("fundmobapi")) return Response.json({ Success: true, Expansion: base,
      Datas: { fundStocks: [{ GPDM: "AAPL", GPJC: "Apple", NEWTEXCH: "105", JZBL: "25" }] } });
    if (url.includes("qt.gtimg")) {
      if (fail) throw new Error("offline");
      const fields = Array(36).fill("");
      fields[3] = "104"; fields[4] = "100"; fields[30] = session + " 10:30:00";
      return new Response('v_usAAPL="' + fields.join("~") + '";');
    }
    return Response.json({ Data: { LSJZList: [{ NAVTYPE: "1", DWJZ: "5", FSRQ: base }, { DWJZ: "4" }] } });
  };
  const { items } = await instrumentPrices([target.symbol]);
  assert.equal(items[0].price, 5.05);
  assert.equal(items[0].coverage, 25);
  const { rows } = ledgerSummary(book.holdings, items, session);
  assert.equal(rows[0].percent.toFixed(2), "1.00");
  assert.equal(rows[0].daily.toFixed(2), "500.00");
  fail = true;
  const fallback = await instrumentPrices([target.symbol]);
  assert.equal(fallback.items[0].source, "天天基金净值");
  assert.equal(ledgerSummary(book.holdings, fallback.items, session).rows[0].daily, undefined);
} finally {
  globalThis.fetch = originalFetch;
}

try {
  globalThis.fetch = async url => {
    const params = new URL(url).searchParams;
    assert.equal(params.get("startDate"), "2024-02-29");
    assert.equal(params.get("endDate"), "2024-03-31");
    return Response.json({ Data: { LSJZList: [
      { FSRQ: "2024-03-29", NAVTYPE: "1", DWJZ: "1.24", LJJZ: "99" },
      { FSRQ: "2024-03-28", NAVTYPE: "2", DWJZ: "15" },
      { FSRQ: "2024-03-30", NAVTYPE: "1", DWJZ: "" },
      { FSRQ: "2024-02-29", NAVTYPE: "1", DWJZ: "1.1" },
      { FSRQ: "2024-02-28", NAVTYPE: "1", DWJZ: "1.2" },
    ] } });
  };
  const nav = await fundNavHistory(target.symbol, "1m", new Date("2024-03-31T08:00:00Z"));
  assert.deepEqual(nav.map(({ time, value }) => [time, value]), [["2024-02-29", 1.1], ["2024-03-29", 1.24]]);
} finally {
  globalThis.fetch = originalFetch;
}
console.log("Ledger and instrument checks passed");
