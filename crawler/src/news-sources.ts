import { FEED_SOURCES, type FeedSource } from "./feed-sources.js";
import {
  createIngestArticle,
  decodeHtmlEntities,
  extractHtmlParagraphs,
  normalizeWhitespace,
  parseRssOrAtom,
  stripHtml,
  toBeijingIso,
  type RawFeedItem,
} from "./rules.js";
import type { ArticleChannel, IngestArticle, SourceFetchResult } from "./types.js";

const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const SEC_UA = "StockNewsAggregator/1.0 (contact@stock-news.dev)";

async function fetchJson<T>(
  url: string,
  init?: RequestInit,
  timeoutMs = 8_000
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "User-Agent": BROWSER_UA,
      Accept: "application/json, text/plain, */*",
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${url}`);
  }
  return (await res.json()) as T;
}

async function fetchText(
  url: string,
  headers?: Record<string, string>,
  timeoutMs = 8_000
): Promise<string> {
  const res = await fetch(url, {
    headers: {
      "User-Agent": BROWSER_UA,
      Accept: "text/html, application/xml, text/xml, application/rss+xml, text/plain, */*",
      ...(headers ?? {}),
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${url}`);
  }
  return await res.text();
}

/**
 * 拉取华尔街见闻完整正文（开放详情 API）
 */
export async function fetchWallstreetcnFullParagraphs(articleId: string | number): Promise<string[]> {
  try {
    const det = await fetchJson<{ data?: { content?: string; content_short?: string } }>(
      `https://api-one-wscn.awtmt.com/apiv1/content/articles/${articleId}?extract=0`,
      undefined,
      6_500
    );
    const html = det.data?.content || "";
    if (!html) return [];
    return extractHtmlParagraphs(html, 60);
  } catch {
    return [];
  }
}

/**
 * 拉取第一财经文章页完整正文（#multi-text 正文容器）
 */
async function fetchYicaiArticle(url: string): Promise<{
  paragraphs: string[];
  publishedAt?: string;
}> {
  try {
    const html = await fetchText(url, { Referer: "https://www.yicai.com/" }, 6_500);
    const publishedAt = [...html.matchAll(/<meta\b[^>]*>/gi)]
      .find(([tag]) => /\b(?:name|property)\s*=\s*["']article:published_time["']/i.test(tag))
      ?.[0].match(/\bcontent\s*=\s*["']([^"']+)["']/i)?.[1]
      ?? html.match(/"datePublished"\s*:\s*"([^"]+)"/i)?.[1];
    const sourceTime = publishedAt && toBeijingIso(decodeHtmlEntities(publishedAt));
    const startIdx = html.indexOf('id="multi-text"');
    if (startIdx < 0) return { paragraphs: [], publishedAt: sourceTime };
    const afterStart = html.slice(startIdx);
    // 截断到正文容器结束前的版权/作者区域
    const cutMarkers = ['class="m-statement"', 'class="m-copyright"', 'class="m-author"', 'class="m-tag"'];
    let endIdx = Math.min(afterStart.length, 30_000);
    for (const marker of cutMarkers) {
      const idx = afterStart.indexOf(marker);
      if (idx > 0 && idx < endIdx) endIdx = idx;
    }
    return {
      paragraphs: extractHtmlParagraphs(afterStart.slice(0, endIdx), 60),
      publishedAt: sourceTime,
    };
  } catch {
    return { paragraphs: [] };
  }
}

/**
 * 1. 华尔街见闻 · 全球要闻完整全文 + 实时快讯（带真实新闻配图与完整正文）
 */
async function fetchWallstreetcn(): Promise<IngestArticle[]> {
  interface WscnFlowItem {
    resource?: {
      id?: number;
      title?: string;
      content_short?: string;
      display_time?: number;
      uri?: string;
      image?: { uri?: string };
    };
  }
  interface WscnFlowResp {
    data?: { items?: WscnFlowItem[] };
  }
  interface WscnLive {
    id: number;
    title?: string;
    content_text?: string;
    content?: string;
    display_time?: number;
    uri?: string;
    score?: number;
  }
  interface WscnLivesResp {
    data?: { items?: WscnLive[] };
  }

  const [flow, lives] = await Promise.all([
    fetchJson<WscnFlowResp>(
      "https://api-one-wscn.awtmt.com/apiv1/content/information-flow?channel=global&accept=article&limit=12"
    ),
    fetchJson<WscnLivesResp>(
      "https://api-one-wscn.awtmt.com/apiv1/content/lives?channel=global-channel&limit=10"
    ).catch(() => ({ data: { items: [] } })),
  ]);

  const flowResources = (flow.data?.items ?? [])
    .map((i) => i.resource)
    .filter((r): r is NonNullable<WscnFlowItem["resource"]> => Boolean(r?.id && r?.title));

  // 并发抓取前 10 篇最新要闻的完整原文正文（控制子请求数）
  const detailMap = new Map<number, string[]>();
  const detailResults = await Promise.allSettled(
    flowResources.slice(0, 10).map(async (r) => ({
      id: r.id!,
      paragraphs: await fetchWallstreetcnFullParagraphs(r.id!),
    }))
  );
  for (const res of detailResults) {
    if (res.status === "fulfilled" && res.value.paragraphs.length > 0) {
      detailMap.set(res.value.id, res.value.paragraphs);
    }
  }

  const results: IngestArticle[] = [];

  for (const r of flowResources) {
    const title = normalizeWhitespace(r.title || "");
    if (title.length < 6) continue;
    const url = r.uri || `https://wallstreetcn.com/articles/${r.id}`;
    const imgUrl = r.image?.uri?.startsWith("http") ? r.image.uri : undefined;
    const fullParagraphs = r.id ? detailMap.get(r.id) : undefined;

    results.push(
      await createIngestArticle({
        sourceId: "wallstreetcn",
        sourceName: "华尔街见闻",
        sourceTier: "media",
        defaultChannel: "美股",
        uniqueKey: `art-${r.id}`,
        rawTitle: title,
        rawBody: stripHtml(r.content_short || title),
        fullParagraphs,
        sourceUrl: url,
        publishedAt: r.display_time ? r.display_time * 1000 : undefined,
        filingTypeHint: "深度要闻",
        coverImageUrl: imgUrl,
      })
    );
  }

  for (const item of lives.data?.items ?? []) {
    const body = stripHtml(item.content_text || item.content || "");
    if (!body || body.length < 16) continue;
    let title = normalizeWhitespace(item.title || "");
    if (!title) {
      const bracket = body.match(/^【([^】]{4,80})】/);
      title = bracket ? bracket[1].trim() : body.split(/[。！？\n]/)[0].slice(0, 64);
    }
    if (title.length < 8) continue;
    const url = item.uri || `https://wallstreetcn.com/livenews/${item.id}`;
    results.push(
      await createIngestArticle({
        sourceId: "wallstreetcn",
        sourceName: "华尔街见闻",
        sourceTier: "media",
        defaultChannel: "美股",
        uniqueKey: `live-${item.id}`,
        rawTitle: title,
        rawBody: body,
        sourceUrl: url,
        publishedAt: item.display_time ? item.display_time * 1000 : undefined,
        filingTypeHint: "全球快讯",
        importanceScore: (item.score ?? 1) >= 2 ? 2 : 1,
      })
    );
  }

  return results;
}

/**
 * 2. 第一财经 · 最新财经报道完整全文（带真实配图与完整正文）
 */
async function fetchYicai(): Promise<IngestArticle[]> {
  interface YicaiItem {
    NewsID?: number;
    NewsTitle?: string;
    NewsNotes?: string;
    CreateDate?: string;
    url?: string;
    originPic?: string;
    NewsPic?: string;
    ChannelName?: string;
  }

  const items = await fetchJson<YicaiItem[]>(
    "https://www.yicai.com/api/ajax/getlatest?page=1&pagesize=14",
    { headers: { Referer: "https://www.yicai.com/" } }
  );
  if (!Array.isArray(items)) return [];

  const validItems = items
    .map((item) => {
      const title = normalizeWhitespace(item.NewsTitle || "");
      const url = item.url?.startsWith("http")
        ? item.url
        : item.url
          ? `https://www.yicai.com${item.url.startsWith("/") ? "" : "/"}${item.url}`
          : "https://www.yicai.com";
      return { item, title, url };
    })
    .filter((x) => x.title.length >= 8);

  // 并发拉取前 8 篇 /news/ 详情页的完整正文
  const detailMap = new Map<string, Awaited<ReturnType<typeof fetchYicaiArticle>>>();
  const detailTargets = validItems.filter((x) => x.url.includes("/news/")).slice(0, 8);
  const detailSettled = await Promise.allSettled(
    detailTargets.map(async (t) => ({
      url: t.url,
      article: await fetchYicaiArticle(t.url),
    }))
  );
  for (const r of detailSettled) {
    if (r.status === "fulfilled") {
      detailMap.set(r.value.url, r.value.article);
    }
  }

  const results: IngestArticle[] = [];
  for (const { item, title, url } of validItems) {

    const rawPic = item.originPic || item.NewsPic;
    const defaultChannel: ArticleChannel =
      item.ChannelName && /宏观|政策|经济/.test(item.ChannelName) ? "宏观政策" : "A股";

    results.push(
      await createIngestArticle({
        sourceId: "yicai",
        sourceName: "第一财经",
        sourceTier: "media",
        defaultChannel,
        uniqueKey: String(item.NewsID || url),
        rawTitle: title,
        rawBody: stripHtml(item.NewsNotes || title),
        fullParagraphs: detailMap.get(url)?.paragraphs,
        sourceUrl: url,
        publishedAt: detailMap.get(url)?.publishedAt || item.CreateDate,
        filingTypeHint: item.ChannelName || "财经报道",
        coverImageUrl: rawPic,
      })
    );
  }
  return results;
}

/**
 * 3. 格隆汇 · 港美股实时快讯
 */
async function fetchGelonghui(): Promise<IngestArticle[]> {
  interface GlhItem {
    id: number;
    title?: string;
    content?: string;
    createTimestamp?: number;
    route?: string;
    level?: number;
  }
  interface GlhResp {
    result?: GlhItem[];
  }

  const data = await fetchJson<GlhResp>(
    "https://www.gelonghui.com/api/live-channels/all/lives/v4?limit=15",
    { headers: { Referer: "https://www.gelonghui.com/live" } }
  );
  const results: IngestArticle[] = [];

  for (const item of data.result ?? []) {
    const body = stripHtml(item.content || "");
    if (!body || body.length < 14) continue;

    let title = normalizeWhitespace(item.title || "");
    if (!title) {
      const bracket = body.match(/^【([^】]{4,80})】/);
      title = bracket ? bracket[1].trim() : body.split(/[。！？\n]/)[0].slice(0, 64);
    }
    if (title.length < 6) continue;

    const url = item.route?.startsWith("http")
      ? item.route
      : `https://www.gelonghui.com/live/${item.id}`;
    const publishedAt = item.createTimestamp ? item.createTimestamp * 1000 : undefined;

    results.push(
      await createIngestArticle({
        sourceId: "gelonghui",
        sourceName: "格隆汇",
        sourceTier: "media",
        defaultChannel: "港股",
        uniqueKey: String(item.id || url),
        rawTitle: title,
        rawBody: body,
        sourceUrl: url,
        publishedAt,
        filingTypeHint: "港美股快讯",
        importanceScore: (item.level ?? 0) >= 2 ? 2 : 1,
      })
    );
  }
  return results;
}

/**
 * 4. 港交所披露易 HKEXnews · 官方最新上市公司公告 JSON
 */
async function fetchHkexnews(): Promise<IngestArticle[]> {
  interface HkexItem {
    newsId?: number | string;
    title?: string;
    relTime?: string;
    webPath?: string;
    stock?: Array<{ sc?: string; sn?: string }>;
    lTxt?: string;
  }
  interface HkexResp {
    newsInfoLst?: HkexItem[];
  }

  const data = await fetchJson<HkexResp | HkexItem[]>(
    "https://www1.hkexnews.hk/ncms/json/eds/lcisehk1relsdc_1.json",
    { headers: { Referer: "https://www1.hkexnews.hk/" } }
  );
  const items = Array.isArray(data) ? data : (data.newsInfoLst ?? []);

  const results: IngestArticle[] = [];
  for (const item of items.slice(0, 14)) {
    const rawTitle = normalizeWhitespace(item.title || "");
    if (!rawTitle) continue;
    const stock = item.stock?.[0];
    const stockPrefix = stock?.sn ? `${stock.sn}${stock.sc ? `(${stock.sc})` : ""}：` : "";
    const fullTitle = `${stockPrefix}${rawTitle}`;
    const webPath = item.webPath || "";
    const url = webPath.startsWith("http")
      ? webPath
      : webPath
        ? `https://www1.hkexnews.hk${webPath.startsWith("/") ? "" : "/"}${webPath}`
        : "https://www1.hkexnews.hk";

    let publishedAt: number | undefined;
    if (item.relTime) {
      const m = item.relTime.match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})/);
      if (m) {
        publishedAt = Date.parse(`${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}:00+08:00`);
      }
    }

    const body = `${stockPrefix}通过港交所披露易发布官方公告《${rawTitle}》。${item.lTxt ? `披露分类：${normalizeWhitespace(item.lTxt)}。` : ""}投资者可点击原文链接查阅完整 PDF 文件。`;

    results.push(
      await createIngestArticle({
        sourceId: "hkexnews",
        sourceName: "港交所披露易",
        sourceTier: "primary",
        defaultChannel: "港股",
        uniqueKey: String(item.newsId || url),
        rawTitle: fullTitle,
        rawSubtitle: item.lTxt ? normalizeWhitespace(item.lTxt) : undefined,
        rawBody: body,
        sourceUrl: url,
        publishedAt,
        filingTypeHint: "港交所法定披露",
      })
    );
  }
  return results;
}

/**
 * 5. 巨潮资讯 CNINFO · A 股法定重大公告与财报披露接口
 */
async function fetchCninfo(): Promise<IngestArticle[]> {
  interface CninfoItem {
    announcementId?: string;
    secCode?: string;
    secName?: string;
    announcementTitle?: string;
    announcementTime?: number;
    adjunctUrl?: string;
  }
  interface CninfoResp {
    announcements?: CninfoItem[];
  }

  const form = new URLSearchParams({
    pageNum: "1",
    pageSize: "12",
    column: "szse",
    tabName: "fulltext",
    plate: "",
    stock: "",
    searchkey: "",
    secid: "",
    category: "category_yjyg_szsh;category_ndbg_szsh;category_sjdbg_szsh;category_zdsx_szsh",
    trade: "",
    seDate: "",
    sortName: "",
    sortType: "",
    isHLtitle: "false",
  });

  const data = await fetchJson<CninfoResp>(
    "https://www.cninfo.com.cn/new/hisAnnouncement/query",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        Origin: "https://www.cninfo.com.cn",
        Referer: "https://www.cninfo.com.cn/new/commonUrl/pageOfSearch?url=disclosure/list/search",
      },
      body: form.toString(),
    }
  );

  const results: IngestArticle[] = [];
  for (const item of data.announcements ?? []) {
    const cleanTitle = normalizeWhitespace(item.announcementTitle || "");
    if (!cleanTitle) continue;
    const prefix = item.secName ? `${item.secName}(${item.secCode ?? ""})：` : "";
    const fullTitle = `${prefix}${cleanTitle}`;
    const url = item.adjunctUrl
      ? `https://static.cninfo.com.cn/${item.adjunctUrl.replace(/^\/+/, "")}`
      : "https://www.cninfo.com.cn";

    const body = `证监会指定披露平台巨潮资讯（CNINFO）发布 ${item.secName ?? "上市公司"} 法定公告《${cleanTitle}》。点击下方“查看原文”可直达官方 PDF 公告文件核对财务及事件明细。`;

    results.push(
      await createIngestArticle({
        sourceId: "cninfo",
        sourceName: "巨潮资讯 CNINFO",
        sourceTier: "primary",
        defaultChannel: "A股",
        uniqueKey: item.announcementId || url,
        rawTitle: fullTitle,
        rawBody: body,
        sourceUrl: url,
        publishedAt: item.announcementTime,
        filingTypeHint: "A股法定公告",
      })
    );
  }
  return results;
}

/**
 * 6. 美联储 Fed · 官方新闻稿 RSS
 */
async function fetchFedRss(): Promise<IngestArticle[]> {
  const xml = await fetchText("https://www.federalreserve.gov/feeds/press_all.xml");
  const results: IngestArticle[] = [];

  for (const item of parseRssOrAtom(xml, 8)) {
    const title = `[美联储官方] ${item.title}`;
    const body = item.description
      ? `${item.description}（来源：美国联邦储备委员会官方新闻稿 RSS）`
      : `美国联邦储备委员会（Federal Reserve）发布官方声明：${item.title}。`;

    results.push(
      await createIngestArticle({
        sourceId: "fed-rss",
        sourceName: "美联储 Fed",
        sourceTier: "primary",
        defaultChannel: "宏观政策",
        uniqueKey: item.guid || item.link,
        rawTitle: title,
        rawBody: body,
        sourceUrl: item.link,
        publishedAt: item.pubDate,
        filingTypeHint: "美联储官方发布",
      })
    );
  }
  return results;
}

/**
 * 7. SEC EDGAR · 美国证监会官方开放 Atom 接口（最新 8-K 重大事件披露）
 */
async function fetchSecEdgar(): Promise<IngestArticle[]> {
  const xml = await fetchText(
    "https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&CIK=&type=8-K&company=&dateb=&owner=include&start=0&count=10&output=atom",
    {
      "User-Agent": SEC_UA,
      Accept: "application/atom+xml, application/xml, text/xml",
    }
  );
  const results: IngestArticle[] = [];

  for (const item of parseRssOrAtom(xml, 8)) {
    const title = `[SEC 8-K] ${item.title.replace(/^8-K\s*-\s*/i, "")}`;
    const body = item.description
      ? `${item.description}（来源：美国证监会 SEC EDGAR 公开披露系统）`
      : `美国证监会 SEC EDGAR 披露最新 Form 8-K 重大事项公告：${item.title}。`;

    results.push(
      await createIngestArticle({
        sourceId: "sec-edgar",
        sourceName: "SEC EDGAR",
        sourceTier: "primary",
        defaultChannel: "美股",
        uniqueKey: item.guid || item.link,
        rawTitle: title,
        rawBody: body,
        sourceUrl: item.link,
        // SEC 最新披露 Atom 用条目的 updated 字段发布披露事件时间。
        publishedAt: item.pubDate || item.updated,
        filingTypeHint: "8-K 重大事件",
      })
    );
  }
  return results;
}

const MARKET_POST = /\b(stocks?|invest(?:or|ing|ments?)?|markets?|trading|inflation|fed(?:eral reserve)?|rates?|prices?|housing|jobs?|employment|econom(?:y|ics?|ists?)|gdp|earnings|recession|bonds?|valuations?|yield|finance|debt|tariffs?|interest|economic|productivity)\b|股市|财经|经济|美联储|估值/i;
const FEED_RETENTION_MS = 30 * 24 * 60 * 60_000;

function getFeedLink(link: string, source: FeedSource): URL | null {
  try {
    const url = new URL(link, source.homepageUrl);
    const expectedHost = new URL(source.homepageUrl).hostname.replace(/^www\./, "");
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return null;
    if (url.hostname !== expectedHost && !url.hostname.endsWith("." + expectedHost)) return null;
    if (source.social && !/^\/profile\/[^/]+\/post\/[^/]+$/.test(url.pathname)) return null;
    url.protocol = "https:";
    return url;
  } catch {
    return null;
  }
}

async function fetchSinaRoll(source: FeedSource): Promise<RawFeedItem[]> {
  const { result } = await fetchJson<{
    result?: {
      status?: { code?: number };
      data?: Array<{
        title?: string;
        url?: string;
        ctime?: string | number;
        intro?: string;
        summary?: string;
      }>;
    };
  }>(source.feedUrl, { headers: { Referer: source.homepageUrl } });
  if (result?.status?.code !== 0 || !Array.isArray(result.data)) {
    throw new Error("Unexpected Sina Finance response");
  }
  return result.data.flatMap((item) => {
    const timestamp = Number(item.ctime) * 1000;
    const pubDate = toBeijingIso(timestamp);
    if (!item.title || !item.url || !pubDate) return [];
    return [{ title: item.title, link: item.url, description: item.intro || item.summary || "", pubDate, guid: "" }];
  });
}

async function readSupplementalFeed(source: FeedSource): Promise<RawFeedItem[]> {
  if (source.format === "sina-roll") return fetchSinaRoll(source);
  const xml = await fetchText(source.feedUrl, { Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" });
  if (!/<(?:rss|feed|rdf:RDF)\b/i.test(xml)) throw new Error("Invalid RSS or Atom response");
  return parseRssOrAtom(xml, 30, source.social === true);
}

export async function fetchSupplementalFeed(source: FeedSource): Promise<IngestArticle[]> {
  const articles: IngestArticle[] = [];
  const oldest = Date.now() - FEED_RETENTION_MS;
  for (const item of await readSupplementalFeed(source)) {
    const publishedAt = toBeijingIso(item.pubDate || item.updated);
    const link = getFeedLink(item.link, source);
    if (!link || !publishedAt || Date.parse(publishedAt) < oldest) continue;

    const description = normalizeWhitespace(item.description);
    if (source.social && !MARKET_POST.test(item.title + " " + description)) continue;

    const title = item.title || (description.length > 96 ? description.slice(0, 96).trimEnd() + "…" : description);
    const personal = source.publicationType === "personal";
    const maxExcerpt = personal ? 120 : 200;
    const teaser = description.length > maxExcerpt ? description.slice(0, maxExcerpt).trimEnd() + "…" : description;
    const article = await createIngestArticle({
      sourceId: source.id,
      sourceName: source.name,
      sourceTier: source.tier,
      defaultChannel: source.market,
      uniqueKey: item.guid || link.href,
      rawTitle: title,
      rawBody: teaser || title,
      sourceUrl: link.href,
      publishedAt,
    });
    if (personal) {
      article.sentiment = undefined;
      article.filingType = undefined;
      article.excerpt = teaser || title;
      article.keyPoints = [];
      article.paragraphs = !source.social && teaser && teaser !== title ? [teaser] : [];
      article.readTime = "原文阅读";
    }
    articles.push(article);
    if (articles.length >= 8) break;
  }
  return articles;
}

const NEWS_ADAPTERS: Array<{
  sourceId: string;
  fetcher: () => Promise<IngestArticle[]>;
}> = [
  { sourceId: "wallstreetcn", fetcher: fetchWallstreetcn },
  { sourceId: "yicai", fetcher: fetchYicai },
  { sourceId: "gelonghui", fetcher: fetchGelonghui },
  { sourceId: "hkexnews", fetcher: fetchHkexnews },
  { sourceId: "cninfo", fetcher: fetchCninfo },
  { sourceId: "fed-rss", fetcher: fetchFedRss },
  { sourceId: "sec-edgar", fetcher: fetchSecEdgar },
];

export async function fetchAllNewsSources(includeSupplementalFeeds = true): Promise<SourceFetchResult[]> {
  const adapters = includeSupplementalFeeds
    ? [...NEWS_ADAPTERS, ...FEED_SOURCES.map(source => ({
      sourceId: source.id,
      fetcher: () => fetchSupplementalFeed(source),
    }))]
    : NEWS_ADAPTERS;

  return Promise.all(
    adapters.map(async ({ sourceId, fetcher }): Promise<SourceFetchResult> => {
      const t0 = Date.now();
      try {
        const articles = await fetcher();
        return { sourceId, articles, durationMs: Date.now() - t0 };
      } catch (err) {
        return {
          sourceId,
          articles: [],
          durationMs: Date.now() - t0,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    })
  );
}
