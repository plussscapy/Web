import type { NextRequest } from "next/server";
import { getAccountSession } from "@/lib/auth/session";
import { isD1Configured } from "@/lib/db/d1-client";
import { isSameOrigin } from "@/lib/http/same-origin";
import { getStockBasicsAccess } from "@/lib/stock-basics/access";
import { stockBasicsLessons, stockBasicsPreviewLessons } from "@/lib/stock-basics/catalog";
import { stockBasicsContent } from "@/lib/stock-basics/content";
import { stockBasicsLoginRequired, stockBasicsResponse } from "@/lib/stock-basics/http";
import { markStockBasicsLessonRead } from "@/lib/stock-basics/reading-progress";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const lesson = stockBasicsLessons.find((item) => item.slug === slug);
  if (!lesson) return stockBasicsResponse({ error: "这个课节不存在。" }, 404);

  if (!isD1Configured()) return stockBasicsResponse({ error: "课程暂不可用，请稍后重试。" }, 503);

  try {
    const account = await getAccountSession(request);
    if (!account) return stockBasicsLoginRequired("请登录后阅读课程。");
    const grant = await getStockBasicsAccess(account.userId);
    const preview = stockBasicsPreviewLessons.some((item) => item.slug === lesson.slug);
    if (!grant && !preview) return stockBasicsResponse({ access: "locked", error: "请先激活课程。" }, 403);
    const read = isSameOrigin(request) && await markStockBasicsLessonRead(account, lesson.slug);
    return stockBasicsResponse({
      lesson,
      content: stockBasicsContent[lesson.slug],
      watermark: grant ? { reference: grant.reference, issuedAt: new Date().toISOString() } : null,
      read,
    });
  } catch {
    console.error("[API /api/stock-basics/lessons] Failed to load lesson access");
    return stockBasicsResponse({ error: "课程暂不可用，请稍后重试。" }, 503);
  }
}
