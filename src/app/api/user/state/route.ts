import { NextRequest, NextResponse } from "next/server";
import { isD1Configured } from "@/lib/db/d1-client";
import { attachUserCookie, resolveUserSession } from "@/lib/db/user-session";
import {
  getUserState,
  patchUserProfile,
  resetUserState,
  setReadingHistory,
  setUserBookmarks,
  type UserProfilePatch,
} from "@/lib/db/user-store";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { userId } = resolveUserSession(request);
  const configured = isD1Configured();

  try {
    const state = await getUserState(userId);
    const res = NextResponse.json({
      sourceMode: configured ? "cloudflare-d1" : "local-only",
      state,
    });
    return attachUserCookie(res, userId);
  } catch (error) {
    console.error("[API /api/user/state GET] error:", error);
    return NextResponse.json(
      { error: "Failed to load user state", sourceMode: "local-only" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const { userId } = resolveUserSession(request);
  const configured = isD1Configured();

  try {
    const body = (await request.json()) as UserProfilePatch & {
      bookmarks?: string[];
      historyIds?: string[];
    };

    if (configured && Array.isArray(body.bookmarks)) {
      await setUserBookmarks(userId, body.bookmarks);
    }
    if (configured && Array.isArray(body.historyIds)) {
      await setReadingHistory(userId, body.historyIds);
    }

    const state = await patchUserProfile(userId, {
      userName: body.userName,
      userAvatar: body.userAvatar,
      theme: body.theme,
      marketColor: body.marketColor,
      fontSize: body.fontSize,
      autoSummary: body.autoSummary,
      disabledSourceIds: body.disabledSourceIds,
      marketBoardIds: body.marketBoardIds,
      marketWatchlistIds: body.marketWatchlistIds,
    });

    const res = NextResponse.json({
      sourceMode: configured ? "cloudflare-d1" : "local-only",
      state,
    });
    return attachUserCookie(res, userId);
  } catch (error) {
    console.error("[API /api/user/state PATCH] error:", error);
    return NextResponse.json({ error: "Failed to update user state" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const { userId } = resolveUserSession(request);
  const configured = isD1Configured();

  try {
    const state = await resetUserState(userId);
    const res = NextResponse.json({
      sourceMode: configured ? "cloudflare-d1" : "local-only",
      state,
    });
    return attachUserCookie(res, userId);
  } catch (error) {
    console.error("[API /api/user/state DELETE] error:", error);
    return NextResponse.json({ error: "Failed to reset user state" }, { status: 500 });
  }
}
