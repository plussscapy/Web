import { Masthead } from "@/components/Masthead";
import { Ledger } from "./Ledger";
import { validSymbol } from "@/lib/instruments";

export const metadata = { title: "持仓账本 · 见势" };

export default async function LedgerPage({
  searchParams,
}: {
  searchParams: Promise<{ symbol?: string; name?: string }>;
}) {
  const { symbol, name } = await searchParams;
  const initial =
    typeof symbol === "string" && validSymbol.test(symbol) && typeof name === "string"
      ? { symbol, name: name.slice(0, 100) }
      : undefined;
  return (
    <>
      <Masthead />
      <Ledger key={initial?.symbol ?? "ledger"} initial={initial} />
    </>
  );
}
