import { detailRange, loadDetailSeries, loadInstrumentDetail } from "@/lib/instrument-detail";
import { validSymbol } from "@/lib/instruments";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const symbol = query.get("symbol") ?? "";
  const range = detailRange(symbol, query.get("range"));
  const part = query.get("part");
  if (!validSymbol.test(symbol) || !range || (part !== null && part !== "series") ||
      ["symbol", "range", "part"].some(key => query.getAll(key).length > 1)) {
    return Response.json({ error: "标的代码或走势周期无效" }, { status: 400, headers });
  }
  const result = part === "series"
    ? { symbol, range, series: await loadDetailSeries(symbol, range) }
    : await loadInstrumentDetail(symbol, range);
  return Response.json(result, { headers });
}
