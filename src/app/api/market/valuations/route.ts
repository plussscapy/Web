import { getLiveIndexValuations } from "@/lib/db/valuations-store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const force = params.get("refresh") === "1";
  const headers = { "Cache-Control": "no-store" };

  const data = await getLiveIndexValuations({ force });
  const code = params.get("code")?.trim().toUpperCase();
  if (code) data.items = data.items.filter(item => item.code === code);
  const json = JSON.stringify(data);
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(json));
  const etag =
    '"' +
    Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("") +
    '"';

  const responseHeaders = { ...headers, ETag: etag };
  if (request.headers.get("If-None-Match") === etag) {
    return new Response(null, { status: 304, headers: responseHeaders });
  }

  return new Response(json, {
    headers: { ...responseHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}
