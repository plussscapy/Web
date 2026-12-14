import { isEtfCode, loadEtfHoldings } from "@/lib/market-holdings";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const code = params.get("code") ?? "";
  const headers = { "Cache-Control": "no-store" };
  if (!isEtfCode(code)) return Response.json({ error: "Unknown ETF" }, { status: 404, headers });
  const data = await loadEtfHoldings(code, params.get("holding"));
  return Response.json(data, { status: data ? 200 : 503, headers });
}
