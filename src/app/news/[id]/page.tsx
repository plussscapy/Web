import React from "react";
import { notFound } from "next/navigation";
import { DetailClientBar } from "@/components/DetailClientBar";
import { EditorialCover } from "@/components/EditorialCover";
import { KeyPointsSummaryCard } from "@/components/KeyPointsSummaryCard";
import { WaterfallGrid } from "@/components/WaterfallGrid";
import { fetchArticleById, fetchRelatedArticles } from "@/lib/db/articles-store";

export const dynamic = "force-dynamic";

export default async function NewsDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { article } = await fetchArticleById(id);

  if (!article) {
    notFound();
  }

  const related = await fetchRelatedArticles(article, 4);

  return (
    <div style={{ backgroundColor: "var(--surface)", minHeight: "100vh" }}>
      <DetailClientBar articleId={article.id} />

      <article className="w-full max-w-[700px] mx-auto px-4 lg:px-6 pt-5 pb-12">
        <div className="flex flex-wrap items-center gap-2 mb-2.5">
          <span
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[5px] text-[11px] font-semibold"
            style={{
              backgroundColor: "var(--brand-soft)",
              color: "var(--brand)",
            }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: "var(--accent)" }}
            />
            {article.channel}
          </span>
          {article.sourceTier === "primary" && (
            <span
              className="inline-flex items-center px-2 py-0.5 rounded-[5px] text-[11px] font-semibold"
              style={{
                backgroundColor: "var(--brand-soft)",
                color: "var(--brand)",
              }}
            >
              官方披露{article.filingType ? ` · ${article.filingType}` : ""}
            </span>
          )}
          <span className="text-[12px]" style={{ color: "var(--muted)" }}>
            {article.readTime}
          </span>
        </div>

        <h1
          className="m-0 text-[21px] lg:text-[26px] leading-[30px] lg:leading-[36px] font-bold tracking-[-0.015em]"
          style={{ color: "var(--text)" }}
        >
          {article.title}
        </h1>

        <div
          className="mt-3 pb-3.5 border-b flex items-center justify-between gap-2 text-[12.5px]"
          style={{ borderColor: "var(--border)" }}
        >
          <span className="font-medium" style={{ color: "var(--text-2)" }}>
            来源：{article.source}
          </span>
          <span className="tabular-nums" style={{ color: "var(--muted)" }}>
            {article.publishedLabel}
          </span>
        </div>

        {article.cover && (
          <div className="my-4 rounded-[12px] overflow-hidden border" style={{ borderColor: "var(--border)" }}>
            <EditorialCover cover={article.cover} variant="detail" />
          </div>
        )}

        <KeyPointsSummaryCard articleId={article.id} keyPoints={article.keyPoints} />

        <div className="space-y-4 mt-4">
          {article.paragraphs.map((paragraph, index) => (
            <p
              key={index}
              className="m-0 text-[15.5px] leading-[27px]"
              style={{ color: "var(--text-2)" }}
            >
              {paragraph}
            </p>
          ))}
        </div>

        <div
          className="mt-6 rounded-[12px] border p-3.5 flex items-center justify-between gap-3"
          style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
        >
          <div className="min-w-0">
            <div className="text-[13px] font-semibold truncate" style={{ color: "var(--text)" }}>
              {article.source} · {article.sourceTier === "primary" ? "官方信源" : "权威媒体"}
            </div>
            <div className="text-[11.5px] mt-0.5 truncate" style={{ color: "var(--muted)" }}>
              要点由规则引擎提炼 · 点击直达官方出处核验原文
            </div>
          </div>
          <a
            href={article.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 min-h-[38px] px-3.5 rounded-full inline-flex items-center gap-1 text-[12.5px] font-semibold"
            style={{
              backgroundColor: "var(--surface)",
              color: "var(--brand)",
              border: "1px solid var(--border)",
            }}
          >
            查看原文 ↗
          </a>
        </div>
      </article>

      <section
        className="border-t py-6"
        style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
      >
        <div className="app-shell">
          <h2 className="m-0 mb-3 text-[15px] font-bold" style={{ color: "var(--text)" }}>
            相关股市资讯
          </h2>
          <WaterfallGrid articles={related} />
        </div>
      </section>
    </div>
  );
}
