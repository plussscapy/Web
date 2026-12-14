import type { NextRequest } from "next/server";
import { getAccountSession } from "@/lib/auth/session";
import { isD1Configured } from "@/lib/db/d1-client";
import { isSameOrigin } from "@/lib/http/same-origin";
import {
  getStockBasicsAccess,
  normalizeActivationCode,
  redeemStockBasicsCode,
} from "@/lib/stock-basics/access";
import { stockBasicsLessons } from "@/lib/stock-basics/catalog";
import { getStockBasicsPurchaseUrl, stockBasicsLoginRequired, stockBasicsResponse } from "@/lib/stock-basics/http";
import { getStockBasicsReadSlugs } from "@/lib/stock-basics/reading-progress";

export const dynamic = "force-dynamic";

async function readActivationCode(request: NextRequest) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const body = new Uint8Array(1024);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.byteLength > body.length) {
        await reader.cancel();
        return null;
      }
      body.set(value, size);
      size += value.byteLength;
    }
    const parsed = JSON.parse(new TextDecoder().decode(body.subarray(0, size))) as { code?: unknown } | null;
    return normalizeActivationCode(parsed?.code);
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function GET(request: NextRequest) {
  const catalog = { lessons: stockBasicsLessons, purchaseUrl: null, readSlugs: [] };
  if (!isD1Configured()) return stockBasicsResponse({ ...catalog, access: "unavailable" }, 503);

  try {
    const account = await getAccountSession(request);
    if (!account) return stockBasicsResponse({ ...catalog, access: "login_required" });

    const [grant, readSlugs] = await Promise.all([
      getStockBasicsAccess(account.userId),
      getStockBasicsReadSlugs(account.userId),
    ]);
    return stockBasicsResponse({
      ...catalog,
      purchaseUrl: getStockBasicsPurchaseUrl(),
      readSlugs,
      access: grant ? "active" : "locked",
    });
  } catch {
    console.error("[API /api/stock-basics GET] Failed to load course access");
    return stockBasicsResponse({ ...catalog, access: "unavailable" }, 503);
  }
}

export async function POST(request: NextRequest) {
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (!isSameOrigin(request) || contentType !== "application/json") {
    return stockBasicsResponse({ error: "请从课程页提交激活码。" }, 403);
  }
  if (!isD1Configured()) return stockBasicsResponse({ error: "激活服务暂不可用，请稍后重试。" }, 503);

  try {
    const account = await getAccountSession(request);
    if (!account) return stockBasicsLoginRequired("请登录后再激活课程。");

    const code = await readActivationCode(request);
    if (!code) return stockBasicsResponse({ error: "激活码格式有误，请核对后重试。" }, 400);
    const access = await redeemStockBasicsCode(account, code);
    if (access === "login_required") return stockBasicsLoginRequired("请重新登录后再激活课程。");
    if (access === "locked") {
      return stockBasicsResponse({ error: "激活码无效、已使用或已撤销，请核对后重试。" }, 400);
    }
    return stockBasicsResponse({ access });
  } catch {
    console.error("[API /api/stock-basics POST] Failed to redeem a code");
    return stockBasicsResponse({ error: "激活服务暂不可用，请稍后重试。" }, 503);
  }
}
