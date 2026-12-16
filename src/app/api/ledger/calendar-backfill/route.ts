import { backfillCalendar, isBackfillRequest } from "@/lib/ledger-calendar-backfill";

const headers = { "Cache-Control": "private, no-store" };
const MAX_BYTES = 96 * 1024; // Up to 5,000 saved ledger date keys plus 60 holdings.

async function readBody(request: Request): Promise<unknown> {
  if (!request.body || Number(request.headers.get("content-length")) > MAX_BYTES) return;
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let raw = "", bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) {
        await reader.cancel();
        return;
      }
      raw += decoder.decode(value, { stream: true });
    }
    return JSON.parse(raw + decoder.decode());
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request) {
  const input = await readBody(request).catch(() => undefined);
  if (!isBackfillRequest(input)) {
    return Response.json({ error: "请检查持仓、日期及回溯天数，最多支持 60 只持仓和 35 天。" }, { status: 400, headers });
  }
  return Response.json(await backfillCalendar(input), { headers });
}
