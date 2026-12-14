// Run with --live for a read-only comparison of the actual upstream feeds.
import assert from "node:assert/strict";
import { build } from "esbuild";

const { outputFiles } = await build({
  stdin: {
    contents: [
      'export * from "./crawler/src/market-volume"',
      'export * from "./crawler/src/market-history"',
      'export * from "./crawler/src/market-ths"',
      'export * from "./crawler/src/market-sources"',
      'export * from "./src/lib/market-sessions"',
      'export * from "./src/lib/market-trend-labels"',
      'export * from "./src/lib/market-quotes"',
      'export * from "./src/lib/market-data"',
    ].join("\n"),
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, platform: "node", format: "esm",
});
const market = await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64"));
const { tencentMinutes, cleanMinutes, groupFiveDay, reconcileVolume, filterBoardIntraday,
  parseMarketPoints, encodeHistory, decodeHistory, trendTime } = market;
const volumes = points => points.map(p => p.volume);
const sum = points => points.reduce((total, p) => total + (p.volume ?? 0), 0);
const cn = { id: "sse", market: "A股" };
// Only visible observations contribute extrema. Never invent a lunch-break timestamp.
const chartRows = ["09:30", "11:30", "13:01", "15:00"].map((clock, i) => ({
  point: { time: "2026-12-11 " + clock, value: [9, 14, 12, 20][i] },
}));
assert.deepEqual(market.trendWindow(chartRows, -1, 5), { high: 20, low: 9, times: ["09:30", "11:30", "15:00"] });
assert.deepEqual(market.trendWindow(chartRows, 1, 2), { high: 14, low: 12, times: ["11:30", "", "13:01"] });
assert.deepEqual(market.trendWindow(chartRows, 0, 0), { high: 9, low: 9, times: ["", "09:30", ""] });
assert.equal(market.trendWindow([], 0, 1), null);
const fiveDays = [7, 8, 9, 10, 11].map(day => ({
  point: { time: `2026-12-${String(day).padStart(2, "0")} 15:00`, value: day },
}));
assert.deepEqual(market.trendWindow(fiveDays, 0, 4).times, ["12-07", "12-09", "12-11"]);
const minutes = rows => tencentMinutes("sh000001", "20261211", rows);
const revised = minutes(["0931 10 5", "0930 10 2", "0931 10 6", "0932 10 6"]);
assert.deepEqual(volumes(revised), [2, 4, 0]);
assert.deepEqual(volumes(groupFiveDay(revised)), [6]);
assert.deepEqual(volumes(minutes(["0940 10 80", "0941 10 90", "0943 10 99"])), [undefined, 10, undefined]);
assert.deepEqual(volumes(minutes(["0930 10 30", "0931 10 -", "0932 10 60", "0933 10 70"])), [30, undefined, undefined, 10]);
assert.deepEqual(volumes(minutes(["0930 10 30", "0931 10 5", "0932 10 60"])), [30, undefined, undefined]);
assert.deepEqual(volumes(minutes(["1130 10 100", "1300 10 100", "1301 10 105"])), [undefined, 0, 5]);
assert.deepEqual(volumes(groupFiveDay(minutes(["0930 10 30", "0931 10 -", "0932 10 60"]))), [undefined]);
assert.deepEqual(tencentMinutes("sh000001", "20260230", ["0930 10 1"]), []);
const closed = minutes(["0930 10 20", "1500 10 90"]);
const counter = [{ ...closed[0], volume: 20 }, { ...closed[1], volume: 100 }];
assert.deepEqual(volumes(market.reconcileMainlandClose(closed, counter)), [undefined, undefined]);
const rejected = market.reconcileMainlandClose(closed, counter);
assert.equal(rejected.at(-1).volumeCheck, "conflict");
assert.deepEqual(volumes(market.retainVolumeCheck(counter, rejected)), [undefined, undefined]);
assert.deepEqual(volumes(market.retainVolumeCheck(market.reconcileMainlandClose(counter, counter), rejected)), [20, 100]);
const hk = tencentMinutes("hkHSI", "20261211", ["0930 22044.120 216134 2161341207.261", "1831 22227.410 21430037 214300368001.251"]);
assert.deepEqual(volumes(hk), [undefined, undefined]);
assert.equal(cleanMinutes([{ ...hk[0], volume: 216134 }], true)[0].volume, undefined);
assert.ok(trendTime("hsi", hk) < "2026-12-11 16:00");
assert.equal(cleanMinutes([{ volume: 0 }])[0].volume, undefined);
assert.deepEqual(volumes(cleanMinutes(revised)), [2, 4, 0]);
assert.deepEqual(volumes(reconcileVolume(revised, new Map([["2026-12-11", 10]]))), [undefined, undefined, undefined]);
const bars = parseMarketPoints(["09:25,0", "09:26,6463263", "09:30,0", "14:57,3870713", "14:58,174771", "14:59,0", "15:00,14369780"]
  .map(row => "2026-12-11 " + row.replace(",", ",1,1,1,1,")), true);
assert.deepEqual(volumes(filterBoardIntraday(cn, bars)), [6463263, 0, 3870713, 174771, 0, 14369780]);
assert.equal(bars[0].provider, "eastmoney");
for (const board of market.ALL_MARKET_BOARDS) {
  const { options } = market.getMarketSessions({ ...board, series: { "1d": bars } });
  assert.deepEqual(options.map(o => o.id), board.market === "美股" ? ["all", "regular"] : ["all"], board.id);
  assert.deepEqual(options[0].points, market.toMarketLocalPoints(board, filterBoardIntraday(board, bars)));
}
// Public 2026-12-11 sample rows. A single minute must not be mistaken for
// cumulative volume, traded value or lots.
const bank = market.thsSector("sec-bank");
const bankPath = "v6/time/48_881155/last";
const minuteFeed = { "48_881155": { name: "银行", pre: "1453.176", date: "20261211",
  data: "0930,1455.474,419521100,8.572,48942676;0931,1451.588,908905530,8.394,109326684;1500,1452.979,1395084000,7.545,193964800" } };
const response = `quotebridge_v6_time_48_881155_last(${JSON.stringify(minuteFeed)})`;
const bankFeed = market.parseThsFeed(bank, market.parseThsResponse(response, bankPath));
assert.equal(bankFeed.quote.quoteSource, "同花顺");
assert.equal(bankFeed.quote.price, 1452.979);
assert.equal(bankFeed.quote.updatedAt, "2026-12-11 15:00:00");
assert.deepEqual(volumes(bankFeed.points), [48942676, 109326684, 193964800]);
assert.equal(market.parseThsFeed(market.thsSector("sec-power"), minuteFeed), undefined);
assert.equal(market.parseThsFeed(bank, { "48_881155": { ...minuteFeed["48_881155"], name: "证券" } }), undefined);
assert.throws(() => market.parseThsResponse(response + ";bad()", bankPath));
assert.throws(() => market.parseThsResponse(response, "v6/time/48_881157/last"));
const bankBar = { "48_881155": { name: "银行", 1: "20261211", 7: "1455.474", 8: "1459.634",
  9: "1448.390", 11: "1452.979", 13: 5876390600, 19: "44337237000.000" } };
const partial = market.parseThsFeed(bank, minuteFeed, bankBar);
assert.equal(partial.points.at(-1).volumeCheck, "conflict");
assert.equal(partial.quote.high, 1459.634);
assert.equal(market.mergeThsFeed(bankFeed, partial).points.at(-1).volumeCheck, "conflict");
assert.equal(market.mergeThsFeed(bankFeed, partial).quote.high, 1459.634);
assert.equal(partial.quote.turnover, "443.37 亿");
assert.equal(market.parseThsFeed(bank, minuteFeed, { "48_881155": { ...bankBar["48_881155"], 1: "20261210" } }).quote.high, 0);
const bankDay = market.parseThsHistory(bank, { name: "银行", data: "20261211,1455.474,1459.634,1448.390,1452.979,5876390600,44337237000.000,,,,0" }, false);
assert.equal(bankDay[0].value, 1452.979);
assert.equal(bankDay[0].volume, 5876390600);
assert.equal(bankDay[0].provider, "ths");
assert.equal(market.confirmedOfficialClose({ id: bank.id, market: "板块" }, bankDay, "2026-12-11T08:00:00Z").source, "同花顺");
assert.deepEqual(market.parseThsHistory(bank, { name: "证券", data: "20261211,1,2,1,2,15" }, false), []);
for (const sector of market.THS_SECTORS) {
  assert.equal(market.BOARD_EASTMONEY_SECIDS[sector.id], undefined);
  assert.equal(market.ALL_MARKET_BOARDS.find(b => b.id === sector.id).code, sector.code);
  assert.ok(market.MARKET_BOARD_IDS.includes(sector.id));
}
assert.equal(market.BOARD_EASTMONEY_SECIDS["sec-metals"], "90.BK0478");
const daily = parseMarketPoints(["2026-12-11,1,1,1,1,6"], false);
const snapshot = { updatedAt: "2026-12-11", series: { sse: { daily, fiveDay: groupFiveDay(revised) } } };
const roundTrip = value => {
  const json = JSON.stringify(encodeHistory(value));
  assert.deepEqual(JSON.parse(JSON.stringify(decodeHistory(json))), JSON.parse(JSON.stringify(value)));
  return Buffer.byteLength(json);
};
roundTrip(snapshot);
roundTrip({ ...snapshot, series: { [bank.id]: { daily: bankDay } } });
assert.deepEqual(decodeHistory(JSON.stringify(snapshot)), snapshot);
console.log("Market volume and history tests passed.");

if (process.argv.includes("--ths-live")) {
  const feeds = await market.fetchThsFeeds();
  const errors = [];
  for (const sector of market.THS_SECTORS) {
    try {
      const feed = feeds[sector.id];
      assert.ok(feed, "missing minute feed");
      const daily = await market.fetchBoardDailyCandles(sector.id);
      const five = await market.fetchBoardFiveDay(sector.id);
      assert.equal(feed.points.at(-1)?.label, "15:00", "run after close");
      assert.equal(daily.at(-1)?.time, feed.quote.updatedAt.slice(0, 10));
      assert.equal(daily.at(-1)?.value, feed.quote.price);
      assert.ok(feed.points.every(p => p.volume != null), "minute volume unavailable");
      assert.equal(sum(feed.points), daily.at(-1)?.volume);
      assert.ok(daily.length >= 5);
      for (const day of daily.slice(-5)) {
        const bars = five.filter(p => p.time.startsWith(day.time));
        assert.ok(bars.length && bars.every(p => p.volume != null), "five-minute volume unavailable");
        assert.equal(bars.at(-1)?.value, day.value);
        assert.equal(sum(bars), day.volume);
      }
      console.log(sector.code, sector.name, feed.quote.updatedAt, sum(feed.points), "股");
    } catch (err) { errors.push([sector.name, err.message]); }
  }
  assert.deepEqual(errors, []);
}

if (process.argv.includes("--live")) {
  const quotes = await market.fetchLiveQuotes();
  const series = {};
  const ids = [...market.ALL_MARKET_BOARDS];
  const report = [];
  const read = async (id, load) => {
    try { return await load(id); } catch (error) {
      console.error(id, load.name, error.cause?.code ?? error.message);
      return [];
    }
  };
  while (ids.length) {
    await Promise.all(ids.splice(0, 1).map(async board => {
      const { id } = board;
      const [minutes, daily, fiveDay] = await Promise.all([
        read(id, market.fetchBoardIntraday), read(id, market.fetchBoardDailyCandles), read(id, market.fetchBoardFiveDay),
      ]);
      series[id] = { daily, fiveDay };
      const shown = filterBoardIntraday(board, minutes);
      const date = shown.at(-1)?.time.slice(0, 10);
      const bar = daily.find(p => p.time === date);
      const recently = fiveDay.filter(p => p.time.startsWith(date));
      const total = rows => rows.some(p => p.volume != null) ? sum(rows) : null;
      report.push({ id, quote: quotes?.boards[id]?.quoteSource, date, feed: shown.at(-1)?.provider,
        close: shown.at(-1)?.value, dailyClose: bar?.value, minutes: total(shown),
        fiveDay: total(recently), fiveDayRows: recently.length, daily: bar?.volume, dailyFeed: bar?.provider });
    }));
  }
  console.table(report.sort((a, b) => a.id.localeCompare(b.id)));
  const bytes = roundTrip({ updatedAt: new Date().toISOString(), series });
  console.log("History bytes", bytes, "US theme samples", Object.keys(quotes?.sectors ?? {}).length);
  assert.ok(bytes < 2_000_000);
  assert.ok(report.every(r => r.date && r.quote && r.dailyClose && r.fiveDayRows), "missing feed or mismatched trading date");
}
