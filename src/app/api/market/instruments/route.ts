import { searchInstruments } from "@/lib/instruments";

export async function GET(request: Request) {
  const term = new URL(request.url).searchParams.get("q") ?? "";
  return Response.json(await searchInstruments(term), { headers: { "Cache-Control": "private, no-store" } });
}
