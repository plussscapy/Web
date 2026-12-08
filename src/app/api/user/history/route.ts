import { NextRequest, NextResponse } from "next/server";
import { isD1Configured } from "@/lib/db/d1-client";
import { attachUserCookie, resolveUserSession } from "@/lib/db/user-session";
import { clearReadingHistory, recordReadingHistory } from "@/lib/db/user-store";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const { userId } = resolveUserSession(request);
  const configured = isD1Configured();

  try {
    const body = (await request.json()) as { articleId?: string };
    const articleId = body.articleId?.trim();
    if (!articleId) {
      return NextResponse.json({ error: "articleId is required" }, { status: 400 });
    }

    const historyIds = await recordReadingHistory(userId, articleId);
    const res = NextResponse.json({
      sourceMode: configured ? "cloudflare-d1" : "local-only",
      historyIds,
    });
    return attachUserCookie(res, userId);
  } catch (error) {
    console.error("[API /api/user/history POST] error:", error);
    return NextResponse.json({ error: "Failed to record reading history" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const { userId } = resolveUserSession(request);
  const configured = isD1Configured();

  try {
    await clearReadingHistory(userId);
    const res = NextResponse.json({
      sourceMode: configured ? "cloudflare-d1" : "local-only",
      historyIds: [],
    });
    return attachUserCookie(res, userId);
  } catch (error) {
    console.error("[API /api/user/history DELETE] error:", error);
    return NextResponse.json({ error: "Failed to clear reading history" }, { status: 500 });
  }
}
