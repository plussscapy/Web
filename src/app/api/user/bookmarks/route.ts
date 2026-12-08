import { NextRequest, NextResponse } from "next/server";
import { isD1Configured } from "@/lib/db/d1-client";
import { attachUserCookie, resolveUserSession } from "@/lib/db/user-session";
import {
  clearUserBookmarks,
  setUserBookmarks,
  toggleUserBookmark,
} from "@/lib/db/user-store";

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

    const result = await toggleUserBookmark(userId, articleId);
    const res = NextResponse.json({
      sourceMode: configured ? "cloudflare-d1" : "local-only",
      ...result,
    });
    return attachUserCookie(res, userId);
  } catch (error) {
    console.error("[API /api/user/bookmarks POST] error:", error);
    return NextResponse.json({ error: "Failed to toggle bookmark" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const { userId } = resolveUserSession(request);
  const configured = isD1Configured();

  try {
    const body = (await request.json()) as { articleIds?: string[] };
    const articleIds = Array.isArray(body.articleIds) ? body.articleIds : [];
    const bookmarks = await setUserBookmarks(userId, articleIds);
    const res = NextResponse.json({
      sourceMode: configured ? "cloudflare-d1" : "local-only",
      bookmarks,
    });
    return attachUserCookie(res, userId);
  } catch (error) {
    console.error("[API /api/user/bookmarks PUT] error:", error);
    return NextResponse.json({ error: "Failed to set bookmarks" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const { userId } = resolveUserSession(request);
  const configured = isD1Configured();

  try {
    await clearUserBookmarks(userId);
    const res = NextResponse.json({
      sourceMode: configured ? "cloudflare-d1" : "local-only",
      bookmarks: [],
    });
    return attachUserCookie(res, userId);
  } catch (error) {
    console.error("[API /api/user/bookmarks DELETE] error:", error);
    return NextResponse.json({ error: "Failed to clear bookmarks" }, { status: 500 });
  }
}
