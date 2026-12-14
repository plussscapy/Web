import { NextRequest, NextResponse } from "next/server";
import { isD1Configured } from "@/lib/db/d1-client";
import { resolveUserSession, userStateResponse, validateUserWrite } from "@/lib/db/user-session";
import { clearReadingHistory, recordReadingHistory } from "@/lib/db/user-store";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const configured = isD1Configured();

  try {
    const session = await resolveUserSession(request);
    const { userId } = session;
    const errorResponse = validateUserWrite(request, session);
    if (errorResponse) return errorResponse;

    const body = (await request.json()) as { articleId?: string };
    const articleId = body.articleId?.trim();
    if (!articleId) {
      return NextResponse.json({ error: "articleId is required" }, { status: 400 });
    }

    const result = await recordReadingHistory(userId, articleId);
    const res = NextResponse.json({
      sourceMode: configured ? "cloudflare-d1" : "local-only",
      ...result,
    });
    return await userStateResponse(request, res, session);
  } catch (error) {
    console.error("[API /api/user/history POST] error:", error);
    return NextResponse.json({ error: "Failed to record reading history" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const configured = isD1Configured();

  try {
    const session = await resolveUserSession(request);
    const { userId } = session;
    const errorResponse = validateUserWrite(request, session);
    if (errorResponse) return errorResponse;

    await clearReadingHistory(userId);
    const res = NextResponse.json({
      sourceMode: configured ? "cloudflare-d1" : "local-only",
      historyIds: [],
    });
    return await userStateResponse(request, res, session);
  } catch (error) {
    console.error("[API /api/user/history DELETE] error:", error);
    return NextResponse.json({ error: "Failed to clear reading history" }, { status: 500 });
  }
}
