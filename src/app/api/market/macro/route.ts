import flowSnapshot from "@/lib/market-flow.json";
import valuations from "@/lib/index-valuations.json";

interface Reading {
  name: string;
  unit: string;
  value: number;
  asOf: string;
  source: string;
}

async function getJson(url: string) {
  const response = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(4500),
    next: { revalidate: 300 },
  });
  if (!response.ok) throw new Error("行情请求失败");
  return response.json();
}

async function yahoo(symbol: string, name: string, unit: string): Promise<Reading[]> {
  const data = await getJson(
    "https://query1.finance.yahoo.com/v8/finance/chart/" +
      encodeURIComponent(symbol) +
      "?range=5d&interval=1d",
  );
  const meta = data?.chart?.result?.[0]?.meta;
  if (
    meta?.symbol !== symbol ||
    !Number.isFinite(meta.regularMarketPrice) ||
    meta.regularMarketPrice <= 0 ||
    !meta.regularMarketTime
  )
    return [];
  return [
    {
      name,
      unit,
      value: meta.regularMarketPrice,
      source: "Yahoo Finance",
      asOf: new Date(meta.regularMarketTime * 1000).toISOString(),
    },
  ];
}

async function yields(): Promise<Reading[]> {
  const data = await getJson(
    "https://datacenter-web.eastmoney.com/api/data/v1/get?reportName=RPTA_WEB_TREASURYYIELD&columns=ALL&pageSize=10&sortColumns=SOLAR_DATE&sortTypes=-1",
  );
  const rows: Record<string, unknown>[] = data?.result?.data ?? [];
  return [
    ["中国10年期国债收益率", "EMM00166466"],
    ["美国10年期国债收益率", "EMG00001310"],
  ].flatMap(([name, field]) => {
    const row = rows.find((r) => Number.isFinite(r[field]) && typeof r.SOLAR_DATE === "string");
    return row
      ? [
          {
            name,
            unit: "%",
            value: Number(row[field]),
            source: "东方财富",
            asOf: String(row.SOLAR_DATE).slice(0, 10),
          },
        ]
      : [];
  });
}

async function flows(): Promise<Reading[]> {
  const data = await getJson(flowSnapshot.url);
  const [asOf, raw] = data?.data?.klines?.at(-1)?.split(",") ?? [];
  if (!/^\d{4}-\d\d-\d\d$/.test(asOf) || !raw || !Number.isFinite(Number(raw))) return [];
  return [{ name: "沪深主力净流入", unit: "亿元", value: Number(raw) / 1e8, asOf, source: "东方财富" }];
}

export async function GET() {
  const results = await Promise.allSettled([
    yahoo("GC=F", "COMEX 黄金期货", "美元/盎司"),
    yahoo("CNH=X", "美元兑离岸人民币", "CNH"),
    yields(),
    flows(),
  ]);
  const readings = results.flatMap((result) => (result.status === "fulfilled" ? result.value : []));
  const expected = ["COMEX 黄金期货", "美元兑离岸人民币", "中国10年期国债收益率", "美国10年期国债收益率", "沪深主力净流入"];
  const missing = expected.filter(name => !readings.some(r => r.name === name));
  const partial = missing.length > 0;
  if (results[3].status === "rejected" || !results[3].value.length) {
    readings.push({
      name: "沪深主力净流入",
      unit: "亿元",
      value: flowSnapshot.yuan / 1e8,
      asOf: flowSnapshot.asOf,
      source: "东方财富 · 历史快照",
    });
  }
  return Response.json(
    { readings, valuations, partial, missing },
    { headers: { "Cache-Control": partial ? "no-store" : "public, max-age=60, s-maxage=300" } },
  );
}
