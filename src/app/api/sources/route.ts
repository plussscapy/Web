import { NextResponse } from "next/server";
import { fetchAllSources } from "@/lib/db/articles-store";

export const dynamic = "force-dynamic";

export async function GET() {
  const { items, sourceMode } = await fetchAllSources();
  return NextResponse.json({
    sourceMode,
    total: items.length,
    items,
  });
}
