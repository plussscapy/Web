import { instrumentPrices } from "@/lib/instrument-prices";
import { validSymbol } from "@/lib/instruments";

export async function GET(request: Request) {
  const symbols = new URL(request.url).searchParams.getAll("symbol");
  if (!symbols.length || symbols.length > 12 || symbols.some((s) => !validSymbol.test(s))) {
    return Response.json({ error: "请提供 1 至 12 个有效标的代码" }, { status: 400 });
  }
  return Response.json(await instrumentPrices(symbols), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
