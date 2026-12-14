import { fetchMarketUpdate } from "@/lib/db/market-store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const boardId = params.get("board");
  const snapshot = params.get("snapshot");
  const regions = params.get("regions") === "1";
  const data = await fetchMarketUpdate(
    boardId === null && snapshot === null && !regions
      ? undefined : { boardId: boardId ?? "", knownSnapshot: snapshot ?? "", regions },
  );
  return Response.json(data, { headers: { "Cache-Control": "no-store" } });
}
