import { NextRequest, NextResponse } from "next/server";
import { fetchAllSources, fetchArticleSummaries, fetchQueryArticles } from "@/lib/db/articles-store";
import { MAX_HISTORY_ITEMS } from "@/lib/reading-history";
import { SITE_CONFIG } from "@/lib/site-config";
import type { SourceTier } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const ids = searchParams.getAll("id");
  if (ids.length) {
    if (ids.length > MAX_HISTORY_ITEMS || ids.some((id) => !id || id.length > 256)) {
      return NextResponse.json({ error: "Invalid article IDs" }, { status: 400 });
    }
    return NextResponse.json({ items: await fetchArticleSummaries(ids) }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  const channel = searchParams.get("channel") ?? "全部";
  const q = searchParams.get("q") ?? "";
  const tierParam = searchParams.get("tier");
  const tier: SourceTier | undefined =
    tierParam === "primary" || tierParam === "media" ? tierParam : undefined;
  const [{ items, sourceMode }, { items: sources }] = await Promise.all([
    fetchQueryArticles({ channel, q, tier }),
    fetchAllSources(),
  ]);

  return NextResponse.json({
    sourceMode,
    summaryPipeline: {
      mode: "rule-based-extract",
      llmHookReady: true,
    },
    brand: SITE_CONFIG.name,
    channel,
    query: q,
    tier: tier ?? "all",
    total: items.length,
    sourcesTotal: sources.length,
    updatedAt: new Date().toISOString(),
    items,
  });
}
