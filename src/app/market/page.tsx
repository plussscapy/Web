import type { Metadata } from "next";
import React from "react";
import { MarketTrendView } from "@/components/MarketTrendView";
import { Masthead } from "@/components/Masthead";
import { fetchLiveMarketData } from "@/lib/db/market-store";
import { SITE_CONFIG } from "@/lib/site-config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `大盘走势 · ${SITE_CONFIG.name} ${SITE_CONFIG.englishName}`,
  description: "追踪 A 股、港股与美股主要宽基指数走势、成交量能与盘面宽度。",
};

export default async function MarketPage() {
  const initialMarket = await fetchLiveMarketData();

  return (
    <>
      <Masthead />
      <MarketTrendView initialMarket={initialMarket} />
    </>
  );
}
