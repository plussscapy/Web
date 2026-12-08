import { NextResponse } from "next/server";
import { d1Batch, getD1PublicInfo } from "@/lib/db/d1-client";

export const dynamic = "force-dynamic";

export async function GET() {
  const info = getD1PublicInfo();

  if (!info.configured) {
    return NextResponse.json({
      ok: false,
      mode: "demo-fallback",
      message: "未检测到完整的 Cloudflare D1 环境变量，当前自动降级为本地演示数据。",
      env: info,
    });
  }

  try {
    const results = await d1Batch<{ count: number }>([
      { sql: "SELECT COUNT(*) AS count FROM sources" },
      { sql: "SELECT COUNT(*) AS count FROM articles" },
      { sql: "SELECT COUNT(*) AS count FROM user_profiles" },
      { sql: "SELECT COUNT(*) AS count FROM user_bookmarks" },
      { sql: "SELECT COUNT(*) AS count FROM user_reading_history" },
    ]);

    return NextResponse.json({
      ok: true,
      mode: "cloudflare-d1",
      tables: {
        sources: results[0]?.results?.[0]?.count ?? 0,
        articles: results[1]?.results?.[0]?.count ?? 0,
        user_profiles: results[2]?.results?.[0]?.count ?? 0,
        user_bookmarks: results[3]?.results?.[0]?.count ?? 0,
        user_reading_history: results[4]?.results?.[0]?.count ?? 0,
      },
      checkedAt: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown D1 error";
    return NextResponse.json(
      {
        ok: false,
        mode: "error",
        message,
        env: info,
      },
      { status: 500 }
    );
  }
}
