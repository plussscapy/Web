import { loadWatchlistInstrument } from "@/lib/market-holdings";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  const data = await loadWatchlistInstrument(id);
  return Response.json(data, {
    status: data ? 200 : 404,
    headers: { "Cache-Control": "no-store" },
  });
}
