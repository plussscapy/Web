import { buildCoverForChannel } from "./rules.js";
import type { ArticleChannel, SourceTier } from "./types.js";

export interface EditorialCandidate {
  id: string;
  title: string;
  excerpt: string;
  channel: ArticleChannel;
  source_tier: SourceTier;
  source_url: string;
  filing_type: string | null;
  published_at: string;
  source_priority: number;
  bookmark_count: number;
  recent_readers: number;
}

export const editorialCandidatesSql = `
  WITH recent_readership AS (
    SELECT article_id, COUNT(*) AS recent_readers
    FROM user_reading_history
    WHERE viewed_at >= datetime('now', '-2 days')
    GROUP BY article_id
  )
  SELECT a.id, a.title, a.excerpt, a.channel, a.source_tier, a.source_url,
         a.filing_type, a.published_at, a.source_priority, a.bookmark_count,
         COALESCE(r.recent_readers, 0) AS recent_readers
  FROM articles a
  LEFT JOIN recent_readership r ON r.article_id = a.id
  WHERE julianday(a.published_at) BETWEEN julianday('now', '-2 days') AND julianday('now', '+10 minutes')
`;

const MAJOR_MARKET_EVENTS = [
  /(?:央行|联储|人民银行|货币政策委员会).{0,24}(?:(?:宣布|决定|实施|意外).{0,12}(?:降息|加息|降准|加准|下调|上调)|(?:降息|加息)\s*\d+(?:\.\d+)?\s*(?:基点|bps?))|(?:公布|发布).{0,8}(?:利率决议|货币政策决议)|(?:利率决议|货币政策决议).{0,8}(?:公布|发布|出炉)|FOMC Statement/i,
  /(?:关税|关税豁免|出口管制|出口禁令|制裁).{0,20}(?:宣布|通过|落地|生效|提高|下调|取消|暂停|加征)|(?:宣布|通过|落地|生效|上调|下调|取消|暂停|加征).{0,20}(?:关税|出口管制|出口禁令|制裁)/i,
  /(?:CPI|PPI|非农就业|GDP|经济增长率|通胀率).{0,20}(?:公布|录得|超预期|低于预期|高于预期|同比|环比)|(?:公布|发布).{0,12}(?:CPI|PPI|非农就业|GDP)/i,
  /(?:熔断|市场流动性危机|申请破产保护|债务违约|交易所暂停交易|石油供应中断)/,
  /(?:沪指|深成指|创业板指|恒生指数|纳斯达克|标普500|日经225).{0,15}(?:大涨|大跌|涨超|跌超).{0,3}(?:[2-9]\d*(?:\.\d+)?)%/,
];

const MATERIAL_MARKET_EVENTS = [
  /(?:财报|业绩|盈利|营收|交付|指引).{0,24}(?:超预期|低于预期|下调|上调|大增|骤降|预警|增长|下滑)|(?:上调|下调|发布).{0,12}(?:业绩预期|财务指引)/,
  /(?:并购|收购|重组|债务重组|大额回购|股份注销|反垄断调查|立案调查|临时停牌)/,
  /(?:央行|外汇局|金融监管总局|证监会|美联储|财政部|国务院|交易所).{0,18}(?:宣布|发布|决定|批准|出台|下调|上调|投放)/,
  /(?:全线大涨|全线大跌|集体跳水|突发停产|紧急召回)/,
  /(?:国债|国债收益率|国债利率).{0,20}(?:创下|触及|跌至|升至).{0,14}(?:低位|高位|新高|新低)/,
];

const RATE_HOLD = /(?:央行|联储).{0,24}维持.{0,14}利率.{0,6}不变/;
const STOCK_PRICE_SPIKE = /(?:暴涨|暴跌|创历史新高|创历史新低)/;

const PREVIEW_OR_COMMENTARY = /(?:前瞻|展望|预告|将于|将公布|将发布|将迎来|即将|在即|是否会|何时|有望|押注|或将|预计|预期中的|市场预期|一图速览|复盘|早报|晚报|机构观点|分析师称|个股诊断|盘中点评|新里程碑|(?:^|[】｜])提醒[：:]|(?:基金|机构|券商|研报)[：:])/;

function marketImpact({ title, excerpt }: EditorialCandidate): number {
  if (MAJOR_MARKET_EVENTS.some((pattern) => pattern.test(title))) return 22;
  if (RATE_HOLD.test(title)) return 17;
  if (MATERIAL_MARKET_EVENTS.some((pattern) => pattern.test(title))) return 13;
  if (MAJOR_MARKET_EVENTS.some((pattern) => pattern.test(excerpt))) return 9;
  if (STOCK_PRICE_SPIKE.test(title)) return 7;
  if (MATERIAL_MARKET_EVENTS.some((pattern) => pattern.test(excerpt))) return 5;
  return 0;
}

function titleBigrams(title: string): Set<string> {
  const cleaned = title.normalize("NFKC").toLowerCase()
    .replace(/^\[(?:美联储官方|sec 8-k)\]/, "")
    .replace(/[^\p{L}\p{N}]/gu, "");
  return new Set(Array.from({ length: Math.max(0, cleaned.length - 1) }, (_, i) => cleaned.slice(i, i + 2)));
}

function sameStory(a: Set<string>, b: Set<string>): boolean {
  if (a.size < 6 || b.size < 6) return false;
  let shared = 0;
  for (const part of a) if (b.has(part)) shared++;
  return shared / (a.size + b.size - shared) >= 0.72;
}

function eventKey(title: string, publication: number): string | null {
  const session = new Date(publication + 8 * 3_600_000).toISOString().slice(0, 10);
  const mainlandMove = title.match(/(?:上证|沪指|深成指|创业板指|科创50).{0,10}?(?:指数)?[、，,\s]*(?:均|一度)?([涨跌])(?:超|逾|近)?\s*\d+(?:\.\d+)?%/);
  if (mainlandMove) return `mainland-index:${session}:${mainlandMove[1]}`;

  const decision = title.match(/(?:宣布|决定|意外)(?:.{0,12})(降息|加息|降准|加准)|维持.{0,14}利率.{0,6}(不变)/);
  if (!decision) return null;
  const bank = [
    ["au", /澳洲联储|澳大利亚央行|澳联储/],
    ["us", /美联储|FOMC/],
    ["cn", /中国央行|人民银行/],
    ["eu", /欧洲央行|欧央行/],
    ["jp", /日本央行|日央行/],
  ] as const;
  const institution = bank.find(([, pattern]) => pattern.test(title))?.[0];
  return institution ? `rate:${institution}:${decision[1] ?? decision[2]}` : null;
}

export function selectEditorialFocus(candidates: EditorialCandidate[], now = Date.now()): EditorialCandidate[] {
  const ranked = candidates.map((article) => {
    const publication = Date.parse(article.published_at);
    const ageHours = Math.max(0, (now - publication) / 3_600_000);
    const engagement = Math.min(9, 1.8 * Math.log2(1 + article.recent_readers) + 2.4 * Math.log2(1 + article.bookmark_count));
    const sourcePriority = article.source_priority >= 2 ? 3 : 0;
    const freshness = Math.max(0, 5 - ageHours / 9.6);
    const official = article.source_tier === "primary" ? 2 : 0;
    const impact = marketImpact(article);
    const commentary = PREVIEW_OR_COMMENTARY.test(article.title);
    const score = (commentary ? Math.floor(impact / 4) - 5 : impact)
      + engagement + sourcePriority + freshness + official;
    return { article, publication, score, event: eventKey(article.title, publication), title: titleBigrams(article.title) };
  }).sort((a, b) => b.score - a.score || b.publication - a.publication || a.article.id.localeCompare(b.article.id));

  const chosen: typeof ranked = [];
  for (const candidate of ranked) {
    const duplicate = chosen.some((item) =>
      (candidate.article.source_url !== "" && item.article.source_url === candidate.article.source_url)
      || (candidate.event !== null && item.event === candidate.event)
      || sameStory(item.title, candidate.title)
    );
    if (duplicate) continue;
    chosen.push(candidate);
    if (chosen.length === 5) break;
  }
  return chosen.map(({ article }) => article);
}

export function editorialFocusUpdates(candidates: EditorialCandidate[]) {
  const selections = selectEditorialFocus(candidates);
  return [
    {
      sql: "UPDATE articles SET is_lead = 0, is_secondary_focus = 0 WHERE is_lead <> 0 OR is_secondary_focus <> 0",
      params: [],
    },
    // 存量读者仍可用布尔值判断次焦点，列表查询按整数从高到低保留选稿顺序。
    ...selections.map((article, index) => ({
      sql: `UPDATE articles
            SET is_lead = ?, is_secondary_focus = ?,
                cover_json = COALESCE(cover_json, ?)
            WHERE id = ?`,
      params: [
        index === 0 ? 1 : 0,
        index === 0 ? 0 : 5 - index,
        JSON.stringify(buildCoverForChannel(article.channel, article.source_tier, article.filing_type ?? undefined)),
        article.id,
      ],
    })),
  ];
}
