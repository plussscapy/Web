import {
  extractArticleEntities, inferInstrumentThemesAndMarkets, MARKET_LABELS, THEME_LABELS,
} from "../../crawler/src/entity-extractor";
import { fetchArticleSummaries } from "./db/articles-store";
import { d1Query, isD1Configured } from "./db/d1-client";
import { fundCode, loadFundDisclosuresBatch } from "./db/fund-disclosures-store";
import type { Disclosure } from "./fund-disclosure";
import { currencyFor, validSymbol } from "./instruments";
import { getAllArticles } from "./news-repository";
import type {
  CurrencyDiagnosis, PenetratedConstituent, PenetrationSource, PortfolioFeedHoldingInput as Holding,
  PortfolioFeedItem, PortfolioFeedRequest, PortfolioFeedResponse, PortfolioNewsReason,
} from "./portfolio-types";

type Input = Required<Pick<PortfolioFeedRequest, "holdings" | "watchlist" | "limit">> & Pick<PortfolioFeedRequest, "includeDiagnosis">;
type Disclosures = Map<string, Disclosure>;
const categoryLabels = { stock: "股票", etf: "ETF", fund: "场外基金" } as const;

function category(h: Holding) {
  if (h.symbol.startsWith("fund")) return "fund";
  if (fundCode(h.symbol, h.kind) || /^ETF$/i.test(h.kind ?? "")) return "etf";
  return "stock";
}

function diagnose(holdings: Holding[], disclosures: Disclosures): CurrencyDiagnosis[] {
  const groups = new Map<CurrencyDiagnosis["currency"], Holding[]>();
  for (const h of holdings) {
    const currency = h.currency ?? currencyFor(h.symbol);
    const group = groups.get(currency) ?? [];
    group.push(h);
    groups.set(currency, group);
  }
  return [...groups].map(([currency, group]) => {
    const valued = group.filter(h => h.value && h.value > 0);
    const totalValue = valued.reduce((sum, h) => sum + h.value!, 0);
    const funds = group.filter(h => category(h) !== "stock");
    const reports = funds.flatMap(h => disclosures.get(h.symbol) ?? []);
    const categories = (Object.keys(categoryLabels) as (keyof typeof categoryLabels)[]).map(key => {
      const value = valued.reduce((sum, h) => sum + (category(h) === key ? h.value! : 0), 0);
      return { key, label: categoryLabels[key], value, pct: totalValue ? value / totalValue * 100 : 0 };
    });
    const merged = new Map<string, PenetratedConstituent>();
    function add(key: string, symbol: string | undefined, code: string, name: string, source: PenetrationSource) {
      const entry: PenetratedConstituent = merged.get(key) ?? { symbol, code, name, weightPct: 0, sources: [] };
      if (entry.sources.some(s => s.holdingSymbol === source.holdingSymbol)) return;
      entry.sources.push(source);
      if (source.portfolioWeightPct !== undefined) entry.weightPct += source.portfolioWeightPct;
      merged.set(key, entry);
    }
    // A missing quote precludes weighting but does not erase a disclosed overlap.
    for (const h of group) {
      const base = { holdingSymbol: h.symbol, holdingName: h.name || h.symbol };
      const pct = h.value && h.value > 0 ? h.value / totalValue * 100 : undefined;
      if (category(h) === "stock") {
        add(h.symbol, h.symbol, h.symbol.slice(2), base.holdingName, { ...base, kind: "direct", portfolioWeightPct: pct });
        continue;
      }
      const report = disclosures.get(h.symbol);
      if (!report) continue;
      for (const stock of report.holdings) {
        if (stock.weight != null && (stock.weight <= 0 || stock.weight > 100)) continue;
        // Preserve exchange identity for positions without a supported instrument symbol.
        const key = stock.symbol || stock.id || stock.code;
        add(key, stock.symbol, stock.code, stock.name, {
          ...base, kind: "fund",
          portfolioWeightPct: pct !== undefined && stock.weight != null ? pct * stock.weight / 100 : undefined,
          fundWeightPct: stock.weight, reportDate: report.date,
        });
      }
    }
    const constituents = [...merged.values()].sort((a, b) => b.weightPct - a.weightPct || a.code.localeCompare(b.code));
    return {
      currency, totalValue, holdingCount: group.length, valuedHoldingCount: valued.length,
      fundCount: funds.length, disclosedFundCount: reports.length,
      disclosureDates: [...new Set(reports.map(r => r.date))].sort().reverse(),
      categories, topConstituents: constituents.filter(c => c.weightPct > 0).slice(0, 10),
      overlappingCount: constituents.filter(c => c.sources.length >= 2).length,
    };
  });
}

type Candidate = { id: string; publishedAt: string; keys: string };
const day = 86400000;

async function candidates(keys: string[], now: number, limit: number) {
  const start = new Date(now - 14 * day).toISOString();
  const end = new Date(now).toISOString();
  const windowSql = "julianday(published_at) BETWEEN julianday(?) AND julianday(?)";
  if (isD1Configured()) {
    try {
      // Keep only compact IDs and matching keys until ranking and per-holding alerts are complete.
      // json_each avoids a bind for each of up to 600 constituent symbols.
      const rows = await d1Query<Candidate>(
        `WITH hits AS (
          SELECT a.id, a.published_at AS publishedAt, group_concat(e.entity_key) AS keys,
                 max(e.entity_type = 'symbol') AS specific
          FROM article_entities e INDEXED BY idx_article_entities_key
          CROSS JOIN articles a ON a.id = e.article_id
          WHERE e.entity_key IN (SELECT value FROM json_each(?)) AND ${windowSql}
            AND (e.entity_type = 'symbol' OR a.source_tier = 'primary' OR a.is_lead = 1 OR a.is_secondary_focus = 1)
          GROUP BY a.id
        )
        SELECT * FROM hits WHERE specific = 1
        UNION ALL SELECT * FROM (
          SELECT * FROM hits WHERE specific = 0 ORDER BY julianday(publishedAt) DESC, id DESC LIMIT ?
        )`, [JSON.stringify(keys), start, end, limit],
      );
      if (rows.length || (await d1Query("SELECT 1 FROM article_entities LIMIT 1")).length) {
        return { rows, usedEntityIndex: true };
      }
    } catch (error) {
      if (!String(error).includes("article_entities")) throw error;
    }
  }

  const recent = isD1Configured() ? await d1Query<{
    id: string; publishedAt: string; title: string; subtitle: string; excerpt: string; channel: string;
    filingType: string; sourceId: string; sourceTier: string; isLead: number; isSecondaryFocus: number;
  }>(`SELECT id, published_at AS publishedAt, title, subtitle, excerpt, channel, filing_type AS filingType,
             source_id AS sourceId, source_tier AS sourceTier, is_lead AS isLead, is_secondary_focus AS isSecondaryFocus
      FROM articles WHERE ${windowSql}`, [start, end]) : getAllArticles();
  const wanted = new Set(keys);
  const rows: Candidate[] = [];
  for (const article of recent) {
    const { id, publishedAt } = article;
    if (!publishedAt || !(Date.parse(publishedAt) >= now - 14 * day && Date.parse(publishedAt) <= now)) continue;
    const focus = article.sourceTier === "primary" || Number(article.isLead) === 1 || Number(article.isSecondaryFocus) === 1;
    const matches = extractArticleEntities(article).filter(e => wanted.has(e.entityKey) && (e.entityType === "symbol" || focus));
    if (matches.length) rows.push({ id, publishedAt, keys: matches.map(e => e.entityKey).join(",") });
  }
  return { rows, usedEntityIndex: false };
}

function priority(reason: PortfolioNewsReason): PortfolioFeedItem["tier"] {
  if (reason.level === "direct") return reason.isHeld ? 1 : 3;
  return reason.level === "constituent" ? 2 : 4;
}

function weight(reason: PortfolioNewsReason) {
  return reason.level === "constituent" ? reason.weight ?? 0 : 0;
}

export async function loadPortfolioFeed(input: Input): Promise<PortfolioFeedResponse> {
  const { holdings, watchlist, limit } = input;
  const codes = new Map(holdings.map(h => [h.symbol, fundCode(h.symbol, h.kind)]));
  const byCode = await loadFundDisclosuresBatch([...codes.values()].flatMap(code => code ?? []));
  const disclosures: Disclosures = new Map();
  const reasons = new Map<string, PortfolioNewsReason[]>();
  const expanded = new Set<string>();
  function link(key: string, reason: PortfolioNewsReason) {
    const list = reasons.get(key) ?? [];
    list.push(reason);
    reasons.set(key, list);
  }
  for (const h of [...holdings, ...watchlist]) {
    const { symbol } = h;
    const holdingName = h.name || symbol;
    link(symbol, { level: "direct", holdingName, symbol, isHeld: codes.has(symbol) });
    const { themes, markets } = inferInstrumentThemesAndMarkets(h);
    for (const key of [...themes, ...markets]) {
      if (!reasons.has(key)) link(key, { level: "theme", key, label: THEME_LABELS[key] ?? MARKET_LABELS[key] });
    }
    const report = byCode.get(codes.get(symbol) ?? "");
    if (!report) continue;
    disclosures.set(symbol, report);
    const seen = new Set<string>();
    for (const stock of report.holdings) {
      if (!stock.symbol || !validSymbol.test(stock.symbol) || seen.has(stock.symbol)) continue;
      seen.add(stock.symbol);
      expanded.add(stock.symbol);
      link(stock.symbol, {
        level: "constituent", holdingName, holdingSymbol: symbol, constituentName: stock.name,
        constituentSymbol: stock.symbol, weight: stock.weight,
      });
    }
  }
  const now = Date.now();
  const checkedAt = new Date(now).toISOString();
  const themeLimit = Math.min(8, Math.ceil(limit / 4));
  const { rows, usedEntityIndex } = reasons.size ? await candidates([...reasons.keys()], now, themeLimit)
    : { rows: [], usedEntityIndex: false };
  const ranked = rows.map(row => {
    const hits = row.keys.split(",").flatMap(key => reasons.get(key) ?? [])
      .sort((a, b) => priority(a) - priority(b) || weight(b) - weight(a));
    const tier = priority(hits[0]);
    return {
      id: row.id, time: Date.parse(row.publishedAt), tier, maxWeight: Math.max(...hits.map(weight)),
      reasons: tier === 4 ? hits : hits.filter(r => r.level !== "theme"),
    };
  }).sort((a, b) => a.tier - b.tier || (a.tier === 2 ? b.maxWeight - a.maxWeight : 0) ||
    b.time - a.time || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
  const firstTheme = ranked.findIndex(item => item.tier === 4);
  const selected = ranked.slice(0, firstTheme === -1 ? limit : Math.min(limit, firstTheme + themeLimit));

  // A story may be direct for one holding and indirect for another. Rank alerts per holding.
  const alerts = new Map<string, { id: string; reason: PortfolioNewsReason; time: number }[]>();
  for (const { id, reasons, time } of ranked) {
    if (time < now - 2 * day) continue;
    for (const reason of reasons) {
      if (reason.level === "theme" || (reason.level === "direct" && !reason.isHeld)) continue;
      const key = reason.level === "direct" ? reason.symbol : reason.holdingSymbol;
      const list = alerts.get(key) ?? [];
      if (list.some(item => item.id === id)) continue;
      list.push({ id, reason, time });
      list.sort((a, b) => priority(a.reason) - priority(b.reason) || weight(b.reason) - weight(a.reason) ||
        b.time - a.time || (a.id < b.id ? 1 : -1));
      alerts.set(key, list.slice(0, 2));
    }
  }
  const ids = [...new Set([...selected.map(item => item.id), ...[...alerts.values()].flat().map(a => a.id)])];
  const articles = new Map<string, PortfolioFeedItem["article"]>();
  for (let i = 0; i < ids.length; i += 80) {
    for (const article of await fetchArticleSummaries(ids.slice(i, i + 80))) articles.set(article.id, article);
  }
  const holdingAlerts: PortfolioFeedResponse["holdingAlerts"] = {};
  for (const [symbol, list] of alerts) {
    holdingAlerts[symbol] = list.flatMap(({ id, reason }) => {
      const article = articles.get(id);
      if (!article) return [];
      const { title, source, sourceTier, publishedAt, publishedLabel, sentiment } = article;
      return [{ id, title, source, sourceTier, publishedAt, publishedLabel, sentiment, reason }];
    });
  }
  return {
    items: selected.flatMap(({ id, reasons, tier, maxWeight }) => {
      const article = articles.get(id);
      return article ? [{ article, reasons, tier, maxWeight }] : [];
    }),
    holdingAlerts,
    diagnosis: input.includeDiagnosis ? { asOf: checkedAt, byCurrency: diagnose(holdings, disclosures) } : undefined,
    meta: {
      checkedAt, heldCount: holdings.length, watchCount: watchlist.length, expandedConstituentCount: expanded.size,
      sourceMode: isD1Configured() ? "cloudflare-d1" : "demo-fallback", usedEntityIndex,
    },
  };
}
