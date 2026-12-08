import React from "react";
import Link from "next/link";
import { Masthead } from "@/components/Masthead";
import { WaterfallGrid } from "@/components/WaterfallGrid";
import { fetchQueryArticles } from "@/lib/db/articles-store";

export const dynamic = "force-dynamic";

const QUICK_TOPICS = ["A股", "港股", "美股", "高股息", "半导体", "财报"];

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  const keyword = q.trim();
  const { items: results } = await fetchQueryArticles({ q: keyword });

  return (
    <>
      <Masthead initialQuery={keyword} defaultExpanded />
      <main className="app-shell pt-3 lg:pt-4 page-bottom-clearance">
        <div
          className="mb-3 rounded-[12px] border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
          }}
        >
          <div className="text-[13px]" style={{ color: "var(--text-2)" }}>
            {keyword ? (
              <>
                搜索 <strong style={{ color: "var(--text)" }}>“{keyword}”</strong> · 共找到{" "}
                <strong style={{ color: "var(--brand)" }}>{results.length}</strong> 条资讯
              </>
            ) : (
              <>全部股市资讯 · 共 {results.length} 条</>
            )}
          </div>
          <Link
            href="/"
            className="text-[13px] font-semibold px-2 py-1 rounded-md"
            style={{ color: "var(--brand)" }}
          >
            返回首页
          </Link>
        </div>

        <div className="mb-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <span className="text-[12px] shrink-0 mr-1" style={{ color: "var(--muted)" }}>
            热门关键词：
          </span>
          {QUICK_TOPICS.map((topic) => (
            <Link
              key={topic}
              href={`/search?q=${encodeURIComponent(topic)}`}
              className="h-7 px-2.5 rounded-full inline-flex items-center text-[12px] font-medium shrink-0 transition-colors"
              style={{
                backgroundColor: keyword === topic ? "var(--chip-active-bg)" : "var(--subtle)",
                color: keyword === topic ? "var(--chip-active-fg)" : "var(--text-2)",
              }}
            >
              {topic}
            </Link>
          ))}
        </div>

        {results.length > 0 ? (
          <WaterfallGrid articles={results} />
        ) : (
          <div
            className="mt-6 max-w-sm mx-auto rounded-[12px] border p-7 text-center"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <h2 className="m-0 text-[16px] font-bold" style={{ color: "var(--text)" }}>
              未找到匹配资讯
            </h2>
            <p className="mt-1.5 mb-4 text-[13px]" style={{ color: "var(--muted)" }}>
              换一个关键词试试，或点击上方热门话题快速浏览。
            </p>
            <Link
              href="/"
              className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-full text-[14px] font-semibold"
              style={{
                backgroundColor: "var(--chip-active-bg)",
                color: "var(--chip-active-fg)",
              }}
            >
              返回今日资讯
            </Link>
          </div>
        )}
      </main>
    </>
  );
}
