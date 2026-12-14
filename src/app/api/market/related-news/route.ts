import { findRelatedNewsEtf, loadRelatedMarketNews } from "@/lib/market-related-news";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get("code")?.trim() ?? "";
  if (!/^\d{6}$/.test(code)) {
    return Response.json({ error: "Expected a six-digit ETF code" }, { status: 400, headers });
  }

  const etf = findRelatedNewsEtf(code);
  if (!etf) return Response.json({ error: "Unknown ETF" }, { status: 404, headers });

  try {
    const items = await loadRelatedMarketNews(etf);
    return Response.json({ items }, { headers });
  } catch (error) {
    console.error("[market/related-news] Failed to load ETF news:", error);
    return Response.json({ error: "ETF news unavailable" }, { status: 503, headers });
  }
}
