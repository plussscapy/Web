import { Masthead } from "@/components/Masthead";
import { fetchQueryArticles } from "@/lib/db/articles-store";
import { searchInstruments } from "@/lib/instruments";
import { stockBasicsLessons } from "@/lib/stock-basics/catalog";
import { Results } from "./Results";

export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { q } = await searchParams;
  const keyword = (typeof q === "string" ? q : "").trim().slice(0, 80);
  const [news, market] = await Promise.all([
    fetchQueryArticles({ q: keyword, limit: keyword ? 120 : 12 }),
    searchInstruments(keyword),
  ]);
  const lessons = stockBasicsLessons.filter(
    (l) =>
      keyword &&
      [l.title, l.description, "股票基础知识课程"].some((t) =>
        t.toLowerCase().includes(keyword.toLowerCase()),
      ),
  );
  return (
    <>
      <Masthead initialQuery={keyword} defaultExpanded />
      <Results key={keyword} keyword={keyword} articles={news.items} market={market} lessons={lessons} />
    </>
  );
}
