import { fetchMarketSeries } from "@/lib/db/market-store";
import { MARKET_RANGES } from "@/lib/market-data";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const board = params.get("board") ?? "";
  const range = MARKET_RANGES.find(({ key }) => key === params.get("range"))?.key;
  const headers = { "Cache-Control": "no-store" };
  const data = range && await fetchMarketSeries(board, range);
  if (!data) return Response.json({ error: "Unknown board or range" }, { status: 404, headers });

  const json = JSON.stringify(data);
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(json));
  const etag = '"' + Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("") + '"';
  const responseHeaders = { ...headers, ETag: etag };
  if (request.headers.get("If-None-Match") === etag) return new Response(null, { status: 304, headers: responseHeaders });
  return new Response(json, { headers: { ...responseHeaders, "Content-Type": "application/json; charset=utf-8" } });
}
