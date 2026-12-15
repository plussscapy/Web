import { BROWSER_UA } from "../../crawler/src/market-sources";

export type Venue = "cn" | "hk" | "us";
export interface YahooInstrument {
  symbol: string;
  timeZone: string;
  timeZoneLabel: string;
}

export interface Holding {
  id: string;
  code: string;
  name: string;
  weight?: number;
  venue?: Venue;
  secid?: string;
  symbol?: string;
  yahoo?: YahooInstrument;
}

export interface Disclosure {
  date: string;
  source: string;
  holdings: Holding[];
  sourceUrl?: string;
}

interface FundStock {
  GPDM?: string;
  GPJC?: string;
  TEXCH?: string;
  NEWTEXCH?: string;
  JZBL?: string;
}

function parseHolding(stock: FundStock): Holding[] {
  const code = stock.GPDM?.trim();
  const name = stock.GPJC?.trim();
  if (!code || !name) return [];
  const market = stock.NEWTEXCH;
  const pct = stock.JZBL?.trim() ? Number(stock.JZBL) : NaN;
  const holding = { id: `${market || stock.TEXCH || "unknown"}:${code}`, code, name, weight: Number.isFinite(pct) ? pct : undefined };
  if ((market === "0" || market === "1") && /^\d{6}$/.test(code)) {
    return [{ ...holding, venue: "cn", secid: `${market}.${code}`, symbol: (market === "1" ? "sh" : "sz") + code }];
  }
  if (market === "116" && /^\d{5}$/.test(code)) {
    return [{ ...holding, venue: "hk", secid: `116.${code}`, symbol: "hk" + code }];
  }
  if ((market === "105" || market === "106" || market === "107") && /^[A-Z][A-Z0-9.-]{0,10}$/.test(code)) {
    return [{ ...holding, venue: "us", secid: `${market}.${code}`, symbol: "us" + code }];
  }
  return [holding];
}

export async function fetchFundDisclosure(code: string): Promise<Disclosure | undefined> {
  const response = await fetch(`https://fundmobapi.eastmoney.com/FundMNewApi/FundMNInverstPosition?FCODE=${code}&deviceid=Wap&plat=WAP&product=EFund&version=2.0.0`, {
    headers: { "User-Agent": BROWSER_UA }, cache: "no-store", signal: AbortSignal.timeout(2_500),
  });
  if (!response.ok) return;
  const json = (await response.json()) as {
    Success?: boolean;
    Expansion?: string;
    Datas?: { fundStocks?: FundStock[] };
  };
  const date = json.Expansion;
  if (!json.Success || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Array.isArray(json.Datas?.fundStocks)) return;
  return {
    date, source: "天天基金",
    holdings: json.Datas.fundStocks.flatMap(parseHolding).slice(0, 10),
  };
}
