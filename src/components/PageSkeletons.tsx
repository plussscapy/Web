import React from "react";
import { Masthead } from "@/components/Masthead";

function Shimmer({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`skeleton-shimmer ${className}`} />;
}

/**
 * 新闻首页 / 搜索页 弱网骨架屏（与真实首页版式 1:1 匹配 + 扫光效果）
 */
export function NewsPageSkeleton() {
  return (
    <>
      <Masthead />
      <main
        aria-busy="true"
        aria-label="正在加载最新股市资讯"
        className="app-shell pt-5 lg:pt-6 page-bottom-clearance flex flex-col gap-[24px]"
      >
        {/* Greeting Banner Skeleton */}
        <div className="space-y-2">
          <Shimmer className="h-6 w-40 rounded-lg" />
          <Shimmer className="h-4 w-64 max-w-[85%] rounded-md" />
        </div>

        {/* Lead Hero Card Skeleton */}
        <div
          className="rounded-[18px] border overflow-hidden"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <Shimmer className="w-full aspect-[16/9]" />
          <div className="p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Shimmer className="h-5 w-14 rounded-md" />
              <Shimmer className="h-5 w-12 rounded-md" />
              <Shimmer className="h-4 w-16 rounded-md ml-auto" />
            </div>
            <Shimmer className="h-6 w-[92%] rounded-md" />
            <Shimmer className="h-6 w-[68%] rounded-md" />
            <Shimmer className="h-4 w-full rounded-md" />
            <Shimmer className="h-4 w-[78%] rounded-md" />
          </div>
        </div>

        {/* Secondary Focus Strip Skeleton */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="rounded-[14px] border p-3 flex items-center gap-3"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <Shimmer className="w-[88px] h-[68px] rounded-[10px] shrink-0" />
              <div className="flex-1 min-w-0 space-y-2">
                <Shimmer className="h-4 w-full rounded-md" />
                <Shimmer className="h-4 w-[76%] rounded-md" />
                <div className="flex items-center gap-2 pt-0.5">
                  <Shimmer className="h-3.5 w-14 rounded-md" />
                  <Shimmer className="h-3.5 w-10 rounded-md" />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="flex min-h-11 items-center justify-between gap-3">
          <Shimmer className="h-5 w-20 rounded-md" />
          <Shimmer className="h-11 w-20 rounded-full" />
        </div>

        {/* Waterfall Cards Skeleton */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <div
              key={idx}
              className="rounded-[16px] border overflow-hidden flex flex-col"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              {idx % 2 === 0 && <Shimmer className="w-full aspect-[4/3]" />}
              <div className="p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5">
                  <Shimmer className="h-4 w-12 rounded" />
                  <Shimmer className="h-4 w-10 rounded" />
                </div>
                <Shimmer className="h-5 w-full rounded-md" />
                <Shimmer className="h-5 w-[80%] rounded-md" />
                <Shimmer className="h-3.5 w-[90%] rounded-md" />
                <div className="flex items-center justify-between pt-1">
                  <Shimmer className="h-3.5 w-16 rounded" />
                  <Shimmer className="h-3.5 w-12 rounded" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>
    </>
  );
}

/**
 * 大盘走势页 弱网骨架屏（与 /market 版式 1:1 匹配 + 扫光效果）
 */
export function MarketPageSkeleton() {
  return (
    <>
      <Masthead />
      <main
        aria-busy="true"
        aria-label="正在加载实时行情走势"
        className="app-shell pt-5 lg:pt-6 page-bottom-clearance flex flex-col gap-4"
      >
        {/* Header + 4 Sub-tabs */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="space-y-1.5">
              <Shimmer className="h-6 w-28 rounded-lg" />
              <Shimmer className="h-3.5 w-56 rounded-md" />
            </div>
            <Shimmer className="h-8 w-20 rounded-full" />
          </div>
          <div className="grid grid-cols-4 gap-1.5 p-1 rounded-full border" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
            {[0, 1, 2, 3].map((i) => (
              <Shimmer key={i} className="h-8 rounded-full" />
            ))}
          </div>
        </div>

        {/* 2x3 Board Cards Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="rounded-[14px] border p-3 space-y-2"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <div className="flex items-center justify-between">
                <Shimmer className="h-4 w-16 rounded" />
                <Shimmer className="h-3.5 w-11 rounded" />
              </div>
              <Shimmer className="h-6 w-24 rounded-md" />
              <div className="flex items-center justify-between">
                <Shimmer className="h-3.5 w-14 rounded" />
                <Shimmer className="h-5 w-14 rounded" />
              </div>
            </div>
          ))}
        </div>

        {/* Main Trend Chart Card Skeleton */}
        <div
          className="rounded-[18px] border p-4 space-y-4"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="space-y-1.5">
              <Shimmer className="h-5 w-32 rounded-md" />
              <Shimmer className="h-8 w-40 rounded-lg" />
            </div>
            <div className="flex gap-1.5">
              {[0, 1, 2, 3].map((i) => (
                <Shimmer key={i} className="h-7 w-11 rounded-full" />
              ))}
            </div>
          </div>

          <Shimmer className="w-full h-[210px] rounded-[12px]" />

          <div className="grid grid-cols-4 gap-2 pt-1">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="space-y-1.5">
                <Shimmer className="h-3 w-10 rounded" />
                <Shimmer className="h-4 w-16 rounded" />
              </div>
            ))}
          </div>
        </div>

        {/* Breadth Card Skeleton */}
        <div
          className="rounded-[16px] border p-4 space-y-3"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <div className="flex items-center justify-between">
            <Shimmer className="h-4 w-24 rounded" />
            <Shimmer className="h-4 w-20 rounded" />
          </div>
          <Shimmer className="h-2.5 w-full rounded-full" />
          <div className="flex items-center justify-between">
            <Shimmer className="h-4 w-16 rounded" />
            <Shimmer className="h-4 w-14 rounded" />
            <Shimmer className="h-4 w-16 rounded" />
          </div>
        </div>
      </main>
    </>
  );
}

/**
 * 收藏页 弱网骨架屏
 */
export function SavedPageSkeleton() {
  return (
    <>
      <Masthead />
      <main
        aria-busy="true"
        aria-label="正在加载我的收藏"
        className="app-shell pt-5 lg:pt-6 page-bottom-clearance flex flex-col gap-4"
      >
        <div className="space-y-2">
          <Shimmer className="h-6 w-28 rounded-lg" />
          <Shimmer className="h-4 w-48 rounded-md" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="rounded-[16px] border p-4 space-y-2.5"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <div className="flex items-center gap-2">
                <Shimmer className="h-4 w-12 rounded" />
                <Shimmer className="h-4 w-10 rounded" />
              </div>
              <Shimmer className="h-5 w-full rounded-md" />
              <Shimmer className="h-5 w-[75%] rounded-md" />
              <Shimmer className="h-3.5 w-[90%] rounded-md" />
            </div>
          ))}
        </div>
      </main>
    </>
  );
}

/**
 * 我的页 弱网骨架屏
 */
export function MePageSkeleton() {
  return (
    <>
      <Masthead />
      <main
        aria-busy="true"
        aria-label="正在加载个人中心"
        className="app-shell pt-5 lg:pt-6 page-bottom-clearance flex flex-col gap-4"
      >
        <div
          className="rounded-[18px] border p-4 flex items-center gap-3.5"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <Shimmer className="w-14 h-14 rounded-full shrink-0" />
          <div className="flex-1 space-y-2">
            <Shimmer className="h-5 w-28 rounded-md" />
            <Shimmer className="h-3.5 w-44 rounded-md" />
          </div>
        </div>

        <div
          className="rounded-[18px] border p-4 space-y-3.5"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center justify-between py-1">
              <Shimmer className="h-4 w-32 rounded-md" />
              <Shimmer className="h-5 w-16 rounded-full" />
            </div>
          ))}
        </div>
      </main>
    </>
  );
}

/**
 * 文章正文段落骨架屏（用于详情页和底部弹窗按需加载全文时）
 */
export function ArticleBodySkeleton() {
  return (
    <div aria-busy="true" aria-label="正在加载原文正文" className="space-y-4 mt-4">
      {[0, 1, 2].map((block) => (
        <div key={block} className="space-y-2">
          <Shimmer className="h-4 w-full rounded" />
          <Shimmer className="h-4 w-[96%] rounded" />
          <Shimmer className="h-4 w-[88%] rounded" />
          {block < 2 && <Shimmer className="h-4 w-[70%] rounded" />}
        </div>
      ))}
    </div>
  );
}

/**
 * 独立文章详情页 (/news/[id]) 弱网骨架屏
 */
export function ArticleDetailPageSkeleton() {
  return (
    <>
      <Masthead />
      <main
        aria-busy="true"
        aria-label="正在加载文章详情"
        className="app-shell pt-5 pb-16 max-w-[740px] mx-auto space-y-4"
      >
        <div className="flex items-center gap-2">
          <Shimmer className="h-5 w-14 rounded-md" />
          <Shimmer className="h-5 w-12 rounded-md" />
          <Shimmer className="h-4 w-16 rounded-md" />
        </div>
        <div className="space-y-2.5">
          <Shimmer className="h-7 w-full rounded-md" />
          <Shimmer className="h-7 w-[78%] rounded-md" />
        </div>
        <div className="flex items-center justify-between pb-3 border-b" style={{ borderColor: "var(--border)" }}>
          <Shimmer className="h-4 w-28 rounded" />
          <Shimmer className="h-4 w-16 rounded" />
        </div>
        <Shimmer className="w-full aspect-[16/9] rounded-[12px]" />
        <ArticleBodySkeleton />
      </main>
    </>
  );
}

/**
 * 持仓账本内容区骨架屏（供路由 loading.tsx 与本机读取阶段复用）
 */
export function LedgerContentSkeleton() {
  return (
    <main
      aria-busy="true"
      aria-label="正在加载持仓账本"
      className="app-shell page-bottom-clearance pt-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-3">
        <Shimmer className="h-7 w-28 rounded-lg" />
        <Shimmer className="h-4 w-36 rounded-md" />
      </div>

      <div className="grid grid-cols-1 min-[901px]:grid-cols-[minmax(0,1.35fr)_minmax(0,0.95fr)] gap-4 items-start">
        <div className="grid gap-4 min-w-0">
          {/* Hero total assets skeleton */}
          <div
            className="rounded-[16px] border p-5 space-y-4"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <div className="flex items-center justify-between">
              <Shimmer className="h-5 w-28 rounded-md" />
              <Shimmer className="h-8 w-20 rounded-full" />
            </div>
            <Shimmer className="h-9 w-48 rounded-lg" />
            <div className="grid grid-cols-2 gap-3 pt-4 border-t" style={{ borderColor: "var(--border)" }}>
              {[0, 1].map((i) => (
                <div key={i} className="space-y-2">
                  <Shimmer className="h-3.5 w-20 rounded" />
                  <Shimmer className="h-6 w-28 rounded-md" />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <Shimmer className="h-11 rounded-full" />
              <Shimmer className="h-11 rounded-full" />
            </div>
          </div>

          {/* Holdings list skeleton */}
          <div
            className="rounded-[16px] border p-5 space-y-3"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <div className="flex items-center justify-between">
              <Shimmer className="h-5 w-28 rounded-md" />
              <Shimmer className="h-4 w-16 rounded-md" />
            </div>
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-3 py-2.5 border-t"
                style={{ borderColor: "var(--border)" }}
              >
                <div className="space-y-1.5 flex-1">
                  <Shimmer className="h-4 w-32 rounded" />
                  <Shimmer className="h-3 w-24 rounded" />
                </div>
                <div className="space-y-1.5 text-right">
                  <Shimmer className="h-4 w-16 rounded ml-auto" />
                  <Shimmer className="h-3 w-12 rounded ml-auto" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Calendar card skeleton */}
        <div
          className="rounded-[16px] border p-5 space-y-3"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <div className="flex items-center justify-between">
            <Shimmer className="h-5 w-20 rounded-md" />
            <Shimmer className="h-5 w-28 rounded-md" />
          </div>
          <div className="grid grid-cols-7 gap-1.5 pt-1">
            {Array.from({ length: 28 }).map((_, i) => (
              <Shimmer key={i} className="h-11 rounded-[8px]" />
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}

/**
 * 持仓账本页 (/ledger) 弱网骨架屏
 */
export function LedgerPageSkeleton() {
  return (
    <>
      <Masthead />
      <LedgerContentSkeleton />
    </>
  );
}

/**
 * 全局搜索页 (/search) 弱网骨架屏（匹配分类胶囊 + 标的/课程双栏 + 新闻版式）
 */
export function SearchPageSkeleton() {
  return (
    <>
      <Masthead defaultExpanded />
      <main
        aria-busy="true"
        aria-label="正在加载搜索结果"
        className="app-shell page-bottom-clearance pt-4 space-y-4"
      >
        <Shimmer className="h-7 w-48 max-w-[72%] rounded-lg" />

        <div className="flex items-center gap-1.5 flex-wrap">
          {[48, 52, 52, 48, 52, 52, 52, 52].map((w, idx) => (
            <div
              key={idx}
              aria-hidden="true"
              className="skeleton-shimmer h-9 rounded-full"
              style={{ width: `${w}px` }}
            />
          ))}
        </div>

        <div className="grid gap-3 md:grid-cols-2 items-start">
          {[0, 1].map((cardIdx) => (
            <div
              key={cardIdx}
              className="rounded-2xl border px-4 py-3 space-y-3"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
                boxShadow: "var(--shadow-card)",
              }}
            >
              <Shimmer className="h-5 w-24 rounded-md" />
              {[0, 1, 2].map((rowIdx) => (
                <div
                  key={rowIdx}
                  className="flex items-center justify-between gap-3 pt-3 border-t"
                  style={{ borderColor: "var(--border)" }}
                >
                  <div className="space-y-1.5 flex-1">
                    <Shimmer className="h-4 w-36 rounded" />
                    <Shimmer className="h-3 w-24 rounded" />
                  </div>
                  <Shimmer className="h-4 w-16 rounded" />
                </div>
              ))}
            </div>
          ))}
        </div>

        <div className="space-y-3 pt-1">
          <Shimmer className="h-5 w-24 rounded-md" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="rounded-[12px] border p-3.5 space-y-2.5"
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)",
                  boxShadow: "var(--shadow-card)",
                }}
              >
                <Shimmer className="h-4 w-full rounded-md" />
                <Shimmer className="h-4 w-[76%] rounded-md" />
                <div className="flex items-center justify-between pt-1">
                  <Shimmer className="h-3.5 w-16 rounded" />
                  <Shimmer className="h-3.5 w-12 rounded" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </>
  );
}
