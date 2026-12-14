import type { Article, ArticleCover } from "@/lib/types";

const SOURCE_COLORS: Readonly<Record<string, string>> = {
  cninfo: "#17667D",
  "sse-szse": "#30468F",
  "pboc-mof": "#9D4725",
  hkexnews: "#23665D",
  "sec-edgar": "#314560",
  "fed-rss": "#3E6244",
  "ir-official": "#683D8A",
  cls: "#8E303A",
  wallstreetcn: "#2257A3",
  stcn: "#835617",
  yicai: "#5B3F87",
  caixin: "#923E68",
  gelonghui: "#A43249",
  "cicc-research": "#675223",
};

const SOURCE_PALETTE = Object.values(SOURCE_COLORS);

export function getFocusCover(article: Article): ArticleCover {
  const name = article.source.trim() || "来源未标注";
  const sourceKey = article.sourceId || name;
  const colorIndex = Array.from(sourceKey).reduce(
    (index, char) => (index * 31 + char.charCodeAt(0)) % SOURCE_PALETTE.length,
    0,
  );

  return {
    ...(article.cover ?? {
      aspect: "16/10",
      tone: "indigo",
      label: article.channel,
      tag: article.channel,
      pattern: "grid",
    }),
    sourceCover: {
      name,
      color: Object.prototype.hasOwnProperty.call(SOURCE_COLORS, sourceKey) ? SOURCE_COLORS[sourceKey] : SOURCE_PALETTE[colorIndex],
    },
  };
}

export function withNewsCover(article: Article): Article {
  if (article.isLead || article.isSecondaryFocus) {
    return { ...article, cover: getFocusCover(article) };
  }

  return article.cover?.imageUrl ? article : { ...article, cover: undefined };
}
