import "server-only";
import { NextResponse } from "next/server";

export function stockBasicsResponse(data: object, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
      "X-Robots-Tag": "noindex",
    },
  });
}

export function stockBasicsLoginRequired(error: string) {
  return stockBasicsResponse({ access: "login_required", code: "unauthenticated", error }, 401);
}

export function getStockBasicsPurchaseUrl() {
  const value = process.env.STOCK_BASICS_PURCHASE_URL?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.hostname === "example.invalid") return null;
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
