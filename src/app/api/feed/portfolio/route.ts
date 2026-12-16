import { NextResponse, type NextRequest } from "next/server";
import { d1Query } from "@/lib/db/d1-client";
import { resolveUserSession } from "@/lib/db/user-session";
import { validSymbol } from "@/lib/instruments";
import { cleanBook } from "@/lib/ledger";
import { loadPortfolioFeed } from "@/lib/portfolio-feed";
import type { PortfolioFeedHoldingInput, PortfolioFeedRequest } from "@/lib/portfolio-types";
import { decodeWatchlist } from "@/lib/watchlist";

export const dynamic = "force-dynamic";

const maxBytes = 65536;
const maxSymbols = 60;

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

function validList(list: unknown): boolean {
  return list === undefined || (Array.isArray(list) && list.length <= maxSymbols && list.every(item =>
    item && typeof item.symbol === "string" && validSymbol.test(item.symbol) &&
    (item.name === undefined || (typeof item.name === "string" && item.name.length <= 100)) &&
    (item.kind === undefined || (typeof item.kind === "string" && item.kind.length <= 24)) &&
    (item.currency === undefined || ["CNY", "HKD", "USD"].includes(item.currency)) &&
    (item.value === undefined || (Number.isFinite(item.value) && item.value >= 0 && item.value <= Number.MAX_VALUE / maxSymbols))
  ));
}

async function readBody(request: NextRequest): Promise<PortfolioFeedRequest | undefined> {
  if (Number(request.headers.get("content-length")) > maxBytes || !request.body) return;
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let raw = "", bytes = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    bytes += chunk.value.byteLength;
    if (bytes > maxBytes) {
      await reader.cancel();
      return;
    }
    raw += decoder.decode(chunk.value, { stream: true });
  }
  const body = JSON.parse(raw + decoder.decode());
  if (!body || typeof body !== "object" || Array.isArray(body) ||
    !validList(body.holdings) || !validList(body.watchlist) ||
    (body.includeDiagnosis !== undefined && typeof body.includeDiagnosis !== "boolean")) return;
  return body;
}

async function cloudLists(request: NextRequest) {
  const { account, userId } = await resolveUserSession(request);
  if (!account) return {};
  const [row] = await d1Query<{ book: string | null; watch: string | null }>(
    `SELECT (SELECT book FROM user_ledgers WHERE user_id = ?) AS book,
            (SELECT market_watchlist_json FROM user_profiles WHERE user_id = ?) AS watch`,
    [userId, userId],
  );
  let holdings: PortfolioFeedHoldingInput[] = [];
  try {
    if (row?.book) holdings = cleanBook(JSON.parse(row.book))?.holdings ?? [];
  } catch {
    // A malformed ledger should not hide the account's watchlist.
  }
  const watchlist = decodeWatchlist(row?.watch)?.entries.flatMap(entry =>
    entry.symbol ? [{ symbol: entry.symbol, name: entry.name, kind: entry.kind }] : []) ?? [];
  return { holdings, watchlist };
}

async function respond(request: NextRequest, input: PortfolioFeedRequest) {
  const { limit = 40 } = input;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 60) {
    return reply({ error: "limit 应为 1 到 60 的整数" }, 400);
  }
  try {
    const cloud = input.holdings === undefined || input.watchlist === undefined ? await cloudLists(request) : {};
    const held = new Map((input.holdings ?? cloud.holdings ?? []).map(h => [h.symbol, h]));
    const watch = new Map((input.watchlist ?? cloud.watchlist ?? []).map(w => [w.symbol, w]));
    for (const symbol of held.keys()) watch.delete(symbol);
    if (input.holdings && input.watchlist && held.size + watch.size > maxSymbols) {
      return reply({ error: "持仓与自选合计最多 60 个标的" }, 400);
    }
    // Cloud books can contain 500 entries. Always reserve space for explicit client inputs.
    const holdings = [...held.values()].slice(0, maxSymbols - (input.watchlist ? watch.size : 0));
    const watchlist = [...watch.values()].slice(0, maxSymbols - holdings.length);
    return reply(await loadPortfolioFeed({ holdings, watchlist, limit, includeDiagnosis: input.includeDiagnosis }));
  } catch {
    return reply({ error: "暂时无法加载持仓动态" }, 503);
  }
}

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  return respond(request, {
    limit: Number(query.get("limit") ?? 40),
    includeDiagnosis: query.get("includeDiagnosis") === "1",
  });
}

export async function POST(request: NextRequest) {
  const body = await readBody(request).catch(() => undefined);
  if (!body) return reply({ error: "请求格式无效或超出上限，每组最多 60 个标的" }, 400);
  return respond(request, body);
}
