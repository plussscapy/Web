import type { TrendPoint } from "./market-data";

export const US_EXTENDED_ETFS = { spx: "SPY", ixic: "ONEQ" } as const;

export type UsExtendedSymbol = (typeof US_EXTENDED_ETFS)[keyof typeof US_EXTENDED_ETFS];

export function getUsExtendedSymbol(boardId: string): UsExtendedSymbol | undefined {
  if (boardId === "spx" || boardId === "ixic") return US_EXTENDED_ETFS[boardId];
}

export interface UsExtendedSession {
  date?: string;
  hours: string;
  points: TrendPoint[];
}

export interface UsExtendedMarket {
  symbol: UsExtendedSymbol;
  source: "Yahoo Finance";
  timeZoneLabel: "美东时间";
  sessions: Record<"pre" | "post", UsExtendedSession>;
}
