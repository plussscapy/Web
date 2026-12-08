import { NextResponse } from "next/server";
import { fetchArticleById, fetchRelatedArticles } from "@/lib/db/articles-store";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { article, sourceMode } = await fetchArticleById(id);

  if (!article) {
    return NextResponse.json({ error: "Article not found" }, { status: 404 });
  }

  const related = await fetchRelatedArticles(article, 4);

  return NextResponse.json({
    sourceMode,
    article,
    related,
  });
}
