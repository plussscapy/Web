import { NextRequest, NextResponse } from "next/server";
import { isD1Configured } from "@/lib/db/d1-client";
import { normalizeUserAvatar } from "@/lib/db/user-avatar";
import { resolveUserSession, userStateResponse, validateUserWrite } from "@/lib/db/user-session";
import {
  applyWatchlistOperation,
  getUserState,
  patchUserProfile,
  resetUserState,
  setReadingHistory,
  setUserBookmarks,
  type UserProfilePatch,
} from "@/lib/db/user-store";
import { MAX_WATCHLIST_ENTRIES, parseWatchlistOperation, validateWatchlist } from "@/lib/watchlist";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const configured = isD1Configured();

  try {
    const session = await resolveUserSession(request);
    const { userId } = session;
    const state = await getUserState(userId);
    const res = NextResponse.json({
      sourceMode: configured ? "cloudflare-d1" : "local-only",
      authenticated: Boolean(session.account),
      state,
    }, { headers: { "Cache-Control": "private, no-store" } });
    return await userStateResponse(request, res, session);
  } catch (error) {
    console.error("[API /api/user/state GET] error:", error);
    return NextResponse.json(
      { error: "Failed to load user state", sourceMode: "local-only" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const configured = isD1Configured();

  try {
    const session = await resolveUserSession(request);
    const { userId } = session;
    const errorResponse = validateUserWrite(request, session);
    if (errorResponse) return errorResponse;

    const body = (await request.json()) as UserProfilePatch & {
      bookmarks?: string[];
      historyIds?: string[];
      watchlistOperation?: unknown;
    };
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid profile patch" }, { status: 400 });
    }
    const marketWatchlist = validateWatchlist(body.marketWatchlist);
    const watchlistOperation = parseWatchlistOperation(body.watchlistOperation);
    const ids = body.marketWatchlistIds;
    if ((body.marketWatchlist !== undefined && !marketWatchlist) ||
        (body.watchlistOperation !== undefined && !watchlistOperation) ||
        (ids !== undefined && (!Array.isArray(ids) || ids.length > MAX_WATCHLIST_ENTRIES ||
          !ids.every(id => typeof id === "string" && id.length <= 32))) ||
        (watchlistOperation && (ids !== undefined || marketWatchlist))) {
      return NextResponse.json({ error: "Invalid watchlist" }, { status: 400 });
    }
    const avatar = body.userAvatar === undefined ? undefined : normalizeUserAvatar(body.userAvatar);
    if (avatar === null) {
      return NextResponse.json(
        { error: "头像图片无效或超过 128 KB，请重新选择。" },
        { status: 400 },
      );
    }

    if (watchlistOperation && request.headers.get("X-Expected-User-Id") !== userId) {
      return NextResponse.json({ error: "User session changed" }, { status: 409 });
    }
    const watchlistChange = watchlistOperation ?? (marketWatchlist ? undefined : ids);
    if (configured && watchlistChange) {
      const result = await applyWatchlistOperation(userId, watchlistChange);
      if (result === "capacity") {
        return NextResponse.json({ error: "自选最多可保存 500 项。" }, { status: 422 });
      }
      if (result === "conflict") {
        return NextResponse.json({ error: "自选刚刚更新，请重试。" }, { status: 503 });
      }
    }

    if (configured && Array.isArray(body.bookmarks)) {
      await setUserBookmarks(userId, body.bookmarks);
    }
    if (configured && Array.isArray(body.historyIds)) {
      await setReadingHistory(userId, body.historyIds);
    }

    const state = await patchUserProfile(userId, {
      userName: body.userName,
      userAvatar: avatar,
      theme: body.theme,
      marketColor: body.marketColor,
      fontSize: body.fontSize,
      autoSummary: body.autoSummary,
      marketBoardIds: body.marketBoardIds,
      marketWatchlistIds: configured ? undefined : ids,
      marketWatchlist,
    });

    const res = NextResponse.json({
      sourceMode: configured ? "cloudflare-d1" : "local-only",
      authenticated: Boolean(session.account),
      state,
    });
    return await userStateResponse(request, res, session);
  } catch (error) {
    console.error("[API /api/user/state PATCH] error:", error);
    return NextResponse.json({ error: "Failed to update user state" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const configured = isD1Configured();

  try {
    const session = await resolveUserSession(request);
    const { userId } = session;
    const errorResponse = validateUserWrite(request, session);
    if (errorResponse) return errorResponse;

    const state = await resetUserState(userId);
    const res = NextResponse.json({
      sourceMode: configured ? "cloudflare-d1" : "local-only",
      authenticated: Boolean(session.account),
      state,
    });
    return await userStateResponse(request, res, session);
  } catch (error) {
    console.error("[API /api/user/state DELETE] error:", error);
    return NextResponse.json({ error: "Failed to reset user state" }, { status: 500 });
  }
}
