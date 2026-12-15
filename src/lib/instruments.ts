import { ALL_MARKET_BOARDS, ALL_WATCHLIST_CATALOG } from "./market-data";
import { GLOBAL_PREMARKET_SECTORS, JAPAN_INDICES, KOREA_INDICES } from "./market-extra-data";

export interface Instrument {
  id: string;
  code: string;
  name: string;
  kind: "股票" | "基金" | "ETF" | "指数" | "板块";
  market: string;
  symbol?: string;
  boardId?: string;
}

export const validSymbol = /^(?:(?:sh|sz|bj|fund)\d{6}|hk\d{5}|us[A-Z][A-Z0-9.-]{0,11})$/;

export function currencyFor(symbol: string) {
  return symbol.startsWith("us") ? "USD" : symbol.startsWith("hk") ? "HKD" : "CNY";
}

const normalize = (s: string) => s.normalize("NFKC").replace(/\s/g, "").toUpperCase();

export function localInstruments(query: string) {
  const key = normalize(query);
  const items: Instrument[] = [];
  const matches = (...terms: string[]) => terms.some((term) => normalize(term).includes(key));
  for (const b of ALL_MARKET_BOARDS) {
    if (matches(b.name, b.shortName, b.code, b.market, b.category, b.market === "板块" ? "板块" : "指数")) {
      items.push({
        id: b.id,
        boardId: b.id,
        code: b.code,
        name: b.name,
        market: b.market,
        kind: b.market === "板块" ? "板块" : "指数",
      });
    }
  }
  for (const t of [...GLOBAL_PREMARKET_SECTORS, ...JAPAN_INDICES, ...KOREA_INDICES]) {
    if (matches(t.name, t.id, t.id.startsWith("s-") ? "板块" : "指数"))
      items.push({
        id: t.id,
        name: t.name,
        code: t.id,
        market: "全球",
        kind: t.id.startsWith("s-") ? "板块" : "指数",
      });
  }
  for (const w of ALL_WATCHLIST_CATALOG) {
    if (
      w.id.startsWith("idx-") ||
      !matches(w.name, w.code, w.sector, w.group, w.id.startsWith("etf-") ? "ETF/基金" : "股票")
    )
      continue;
    const prefix =
      w.marketTag === "US" ? "us" : w.marketTag === "HK" ? "hk" : /^[56]/.test(w.code) ? "sh" : "sz";
    const symbol = prefix + w.code;
    items.push({
      id: symbol,
      symbol,
      code: w.code,
      name: w.name,
      market: prefix.toUpperCase(),
      kind: w.id.startsWith("etf-") ? "ETF" : "股票",
    });
  }
  return items;
}

async function lookup(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(3000), cache: "no-store" });
  if (!response.ok) throw new Error("搜索服务暂不可用");
  return response.json();
}

async function securities(key: string) {
  const data = await lookup("https://searchapi.eastmoney.com/api/suggest/get?type=14&count=30&input=" + key);
  const table = data?.QuotationCodeTable;
  if (table?.Status !== 0) throw new Error("行情检索失败");
  const items: Instrument[] = [];
  for (const row of table.Data ?? []) {
    const { Code: code, Name: name, Classify: category, MktNum: market } = row;
    if (typeof code !== "string" || typeof name !== "string" || !name) continue;
    if (category === "Index") {
      items.push({ id: "index-" + row.QuoteID, name, code, kind: "指数", market: row.SecurityTypeName });
      continue;
    }
    if (category === "UsStock" && row.SecurityType === "7") continue;
    const prefix =
      category === "UsStock"
        ? "us"
        : category === "HK"
          ? "hk"
          : row.SecurityTypeName === "京A"
            ? "bj"
            : ["AStock", "Fund"].includes(category)
              ? market === "1"
                ? "sh"
                : market === "0"
                  ? "sz"
                  : ""
              : "";
    const symbol = prefix + code;
    if (!prefix || !validSymbol.test(symbol)) continue;
    const kind = /ETF/i.test(name) ? "ETF" : category === "Fund" ? "基金" : "股票";
    items.push({ id: symbol, symbol, code, name, market: prefix.toUpperCase(), kind });
  }
  return items;
}

async function funds(key: string) {
  const data = await lookup(
    "https://fundsuggest.eastmoney.com/FundSearch/api/FundSearchAPI.ashx?m=1&key=" + key,
  );
  if (data?.ErrCode !== 0) throw new Error("基金检索失败");
  const items: Instrument[] = [];
  for (const row of data.Datas ?? []) {
    if (!row.FundBaseInfo || !/^\d{6}$/.test(row.CODE) || typeof row.NAME !== "string") continue;
    const symbol = "fund" + row.CODE;
    items.push({ id: symbol, symbol, name: row.NAME, code: row.CODE, kind: "基金", market: "净值" });
  }
  return items;
}

export async function searchInstruments(query: string) {
  const term = query.normalize("NFKC").trim().slice(0, 80);
  if (!term) return { items: [], unavailable: [] };
  const key = encodeURIComponent(term.replace(/^(?:sh|sz|bj|hk|fund)(?=\d{5,6}$)/i, "").replace(/^us(?=[a-z.]+$)/i, ""));
  const replies = await Promise.allSettled([securities(key), funds(key)]);
  const items = new Map<string, Instrument>();
  const unavailable: string[] = [];
  for (const item of localInstruments(term)) items.set(item.id, item);
  replies.forEach((result, index) => {
    if (result.status === "rejected") return unavailable.push(index ? "场外基金" : "证券");
    for (const item of result.value) {
      if (
        item.kind === "指数" &&
        [...items.values()].some(
          (b) => b.kind === "指数" && b.code.split(".")[0] === item.code && b.name === item.name,
        )
      )
        continue;
      if (!items.has(item.id)) items.set(item.id, item);
    }
  });
  const score = (i: Instrument) =>
    Number(normalize(i.code.split(".")[0]) === normalize(term) || normalize(i.name) === normalize(term));
  return { items: [...items.values()].sort((a, b) => score(b) - score(a)), unavailable };
}

// Resolve only unambiguous tradable matches. An index may share a fund code.
export function holdingCandidates(input: string, items: Instrument[]) {
  const key = normalize(input);
  const manual = key.replace(/^(SH|SZ|BJ|HK|US|FUND)/, prefix => prefix.toLowerCase());
  const matches = items.filter(i => i.symbol && validSymbol.test(i.symbol));
  const exact = matches.filter(i => normalize(i.code) === key || normalize(i.name) === key);
  if (exact.length) return exact;
  if (validSymbol.test(manual)) {
    const match = matches.find(i => i.symbol === manual);
    return [match ?? { id: manual, symbol: manual, code: manual, name: manual,
      market: currencyFor(manual), kind: manual.startsWith("fund") ? "基金" : "股票" } satisfies Instrument];
  }
  return matches;
}

export function resolveHolding(input: string, candidates: Instrument[]) {
  if (candidates.length !== 1) return;
  const item = candidates[0];
  const key = normalize(input);
  if (item.symbol && [item.symbol, item.code, item.name].some(s => normalize(s) === key))
    return { symbol: item.symbol, name: item.name };
}
