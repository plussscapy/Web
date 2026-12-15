import { notFound, redirect } from "next/navigation";
import { instrumentPath, normalizeSymbol } from "@/lib/instruments";
import { detailRange, loadInstrumentDetail } from "@/lib/instrument-detail";
import { InstrumentView } from "./InstrumentView";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ symbol: string }>;
  searchParams: Promise<{ name?: string | string[]; back?: string | string[] }>;
};

export async function generateMetadata({ params }: Pick<Props, "params">) {
  const symbol = normalizeSymbol((await params).symbol);
  return { title: symbol ? `${symbol} · 标的详情 · 见势` : "标的详情 · 见势" };
}

export default async function InstrumentPage({ params, searchParams }: Props) {
  const route = await params;
  const symbol = normalizeSymbol(route.symbol);
  if (!symbol) notFound();
  if (symbol !== route.symbol) redirect(instrumentPath(symbol));

  const [initial, search] = await Promise.all([loadInstrumentDetail(symbol, detailRange(symbol, null)!), searchParams]);
  const hint = typeof search.name === "string" ? search.name.trim().slice(0, 100) : undefined;
  const back = typeof search.back === "string" && search.back.length <= 400 &&
    /^(?:\/search\?q=[^#]*|\/ledger|\/instrument\/[a-zA-Z0-9.-]+)$/.test(search.back) ? search.back : undefined;
  return <InstrumentView key={symbol} initial={initial} hint={hint} backHref={back} />;
}
