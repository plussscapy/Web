"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { WaterfallGrid } from "@/components/WaterfallGrid";
import type { Article } from "@/lib/types";
import { instrumentPath, type Instrument } from "@/lib/instruments";

const tabs = ["全部", "新闻", "基金", "ETF", "股票", "指数", "板块", "课程"] as const;
type Tab = (typeof tabs)[number];

function destination(i: Instrument, keyword: string) {
  if (i.symbol) return instrumentPath(i.symbol) + "?" + new URLSearchParams({
    name: i.name,
    back: "/search?" + new URLSearchParams({ q: keyword }),
  });
  if (i.boardId) return "/market?board=" + encodeURIComponent(i.boardId);
  if (i.kind === "板块") return "/market?tab=sectors";
  if (/^(jp|kr)-/.test(i.id)) return "/market?tab=jk";
  return "https://quote.eastmoney.com/unify/r/" + encodeURIComponent(i.id.replace(/^index-/, ""));
}

function ChevronRightIcon({ size = 15 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

function SearchCategoryBar({ active, onSelect }: { active: Tab; onSelect: (tab: Tab) => void }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const pillRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const measure = useCallback(() => {
    const track = trackRef.current;
    const pill = pillRefs.current[active];
    if (!track || !pill) return;
    const trackRect = track.getBoundingClientRect();
    const pillRect = pill.getBoundingClientRect();
    setIndicator({
      left: pillRect.left - trackRect.left + track.scrollLeft,
      width: pillRect.width,
      ready: true,
    });
  }, [active]);

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  return (
    <nav aria-label="搜索分类" className="-my-1.5">
      <div
        ref={trackRef}
        className="relative h-11 flex items-center gap-1.5 overflow-x-auto no-scrollbar isolate"
      >
        {indicator.ready && (
          <div
            aria-hidden="true"
            className="absolute top-1/2 left-0 h-[32px] rounded-full pointer-events-none z-10"
            style={{
              width: `${indicator.width}px`,
              transform: `translate3d(${indicator.left}px, -50%, 0)`,
              backgroundColor: "var(--chip-active-bg)",
              transition:
                "transform 480ms var(--ease-apple-spring), width 440ms var(--ease-apple-spring), background-color 240ms var(--ease-apple)",
            }}
          />
        )}

        {tabs.map((t) => {
          const isActive = t === active;
          return (
            <button
              key={t}
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelect(t)}
              className="min-h-[44px] inline-flex items-center shrink-0 cursor-pointer transition-transform active:scale-95"
            >
              <span
                ref={(el) => {
                  pillRefs.current[t] = el;
                }}
                className="relative h-[32px] px-3.5 rounded-full inline-flex items-center text-[13.5px] leading-[18px] whitespace-nowrap"
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full z-0"
                  style={{
                    backgroundColor:
                      !indicator.ready && isActive ? "var(--chip-active-bg)" : "var(--subtle)",
                  }}
                />
                <span
                  className="relative z-20 transition-colors duration-200"
                  style={{
                    color: isActive ? "var(--chip-active-fg)" : "var(--text-2)",
                    fontWeight: isActive ? 600 : 500,
                  }}
                >
                  {t}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export function Results({
  keyword,
  articles,
  market,
  lessons,
}: {
  keyword: string;
  articles: Article[];
  market: { items: Instrument[]; unavailable: string[] };
  lessons: { title: string; description: string; slug: string }[];
}) {
  const [tab, setTab] = useState<Tab>("全部");
  const show = (key: Tab) => tab === "全部" || tab === key;
  const groups = tabs
    .slice(2, 7)
    .map((kind) => ({ kind, items: market.items.filter((i) => i.kind === kind) }))
    .filter((g) => show(g.kind) && g.items.length);
  const macro =
    keyword &&
    tab === "全部" &&
    /黄金|离岸|人民币|国债|资金流向|净流入|估值|温度计|汇率|美元|CNH|美债|股息率/i.test(keyword);
  const news = show("新闻") && articles.length > 0;
  const courses = show("课程") && lessons.length > 0;
  const panel = "rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-1";
  const panelStyle = { boxShadow: "var(--shadow-card)" };
  const row =
    "min-h-14 flex items-center justify-between gap-3 py-2.5 px-2 -mx-2 rounded-[10px] border-t border-[var(--border)] text-sm transition-colors hover:bg-[var(--subtle)] active:opacity-75";

  return (
    <main className="app-shell page-bottom-clearance pt-4 space-y-4">
      <h1 className="anim-rise text-xl font-bold break-all">
        {keyword ? "“" + keyword + "” 的搜索结果" : "全局搜索"}
      </h1>

      <div className="anim-rise" style={{ animationDelay: "35ms" }}>
        {keyword ? (
          <SearchCategoryBar active={tab} onSelect={setTab} />
        ) : (
          <nav aria-label="热门搜索词" className="flex gap-2 flex-wrap">
            {["沪深300", "红利", "黄金", "英伟达", "ETF", "财报"].map((t) => (
              <Link
                className="min-h-[44px] inline-flex items-center rounded-full bg-[var(--subtle)] px-4 text-sm font-medium text-[var(--text-2)] transition-colors transition-transform hover:bg-[var(--subtle-focus)] active:scale-95"
                key={t}
                href={"/search?q=" + encodeURIComponent(t)}
              >
                {t}
              </Link>
            ))}
          </nav>
        )}
      </div>

      {!!market.unavailable.length && (
        <p role="status" className="anim-fade-soft text-sm text-[var(--muted)]">
          {market.unavailable.join("、")}检索暂不可用，以下为可用结果。
        </p>
      )}

      {macro && (
        <Link
          className={`${panel} interactive-card anim-rise flex items-center justify-between min-h-16 text-sm`}
          style={{ ...panelStyle, animationDelay: "60ms" }}
          href="/market#macro"
        >
          <strong>跨资产行情与指数估值</strong>
          <span className="inline-flex items-center gap-1 font-medium text-[var(--brand)]">
            查看走势
            <ChevronRightIcon size={15} />
          </span>
        </Link>
      )}

      {!groups.length && !news && !courses && !macro && (
        <p className="anim-fade-soft py-10 text-center text-sm text-[var(--muted)]">
          未找到匹配内容，试试其他名称或代码。
        </p>
      )}

      {(groups.length > 0 || courses) && (
        <div key={`${keyword}-${tab}-cards`} className="grid gap-3 md:grid-cols-2 items-start">
          {groups.map(({ kind, items }, idx) => (
            <section
              key={kind}
              className={`${panel} anim-card-swap`}
              style={{ ...panelStyle, animationDelay: `${Math.min(idx * 40, 160)}ms` }}
            >
              <h2 className="py-3 text-base font-semibold">
                {kind} · {items.length}
              </h2>
              {items.slice(0, tab === "全部" ? 4 : undefined).map((i) => {
                const href = destination(i, keyword);
                const isExternal = href.startsWith("https");
                return (
                  <Link key={i.id} prefetch={false} className={row} href={href}>
                    <span className="min-w-0 break-words">
                      <strong>{i.name}</strong>
                      <small className="block mt-1 text-[var(--muted)]">
                        {i.code} · {i.market}
                      </small>
                    </span>
                    <span className="shrink-0 inline-flex items-center gap-1 font-medium text-[var(--brand)] text-xs">
                      {i.symbol ? (
                        <>
                          查看详情
                          <svg
                            width="13"
                            height="13"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.3"
                            strokeLinecap="round"
                            aria-hidden="true"
                          >
                            <path d="M12 5v14M5 12h14" />
                          </svg>
                        </>
                      ) : isExternal ? (
                        <>
                          东财行情
                          <svg
                            width="13"
                            height="13"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M7 17 17 7" />
                            <path d="M7 7h10v10" />
                          </svg>
                        </>
                      ) : (
                        <>
                          看走势
                          <ChevronRightIcon size={14} />
                        </>
                      )}
                    </span>
                  </Link>
                );
              })}
              {tab === "全部" && items.length > 4 && (
                <button
                  type="button"
                  className="w-full min-h-11 rounded-[10px] text-sm font-medium text-[var(--brand)] cursor-pointer transition-colors hover:bg-[var(--subtle)] active:opacity-75"
                  onClick={() => setTab(kind)}
                >
                  查看全部{kind}
                </button>
              )}
            </section>
          ))}

          {courses && (
            <section
              className={`${panel} anim-card-swap`}
              style={{ ...panelStyle, animationDelay: `${Math.min(groups.length * 40, 160)}ms` }}
            >
              <h2 className="py-3 text-base font-semibold">课程 · {lessons.length}</h2>
              {lessons.map((l) => (
                <Link href={"/me/stock-basics?lesson=" + l.slug} key={l.slug} className={row}>
                  <span className="min-w-0">
                    <strong>{l.title}</strong>
                    <small className="block mt-1 text-[var(--muted)]">{l.description}</small>
                  </span>
                  <span className="shrink-0 text-[var(--muted)]">
                    <ChevronRightIcon size={15} />
                  </span>
                </Link>
              ))}
            </section>
          )}
        </div>
      )}

      {news && (
        <section className="anim-rise" style={{ animationDelay: "90ms" }}>
          <h2 className="mb-3 text-base font-semibold">新闻 · {articles.length}</h2>
          <WaterfallGrid articles={articles} animateKey={`${keyword}-${tab}`} singleColumnOnMobile />
        </section>
      )}
    </main>
  );
}
