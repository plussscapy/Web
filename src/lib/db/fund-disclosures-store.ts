import { fetchFundDisclosure, type Disclosure } from "../fund-disclosure";
import { fetchApacHoldings } from "../market-holdings";
import { d1Batch, d1Query, isD1Configured } from "./d1-client";

const memory = new Map<string, { data: Disclosure; expires: number }>();
const ttl = 7 * 86400000;

export function fundCode(symbol: string, kind?: string): string | undefined {
  if (/^(?:fund)?\d{6}$/.test(symbol)) return symbol.slice(-6);
  if (/^(?:sh5[1268]\d{4}|sz159\d{3})$/.test(symbol) ||
    (/^(?:sh|sz)\d{6}$/.test(symbol) && /^(ETF|基金|fund)$/i.test(kind ?? ""))) return symbol.slice(2);
}

type Row = { fund_code: string; report_date: string; source: string; holdings_json: string };

function decode(row: Row): Disclosure | undefined {
  try {
    const parsed = JSON.parse(row.holdings_json);
    const holdings = Array.isArray(parsed) ? parsed : parsed.holdings;
    if (!Array.isArray(holdings) || !holdings.length || !/^\d{4}-\d{2}-\d{2}$/.test(row.report_date) ||
      !holdings.every(h => h && typeof h.code === "string" && typeof h.name === "string" &&
        (h.symbol === undefined || typeof h.symbol === "string") &&
        (h.weight == null || (Number.isFinite(h.weight) && h.weight >= 0 && h.weight <= 100)))) return;
    return { date: row.report_date, source: row.source, holdings: holdings.slice(0, 10), sourceUrl: parsed.sourceUrl };
  } catch {
    return;
  }
}

async function refresh(code: string) {
  const data = await fetchFundDisclosure(code).catch(() => undefined);
  if (data?.holdings.length) return data;
  if (code === "159687") return fetchApacHoldings().catch(() => undefined);
}

// Key results by the caller's symbol, deduplicating upstream requests by fund code.
export async function loadFundDisclosuresBatch(symbols: string[]): Promise<Map<string, Disclosure>> {
  const requests = new Map<string, string>();
  for (const symbol of symbols) {
    const code = fundCode(symbol);
    if (code) requests.set(symbol, code);
  }
  const codes = [...new Set(requests.values())];
  const found = new Map<string, Disclosure>();
  let persistent = isD1Configured();
  if (persistent && codes.length) {
    try {
      const rows = await d1Query<Row>(
        `SELECT fund_code, report_date, source, holdings_json FROM fund_disclosures
         WHERE fund_code IN (SELECT value FROM json_each(?)) AND updated_at >= datetime('now', '-7 days')`,
        [JSON.stringify(codes)],
      );
      for (const row of rows) {
        const data = decode(row);
        if (data) found.set(row.fund_code, data);
      }
    } catch {
      persistent = false;
    }
  }
  if (!persistent) {
    for (const code of codes) {
      const cached = memory.get(code);
      if (cached && cached.expires > Date.now()) found.set(code, cached.data);
    }
  }

  const missing = codes.filter(code => !found.has(code));
  let index = 0;
  async function worker() {
    while (index < missing.length) {
      const code = missing[index++];
      const data = await refresh(code);
      if (!data?.holdings.length) continue;
      found.set(code, data);
      if (memory.size >= 256) memory.delete(memory.keys().next().value!);
      memory.set(code, { data, expires: Date.now() + ttl });
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, missing.length) }, worker));
  if (persistent && missing.length) {
    const writes = missing.flatMap(code => {
      const data = found.get(code);
      if (!data) return [];
      const payload = data.sourceUrl ? { holdings: data.holdings, sourceUrl: data.sourceUrl } : data.holdings;
      return [{
        sql: `INSERT INTO fund_disclosures (fund_code, report_date, source, holdings_json)
              VALUES (?, ?, ?, ?) ON CONFLICT(fund_code) DO UPDATE SET
              report_date = excluded.report_date, source = excluded.source,
              holdings_json = excluded.holdings_json, updated_at = datetime('now')`,
        params: [code, data.date, data.source, JSON.stringify(payload)],
      }];
    });
    await d1Batch(writes).catch(() => undefined);
  }
  const result = new Map<string, Disclosure>();
  for (const [symbol, code] of requests) {
    const data = found.get(code);
    if (data) result.set(symbol, data);
  }
  return result;
}

export async function loadFundDisclosureCached(symbolOrCode: string) {
  return (await loadFundDisclosuresBatch([symbolOrCode])).get(symbolOrCode);
}
