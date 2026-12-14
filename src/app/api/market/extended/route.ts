import { getUsExtendedSymbol } from "@/lib/market-extended-contract";
import { loadUsExtendedMarket } from "@/lib/market-extended";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  const symbol = getUsExtendedSymbol(id);
  const headers = { "Cache-Control": "no-store" };
  if (!symbol) return Response.json({ error: "Unknown board" }, { status: 404, headers });

  const data = await loadUsExtendedMarket(symbol);
  if (!data) return Response.json({ error: "Extended-hours quotes unavailable" }, { status: 503, headers });

  const json = JSON.stringify(data);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(json));
  const etag = '"' + Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("") + '"';
  const responseHeaders = { ...headers, ETag: etag };
  if (request.headers.get("If-None-Match") === etag) return new Response(null, { status: 304, headers: responseHeaders });
  return new Response(json, { headers: { ...responseHeaders, "Content-Type": "application/json; charset=utf-8" } });
}
