// Run from repository root with Node 22+. Optionally pass an exclusive Shanghai cutoff YYYY-MM-DD.
import assert from "node:assert/strict";
import { rename, writeFile } from "node:fs/promises";
import { build } from "esbuild";

const { outputFiles } = await build({
  entryPoints: ["src/lib/index-valuations.ts"], bundle: true, write: false, platform: "node", format: "esm",
  // Regeneration must work even when the baseline is missing.
  plugins: [{ name: "empty-baseline", setup(b) {
    b.onResolve({ filter: /index-valuations\.json$/ }, () => ({ path: "baseline", namespace: "empty" }));
    b.onLoad({ filter: /.*/, namespace: "empty" }, () => ({ contents: "export default []" }));
  }}],
});
const { fetchCsiSeries, summarizePe, shanghaiDay, offsetDay } =
  await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64"));

const etf = (symbol, name) => ({ symbol, name, kind: "ETF" });
const fund = (symbol, name) => ({ symbol, name, kind: "基金" });
const indices = [
  ["000922", "中证红利", "红利", [etf("sh515080", "中证红利ETF"), fund("fund100032", "富国中证红利指数增强A")], "csidiv"],
  ["000300", "沪深300", "宽基", [etf("sh510300", "沪深300ETF"), fund("fund110020", "易方达沪深300ETF联接A")], "csi300"],
  ["000905", "中证500", "宽基", [etf("sh510500", "中证500ETF"), fund("fund160119", "南方中证500ETF联接A")]],
  ["000852", "中证1000", "宽基", [etf("sh512100", "中证1000ETF")]],
  ["000688", "科创50", "成长", [etf("sh588000", "科创50ETF")], "star50"],
  ["H30269", "红利低波", "红利", [etf("sh512890", "红利低波ETF华泰柏瑞")], "sec-div"],
  ["000016", "上证50", "宽基", [etf("sh510050", "上证50ETF")]],
  ["000010", "上证180", "宽基", [etf("sh510180", "上证180ETF")]],
  ["000906", "中证800", "宽基", [etf("sh515800", "中证800ETF汇添富")]],
  ["000015", "上证红利", "红利", [etf("sh510880", "红利ETF")]],
];
const cutoff = process.argv[2] ?? shanghaiDay();
assert(/^\d{4}-\d\d-\d\d$/.test(cutoff) && offsetDay(cutoff, 0) === cutoff && cutoff <= shanghaiDay());
const end = offsetDay(cutoff, -1);
const windowStart = String(Number(cutoff.slice(0, 4)) - 10) + cutoff.slice(4);
async function refresh([code, name, category, representatives, boardId]) {
  // SSE release notice https://www.sse.com.cn/aboutus/mediacenter/conference/c/c_20200619_5130972.shtml
  const start = code === "000688" && windowStart < "2020-07-23" ? "2020-07-23" : windowStart;
  let daily;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      daily = await fetchCsiSeries(code, start, end, 45_000);
      assert(daily.length && daily[0].date <= offsetDay(start, 14) && daily.at(-1).date >= offsetDay(end, -14),
        code + " incomplete date range");
      assert(daily.every((point, i) => !i || point.date <= offsetDay(daily[i - 1].date, 16)), code + " gap in series");
      break;
    } catch (error) {
      console.error(code, error.message, error.cause?.message ?? "");
      if (attempt === 3) process.exit(1);
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    }
  }
  const peSamples = daily.map(point => point.pe);
  const item = summarizePe({ code, name, market: "A股", category, representatives, boardId, boardCode: code }, peSamples, daily);
  assert(item.yearsSpan >= 5 && item.samples >= 220 * item.yearsSpan && item.history.length <= 520);
  assert.equal(item.temperature, item.history.at(-1).temperature);
  console.log(code, name, item.start, item.end, item.yearsSpan, item.samples, item.history.length, item.pe.value);
  return { ...item, peSamples };
}
const items = [];
for (let i = 0; i < indices.length; i += 3) {
  items.push(...await Promise.all(indices.slice(i, i + 3).map(refresh)));
}
const target = "src/lib/index-valuations.json";
const tmp = target + "." + process.pid + ".tmp";
await writeFile(tmp, "[\n" + items.map(item => JSON.stringify(item)).join(",\n") + "\n]\n");
await rename(tmp, target);
