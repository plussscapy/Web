import { ALL_MARKET_BOARDS, ALL_WATCHLIST_CATALOG, type WatchlistItem } from "./market-data";
import { GLOBAL_PREMARKET_SECTORS, JAPAN_INDICES, KOREA_INDICES } from "./market-extra-data";

export interface Instrument {
  id: string;
  code: string;
  name: string;
  kind: "股票" | "基金" | "ETF" | "指数" | "板块";
  market: string;
  symbol?: string;
  boardId?: string;
  secid?: string;
}

export const validSymbol = /^(?:(?:sh|sz|bj|fund)\d{6}|hk\d{5}|us[A-Z][A-Z0-9.-]{0,11})$/;

export function currencyFor(symbol: string) {
  return symbol.startsWith("us") ? "USD" : symbol.startsWith("hk") ? "HKD" : "CNY";
}

const normalize = (s: string) => s.normalize("NFKC").replace(/\s/g, "").toUpperCase();

export function normalizeSymbol(input: string): string | undefined {
  const symbol = normalize(input).replace(/^(SH|SZ|BJ|HK|US|FUND)/, prefix => prefix.toLowerCase());
  if (validSymbol.test(symbol)) return symbol;
}

export function instrumentPath(symbol: string): string {
  return `/instrument/${encodeURIComponent(symbol)}`;
}

export function legacyInstrument(item: WatchlistItem): Instrument | undefined {
  if (item.id.startsWith("idx-")) return;
  const prefix = item.marketTag === "US" ? "us" : item.marketTag === "HK" ? "hk"
    : /^[56]/.test(item.code) ? "sh" : "sz";
  const symbol = prefix + item.code;
  if (!validSymbol.test(symbol)) return;
  const secid = prefix === "sh" ? `1.${item.code}` : prefix === "sz" ? `0.${item.code}`
    : prefix === "hk" ? `116.${item.code}` : undefined;
  return {
    id: symbol, symbol, code: item.code, name: item.name, market: prefix.toUpperCase(), secid,
    kind: item.id.startsWith("etf-") ? "ETF" : "股票",
  };
}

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
    const instrument = legacyInstrument(w);
    if (instrument) items.push(instrument);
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
    const exchange = String(market ?? "");
    const isEtf = /ETF/i.test(`${name} ${row.SecurityTypeName ?? ""}`);
    if (category === "UsStock" && String(row.SecurityType) === "7" && !isEtf) continue;
    const prefix =
      category === "UsStock"
        ? "us"
        : category === "HK"
          ? "hk"
          : /京A|北交所/.test(row.SecurityTypeName ?? "")
            ? "bj"
            : ["AStock", "Fund"].includes(category)
              ? exchange === "1"
                ? "sh"
                : exchange === "0"
                  ? "sz"
                  : ""
              : "";
    const symbol = prefix + code.toUpperCase();
    if (!prefix || !validSymbol.test(symbol)) continue;
    const kind = isEtf ? "ETF" : category === "Fund" ? "基金" : "股票";
    const secid = typeof row.QuoteID === "string" && /^\d{1,3}\.[A-Z0-9.-]{1,12}$/i.test(row.QuoteID)
      && row.QuoteID.slice(row.QuoteID.indexOf(".") + 1).toUpperCase() === code.toUpperCase() ? row.QuoteID : undefined;
    items.push({ id: symbol, symbol, code: symbol.slice(prefix.length), name, market: prefix.toUpperCase(), kind, secid });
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
  const symbol = normalizeSymbol(term);
  const bareCode = symbol?.replace(/^(?:fund|[a-z]{2})/, "");
  const key = encodeURIComponent(bareCode ?? term);
  const securitiesReply = symbol?.startsWith("us") && !term.startsWith("us")
    ? Promise.allSettled([securities(encodeURIComponent(term)), securities(key)]).then(results => {
      const successful = results.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
      if (!successful.length) throw new Error("行情检索失败");
      return successful.flat();
    })
    : securities(key);
  const replies = await Promise.allSettled([securitiesReply, funds(key)]);
  const items = new Map<string, Instrument>();
  const unavailable: string[] = [];
  for (const item of localInstruments(term)) items.set(item.id, item);
  if (bareCode) {
    const exact = localInstruments(bareCode).find(item => item.symbol === symbol);
    if (exact) items.set(exact.id, exact);
  }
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
      const known = items.get(item.id);
      if (!known) items.set(item.id, item);
      else if (item.secid && !known.secid) items.set(item.id, { ...known, secid: item.secid });
    }
  });
  const queryKey = normalize(term);
  const score = (i: Instrument) =>
    i.symbol && i.symbol === symbol && term.startsWith("us") ? 3
      : normalize(i.symbol ? i.code : i.code.split(".")[0]) === queryKey || normalize(i.name) === queryKey ? 2
      : i.symbol && i.symbol === symbol ? 1 : 0;
  return { items: [...items.values()].sort((a, b) => score(b) - score(a)), unavailable };
}

const metadataCache = new Map<string, { instrument: Instrument; expires: number }>();

export async function lookupInstrument(symbol: string): Promise<Instrument | undefined> {
  if (!validSymbol.test(symbol)) return;
  const cached = metadataCache.get(symbol);
  if (cached && cached.expires > Date.now()) return cached.instrument;
  const isFund = symbol.startsWith("fund");
  const code = symbol.slice(isFund ? 4 : 2);
  const local = localInstruments(code).find(item => item.symbol === symbol);
  try {
    const results = await (isFund ? funds : securities)(encodeURIComponent(code));
    const match = results.find(item => item.symbol === symbol);
    if (match) {
      metadataCache.delete(symbol);
      if (metadataCache.size >= 256) {
        const oldest = metadataCache.keys().next().value;
        if (oldest) metadataCache.delete(oldest);
      }
      metadataCache.set(symbol, { instrument: match, expires: Date.now() + 5 * 60_000 });
      return match;
    }
  } catch {
    // Predefined instruments remain identifiable while the suggest feed is down.
  }
  return local;
}

// Resolve only unambiguous tradable matches. An index may share a fund code.
export function holdingCandidates(input: string, items: Instrument[]) {
  const key = normalize(input);
  const manual = normalizeSymbol(input);
  const matches = items.filter(i => i.symbol && validSymbol.test(i.symbol));
  if (manual) {
    const match = matches.find(i => i.symbol === manual);
    return [match ?? { id: manual, symbol: manual, code: manual, name: manual,
      market: currencyFor(manual), kind: manual.startsWith("fund") ? "基金" : "股票" } satisfies Instrument];
  }
  const exact = matches.filter(i => normalize(i.code) === key || normalize(i.name) === key);
  if (exact.length) return exact;
  return matches;
}

export function resolveHolding(input: string, candidates: Instrument[]) {
  if (candidates.length !== 1) return;
  const item = candidates[0];
  const key = normalize(input);
  if (item.symbol && [item.symbol, item.code, item.name].some(s => normalize(s) === key))
    return { symbol: item.symbol, name: item.name };
}
