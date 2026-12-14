import { NextResponse } from "next/server";
import { d1Batch, d1Query, getD1PublicInfo } from "@/lib/db/d1-client";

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
    const [counts, snapshots, recentRuns] = await Promise.all([
      d1Batch<{ count: number }>([
        { sql: "SELECT COUNT(*) AS count FROM sources" },
        { sql: "SELECT COUNT(*) AS count FROM articles" },
        { sql: "SELECT COUNT(*) AS count FROM user_profiles" },
        { sql: "SELECT COUNT(*) AS count FROM user_bookmarks" },
        { sql: "SELECT COUNT(*) AS count FROM user_reading_history" },
        { sql: "SELECT COUNT(*) AS count FROM market_snapshots" },
      ]),
      d1Query<{ snapshot_key: string; source: string; updated_at: string }>(
        "SELECT snapshot_key, source, updated_at FROM market_snapshots ORDER BY snapshot_key ASC"
      ).catch(() => []),
      d1Query<{
        job_type: string;
        source_id: string;
        status: string;
        fetched_count: number;
        written_count: number;
        duration_ms: number;
        error_message: string | null;
        started_at: string;
      }>(
        `SELECT job_type, source_id, status, fetched_count, written_count, duration_ms, error_message, started_at
         FROM ingest_runs
         ORDER BY started_at DESC
         LIMIT 10`
      ).catch(() => []),
    ]);

    return NextResponse.json({
      ok: true,
      mode: "cloudflare-d1",
      connection: info.bindingPresent ? "binding" : "rest",
      tables: {
        sources: counts[0]?.results?.[0]?.count ?? 0,
        articles: counts[1]?.results?.[0]?.count ?? 0,
        user_profiles: counts[2]?.results?.[0]?.count ?? 0,
        user_bookmarks: counts[3]?.results?.[0]?.count ?? 0,
        user_reading_history: counts[4]?.results?.[0]?.count ?? 0,
        market_snapshots: counts[5]?.results?.[0]?.count ?? 0,
      },
      marketSnapshots: snapshots,
      recentIngestRuns: recentRuns,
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
