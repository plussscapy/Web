import type { ArticleChannel, ArticleCover, IngestArticle, MarketSentiment, SourceTier } from "./types.js";

const HTML_ENTITY_MAP: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
  "&ldquo;": "“",
  "&rdquo;": "”",
  "&lsquo;": "‘",
  "&rsquo;": "’",
  "&mdash;": "—",
  "&ndash;": "–",
  "&hellip;": "…",
};

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&[a-zA-Z0-9#]+;/g, (entity) => HTML_ENTITY_MAP[entity] ?? entity);
}

export function stripHtml(input: string): string {
  if (!input) return "";
  return decodeHtmlEntities(
    input
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/[ \t\r\f\v]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function normalizeWhitespace(input: string): string {
  return stripHtml(input).replace(/\s+/g, " ").trim();
}

const BOILERPLATE_PATTERNS: RegExp[] = [
  /^本文来自华尔街见闻/,
  /^风险提示及免责条款/,
  /^市场有风险，投资需谨慎/,
  /^本文不构成个人投资建议/,
  /^责任编辑/,
  /^第一财经广告合作/,
  /^点击此处.*阅读/,
  /^扫码下载/,
  /^版权所有/,
  /^未经授权不得转载/,
  /^举报$/,
  /^文章作者/,
  /^相关阅读/,
  /^更多精彩内容/,
  /^（来源：.*）$/,
];

/**
 * 从新闻详情 HTML 中无损提取全部正文自然段（保留完整原文，过滤广告与页脚噪音）
 */
export function extractHtmlParagraphs(html: string, maxParagraphs = 60): string[] {
  if (!html) return [];
  const cleanedHtml = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<figure[\s\S]*?<\/figure>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "");

  const blockMatches = [...cleanedHtml.matchAll(/<(p|h2|h3|blockquote|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)];
  const paragraphs: string[] = [];
  const seen = new Set<string>();

  for (const m of blockMatches) {
    const text = normalizeWhitespace(m[2]);
    if (text.length < 6) continue;
    if (BOILERPLATE_PATTERNS.some((re) => re.test(text))) continue;
    if (seen.has(text)) continue;
    seen.add(text);
    paragraphs.push(text);
    if (paragraphs.length >= maxParagraphs) break;
  }

  if (paragraphs.length === 0) {
    const plain = stripHtml(cleanedHtml)
      .split(/\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 8 && !BOILERPLATE_PATTERNS.some((re) => re.test(s)));
    return plain.slice(0, maxParagraphs);
  }

  return paragraphs;
}

export async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function makeDeterministicId(sourceId: string, uniqueKey: string): Promise<string> {
  const hash = await sha256Hex(`${sourceId}:${uniqueKey}`);
  return `${sourceId}-${hash.slice(0, 14)}`;
}

export function toBeijingIso(dateInput?: Date | number | string): string {
  if (!dateInput) return "";
  const input = typeof dateInput === "string" ? dateInput.trim() : dateInput;
  if (typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input)) {
    const date = new Date(input);
    return Number.isFinite(+date) && date.toISOString().startsWith(input)
      && input <= formatBeijingTimestamp().slice(0, 10) ? input : "";
  }
  // 中文信源有时返回不带时区的北京时间，包含 T 的输入也一样处理。
  const local = typeof input === "string"
    ? input.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)$/)
    : null;
  const date = input instanceof Date ? input : new Date(local ? `${local[1]}T${local[2]}+08:00` : input);
  if (!Number.isFinite(+date) || +date <= 0 || +date > Date.now() + 10 * 60_000) return "";
  const bjMs = date.getTime() + 8 * 60 * 60 * 1000;
  const bj = new Date(bjMs);
  const yyyy = bj.getUTCFullYear();
  const mm = String(bj.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(bj.getUTCDate()).padStart(2, "0");
  const hh = String(bj.getUTCHours()).padStart(2, "0");
  const mi = String(bj.getUTCMinutes()).padStart(2, "0");
  const ss = String(bj.getUTCSeconds()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}+08:00`;
}

export function formatBeijingTimestamp(date = new Date()): string {
  const bj = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  const yyyy = bj.getUTCFullYear();
  const mm = String(bj.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(bj.getUTCDate()).padStart(2, "0");
  const hh = String(bj.getUTCHours()).padStart(2, "0");
  const mi = String(bj.getUTCMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
}

export function formatRelativeLabel(publishedAtIso: string, now = new Date()): string {
  const ts = Date.parse(publishedAtIso);
  if (Number.isNaN(ts)) return "发布时间未知";
  const diffSec = Math.max(0, Math.floor((now.getTime() - ts) / 1000));
  if (diffSec < 60) return "刚刚";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}分钟前`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}小时前`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay}天前`;
  const bj = new Date(ts + 8 * 60 * 60 * 1000);
  return `${String(bj.getUTCMonth() + 1).padStart(2, "0")}-${String(bj.getUTCDate()).padStart(2, "0")}`;
}

export function getBeijingParts(now = new Date()): {
  dayOfWeek: number;
  hour: number;
  minute: number;
} {
  const bj = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  return {
    dayOfWeek: bj.getUTCDay(),
    hour: bj.getUTCHours(),
    minute: bj.getUTCMinutes(),
  };
}

export function isActiveMarketWindow(now = new Date()): boolean {
  const { dayOfWeek, hour } = getBeijingParts(now);
  if (dayOfWeek === 6 && hour < 6) return true;
  if (dayOfWeek === 6 || dayOfWeek === 0) return false;
  return hour <= 6 || hour >= 7;
}

export function isLiveIndexWindow(now = new Date()): boolean {
  const { dayOfWeek, hour, minute } = getBeijingParts(now);
  const minutes = hour * 60 + minute;
  if (dayOfWeek === 0) return false;
  // 亚太常规交易时间及美股夏令时、冬令时的合并覆盖范围。
  if (minutes < 5 * 60 + 20) return dayOfWeek !== 1;
  if (dayOfWeek === 6) return false;
  return (minutes >= 8 * 60 && minutes <= 16 * 60 + 30) || minutes >= 21 * 60 + 25;
}

const CHANNEL_RULES: Array<{ channel: ArticleChannel; pattern: RegExp }> = [
  {
    channel: "宏观政策",
    pattern:
      /(央行|人民银行|财政部|证监会|国常会|发改委|政治局|降准|降息|LPR|MLF|社融|CPI|PPI|PMI|GDP|美联储|Fed|FOMC|鲍威尔|Powell|非农|通胀|国债|关税|汇率|利率决议|货币政策|财政政策|专项债|Monetary Policy|Federal Reserve)/i,
  },
  {
    channel: "财报研报",
    pattern:
      /(年报|季报|半年报|一季报|三季报|业绩预告|业绩快报|财报|净利润|营收同比|研报|评级|目标价|10-K|10-Q|8-K|6-K|13F|Earnings|Guidance|Financial Results|中金|中信证券|高盛|摩根)/i,
  },
  {
    channel: "港股",
    pattern:
      /(港股|恒生|恒指|恒科|港交所|南向资金|北水|港股通|腾讯|阿里巴巴|美团|小米|快手|比亚迪股份|药明|中海油|香港|HKEX|Hong Kong)/i,
  },
  {
    channel: "美股",
    pattern:
      /(美股|纳斯达克|纳指|标普|道指|道琼斯|英伟达|NVDA|苹果|AAPL|微软|MSFT|特斯拉|TSLA|谷歌|Meta|亚马逊|台积电|TSM|AMD|博通|费城半导体|SEC|华尔街|Wall Street|Nasdaq|S&P 500)/i,
  },
  {
    channel: "A股",
    pattern:
      /(A股|沪指|上证|深成指|创业板|科创板|科创50|沪深300|北交所|两市|北向|主力资金|涨停|跌停|龙虎榜|两融|深交所|上交所|巨潮|茅台|宁德时代|中芯国际)/i,
  },
];

export function classifyChannel(text: string, defaultChannel: ArticleChannel): ArticleChannel {
  for (const rule of CHANNEL_RULES) {
    if (rule.pattern.test(text)) {
      return rule.channel;
    }
  }
  return defaultChannel;
}

// 策略 A 升级版：金融多空词库 + 正则句式 + 标题双倍权重（明确多空打标，纯客观中性留白）
const BULLISH_PATTERNS: RegExp[] = [
  /涨超\s*\d+(?:\.\d+)?%?/i,
  /大涨|暴涨|飙升|拉升|走强|走高|收涨|翻红|领涨|连涨|反弹|回升|涨停|放量上涨|上涨/,
  /创.{0,10}(?:新高|最高|纪录)/,
  /同比增(?:长|速)?|净利(?:润)?增|营收增|翻倍|倍增|翻番|预增|扭亏|超预期|高增长|两位数增长/,
  /净流入|净买入|净申购|增持|回购|分红|派息|提振|获批|中标|签约|扩张|回暖|上调|景气|强劲|稳健增长/,
  /降准|降息|利好|宽松|贴息|稳增长|促消费|扩大内需|减税降费|战略合作|获.{0,6}融资|发布.{0,12}(?:大模型|新品|芯片)/,
  /\b(surge|surges|rally|rallies|beats|beat|record high|upgrade|upgraded|buyback|approval|approved|growth|soar|soars|jump|jumps|outperform|stronger|rebound|expand)\b/i,
];

const BEARISH_PATTERNS: RegExp[] = [
  /跌超\s*\d+(?:\.\d+)?%?/i,
  /大跌|暴跌|重挫|跳水|下挫|走弱|走低|收跌|翻绿|领跌|连跌|回落|承压|跌停|下跌|闪崩|回调|抛售/,
  /市值蒸发|蒸发超|缩水|创.{0,10}(?:新低|最低)/,
  /同比降|下降|下滑|萎缩|不及预期|低于预期|预减|预亏|亏损|由盈转亏|放缓|疲软|恶化/,
  /净流出|净卖出|净赎回|减持|套现|警示函|立案|被调查|起诉|诉讼|处罚|退市|短暂停牌|停牌|下调|下修|违约|暴雷|利空|裁员|破产|欠薪/,
  /加征关税|关税威胁|制裁|限制出口|放鹰|偏鹰|通胀反弹|滞胀|衰退|紧缩/,
  /\b(plunge|plunges|slump|slumps|misses|miss|downgrade|downgraded|warning|investigation|decline|declines|loss|losses|lawsuit|sues|drop|drops|tumble|tumbles|layoff|layoffs|default|recession|tariff|tariffs|halt|suspended)\b/i,
];

function scorePatterns(text: string, patterns: RegExp[]): number {
  let score = 0;
  for (const re of patterns) {
    if (re.test(text)) score += 1;
  }
  return score;
}

/**
 * 策略 A 情绪判断：标题命中权重 ×2，正文前 500 字权重 ×1；
 * 有明确单边多空倾向时返回 bullish/bearish，客观中性内容返回 undefined。
 */
export function detectSentiment(title: string, body = ""): MarketSentiment | undefined {
  const snippet = body.slice(0, 500);
  const bullScore =
    scorePatterns(title, BULLISH_PATTERNS) * 2 + scorePatterns(snippet, BULLISH_PATTERNS);
  const bearScore =
    scorePatterns(title, BEARISH_PATTERNS) * 2 + scorePatterns(snippet, BEARISH_PATTERNS);

  if (bullScore === 0 && bearScore === 0) return undefined;
  if (bullScore > bearScore) return "bullish";
  if (bearScore > bullScore) return "bearish";
  return undefined;
}

export function extractFilingType(text: string, fallback?: string): string | undefined {
  if (/Form\s*10-K|\b10-K\b/i.test(text)) return "10-K 年报";
  if (/Form\s*10-Q|\b10-Q\b/i.test(text)) return "10-Q 季报";
  if (/Form\s*8-K|\b8-K\b/i.test(text)) return "8-K 重大事件";
  if (/Form\s*6-K|\b6-K\b/i.test(text)) return "6-K 外企披露";
  if (/13F/i.test(text)) return "13F 机构持仓";
  if (/FOMC|利率决议|Monetary Policy/i.test(text)) return "FOMC 货币政策";
  if (/业绩预告|业绩快报/.test(text)) return "业绩预告";
  if (/年度报告|年报/.test(text)) return "年度报告";
  if (/季度报告|一季报|三季报|半年报/.test(text)) return "定期财报";
  if (/回购|翌日披露/.test(text)) return "股份回购披露";
  if (/增持|减持/.test(text)) return "股东增减持";
  if (/并购|重组|收购/.test(text)) return "并购重组公告";
  return fallback;
}

export function splitSentences(text: string): string[] {
  const cleaned = normalizeWhitespace(text);
  if (!cleaned) return [];
  const raw = cleaned
    .split(/(?<=[。！？!?；;])\s*|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 10);
  if (raw.length > 0) return raw;
  return [cleaned];
}

export function buildExcerpt(title: string, body: string): string {
  const cleanBody = normalizeWhitespace(body);
  if (!cleanBody || cleanBody === title) {
    return title.length > 120 ? `${title.slice(0, 118)}…` : title;
  }
  const withoutTitlePrefix = cleanBody.startsWith(title)
    ? cleanBody.slice(title.length).replace(/^[：:，,。\-\s]+/, "")
    : cleanBody;
  const candidate = withoutTitlePrefix || cleanBody;
  return candidate.length > 140 ? `${candidate.slice(0, 138)}…` : candidate;
}

const LEADING_NOISE_RE =
  /^(?:[【\[][^】\]]+[】\]]\s*|财联社\d+月\d+日电[，,：:\s]*|格隆汇\d+月\d+日[｜|，,：\s]*|华尔街见闻\d+月\d+日[讯电]?[，,：\s]*|\d{1,2}月\d{1,2}日[讯电]?[，,：\s]*|当地时间\d{1,2}月\d{1,2}日[，,\s]*|周[一二三四五六日]（\d{1,2}月\d{1,2}日）[，,\s]*|据[^，,。]{2,14}(?:报道|消息|披露|统计|数据)[，,：\s]*|[（(]?\d+[）)．.、]\s*)+/;

const DANGLING_END_RE =
  /[，,、：:；;（(—\-]$|(?:的|和|与|及|在|对|将|并|但|而|或|为|以|让|使|向|从|由|据|称|表示|指出|认为|显示|中|时|后|前|里|内)$/;

function isMostlyEnglish(text: string): boolean {
  const asciiLetters = (text.match(/[A-Za-z]/g) ?? []).length;
  return asciiLetters > text.length * 0.45;
}

function stripEllipsisAndTrail(text: string): string {
  return text
    .replace(/\.{2,}|…+/g, "")
    .replace(/[。！!？?；;，,：:\s]+$/g, "")
    .trim();
}

/**
 * 将单个完整句子精炼成不含省略号、表意完整的简洁要点
 */
function condenseToCleanPoint(sentence: string): string | null {
  let cleaned = normalizeWhitespace(sentence)
    .replace(LEADING_NOISE_RE, "")
    .replace(/\.{2,}|…+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return null;
  if (/^(?:点击下方|查看原文|规则清洗提示|来源说明|风险提示|本文来自)/.test(cleaned)) {
    return null;
  }

  const eng = isMostlyEnglish(cleaned);
  const maxLen = eng ? 115 : 58;
  const minLen = eng ? 24 : 12;

  cleaned = stripEllipsisAndTrail(cleaned);
  if (cleaned.length < minLen) return null;

  if (cleaned.length <= maxLen) {
    return DANGLING_END_RE.test(cleaned) ? null : cleaned;
  }

  // 超长句按自然子句边界聚合，保证语句完整、绝不硬截断加省略号
  const clauses = cleaned
    .split(eng ? /(?<=;|,)\s+/ : /[；;，,：:]+/)
    .map((c) => stripEllipsisAndTrail(c))
    .filter((c) => c.length >= (eng ? 10 : 4));

  if (clauses.length === 0) return null;

  let acc = "";
  const sep = eng ? ", " : "，";
  for (const clause of clauses) {
    const candidate = acc ? `${acc}${sep}${clause}` : clause;
    if (candidate.length <= maxLen) {
      acc = candidate;
    } else {
      break;
    }
  }

  if (acc.length >= minLen && !DANGLING_END_RE.test(acc)) {
    return acc;
  }

  // 若首子句仍略长，尝试选一个长度合适且信息量高的子句
  const bestClause = clauses.find(
    (c) => c.length >= minLen && c.length <= maxLen && !DANGLING_END_RE.test(c)
  );
  return bestClause ?? null;
}

function overlapRatio(a: string, b: string): number {
  if (!a || !b) return 0;
  const setA = new Set(a.replace(/\s+/g, "").split(""));
  const charsB = b.replace(/\s+/g, "").split("");
  if (charsB.length === 0) return 0;
  let shared = 0;
  for (const ch of charsB) {
    if (setA.has(ch)) shared += 1;
  }
  return shared / Math.min(setA.size, charsB.length);
}

export function buildKeyPoints(
  title: string,
  body: string,
  sourceName: string,
  filingType?: string
): string[] {
  const cleanTitle = stripEllipsisAndTrail(normalizeWhitespace(title).replace(LEADING_NOISE_RE, ""));
  const sentences = splitSentences(body);

  interface ScoredCandidate {
    text: string;
    index: number;
    score: number;
  }

  const candidates: ScoredCandidate[] = [];
  for (let i = 0; i < Math.min(sentences.length, 24); i++) {
    const point = condenseToCleanPoint(sentences[i]);
    if (!point) continue;
    if (overlapRatio(point, cleanTitle) > 0.85) continue;

    let score = 0;
    if (i < 5) score += 2;
    if (/\d+(?:\.\d+)?%|\d+(?:\.\d+)?(?:亿|万|倍|美元|港元|元|个百分点|bps)/i.test(point)) {
      score += 3;
    }
    if (
      /(?:同比|环比|增长|下降|上涨|下跌|涨超|跌超|推出|发布|宣布|计划|预计|预期|获批|回购|增持|减持|停牌|新高|新低|盈利|亏损|营收|净利)/.test(
        point
      )
    ) {
      score += 2;
    }
    if (point.length >= 18 && point.length <= 54) score += 2;
    if (/(?:查看原文|PDF|点击|下载|声明|免责)/.test(point)) score -= 5;

    candidates.push({ text: point, index: i, score });
  }

  // 按信息密度排序选出 3 条去重要点，再按原文先后顺序排列
  candidates.sort((a, b) => b.score - a.score || a.index - b.index);
  const picked: ScoredCandidate[] = [];

  for (const cand of candidates) {
    if (picked.some((p) => overlapRatio(p.text, cand.text) > 0.65)) continue;
    picked.push(cand);
    if (picked.length >= 3) break;
  }

  picked.sort((a, b) => a.index - b.index);
  const points = picked.map((p) => p.text);

  if (points.length === 0) {
    const titlePoint = condenseToCleanPoint(cleanTitle) || cleanTitle;
    if (titlePoint) points.push(titlePoint);
  }
  if (points.length === 1) {
    points.push(
      filingType
        ? `信息口径：${sourceName}（${filingType}）实时同步`
        : `信息口径：${sourceName}实时同步更新`
    );
  }

  return points.map(stripEllipsisAndTrail).filter(Boolean).slice(0, 3);
}

export function buildParagraphs(
  body: string,
  sourceName: string,
  sourceTier: SourceTier,
  preExtractedParagraphs?: string[]
): string[] {
  // 若已抓取完整原文自然段，完整保留全部原文段落（最多 60 段，不做截断）
  if (preExtractedParagraphs && preExtractedParagraphs.length > 0) {
    return preExtractedParagraphs.slice(0, 60);
  }

  const lines = body
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 8);

  if (lines.length >= 2) {
    return lines.slice(0, 60);
  }

  const sentences = splitSentences(body);
  const paragraphs: string[] = [];
  let buffer = "";

  for (const s of sentences) {
    if ((buffer + s).length > 200 && buffer.length > 0) {
      paragraphs.push(buffer.trim());
      buffer = s;
    } else {
      buffer = buffer ? `${buffer} ${s}` : s;
    }
  }
  if (buffer.trim()) {
    paragraphs.push(buffer.trim());
  }

  if (paragraphs.length === 0) {
    paragraphs.push(
      `本条动态由 ${sourceName} 实时发布，点击下方“查看原文”可直达原始页面阅读完整内容。`
    );
  }

  if (sourceTier === "primary" && paragraphs.length <= 2) {
    paragraphs.push(
      `来源说明：本条目同步自 ${sourceName} 官方公开披露接口，可点击下方原文链接查阅完整公告文件。`
    );
  }

  return paragraphs.slice(0, 60);
}

export function estimateReadTime(text: string): string {
  const len = text.length;
  const mins = Math.max(1, Math.min(18, Math.ceil(len / 420)));
  return `${mins} 分钟阅读`;
}

const COVER_PRESETS: Record<
  ArticleChannel,
  { tone: ArticleCover["tone"]; pattern: ArticleCover["pattern"]; label: string }
> = {
  A股: { tone: "cobalt", pattern: "waves", label: "A股实时快讯" },
  美股: { tone: "indigo", pattern: "chips", label: "美股全球速递" },
  港股: { tone: "teal", pattern: "grid", label: "港股盘面追踪" },
  宏观政策: { tone: "violet", pattern: "nodes", label: "宏观政策动态" },
  财报研报: { tone: "indigo", pattern: "grid", label: "财报与机构披露" },
};

export function buildCoverForChannel(
  channel: ArticleChannel,
  sourceTier: SourceTier,
  filingType?: string,
  realImageUrl?: string
): ArticleCover {
  const preset = COVER_PRESETS[channel] ?? COVER_PRESETS["A股"];
  return {
    aspect: "4/3",
    tone: preset.tone,
    label: filingType ?? preset.label,
    tag: sourceTier === "primary" ? "官方一手" : "实时资讯",
    pattern: preset.pattern,
    imageUrl: realImageUrl || undefined,
  };
}

export interface RawFeedItem {
  title: string;
  link: string;
  description: string;
  pubDate: string;
  updated?: string;
  guid: string;
}

function extractXmlTag(block: string, tagName: string): string {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, "i");
  const match = block.match(regex);
  return match ? decodeHtmlEntities(match[1].trim()) : "";
}

function extractAtomLink(block: string): string {
  const altMatch = block.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  if (altMatch) return decodeHtmlEntities(altMatch[1]);
  const anyMatch = block.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  if (anyMatch) return decodeHtmlEntities(anyMatch[1]);
  return extractXmlTag(block, "link");
}

export function parseRssOrAtom(xml: string, limit = 15, allowUntitled = false): RawFeedItem[] {
  const items: RawFeedItem[] = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi);
  if (itemMatches && itemMatches.length > 0) {
    for (const block of itemMatches.slice(0, limit)) {
      const title = normalizeWhitespace(extractXmlTag(block, "title"));
      const link = normalizeWhitespace(extractXmlTag(block, "link"));
      const description = stripHtml(
        extractXmlTag(block, "description") || extractXmlTag(block, "content:encoded")
      );
      const pubDate = normalizeWhitespace(
        extractXmlTag(block, "pubDate") || extractXmlTag(block, "dc:date")
      );
      const guid = normalizeWhitespace(extractXmlTag(block, "guid")) || link || title;
      if (link && (title || (allowUntitled && description))) {
        items.push({ title, link, description, pubDate, guid });
      }
    }
    return items;
  }

  const entryMatches = xml.match(/<entry\b[\s\S]*?<\/entry>/gi);
  if (entryMatches && entryMatches.length > 0) {
    for (const block of entryMatches.slice(0, limit)) {
      const title = normalizeWhitespace(extractXmlTag(block, "title"));
      const link = normalizeWhitespace(extractAtomLink(block));
      const description = stripHtml(
        extractXmlTag(block, "summary") || extractXmlTag(block, "content")
      );
      const pubDate = normalizeWhitespace(extractXmlTag(block, "published"));
      const updated = normalizeWhitespace(extractXmlTag(block, "updated"));
      const guid = normalizeWhitespace(extractXmlTag(block, "id")) || link || title;
      if (link && (title || (allowUntitled && description))) {
        items.push({ title, link, description, pubDate, updated, guid });
      }
    }
  }
  return items;
}

export async function createIngestArticle(params: {
  sourceId: string;
  sourceName: string;
  sourceTier: SourceTier;
  defaultChannel: ArticleChannel;
  uniqueKey: string;
  rawTitle: string;
  rawSubtitle?: string;
  rawBody: string;
  fullParagraphs?: string[];
  sourceUrl: string;
  publishedAt?: Date | number | string;
  filingTypeHint?: string;
  importanceScore?: number;
  withCover?: boolean;
  coverImageUrl?: string;
}): Promise<IngestArticle> {
  const title = normalizeWhitespace(params.rawTitle).slice(0, 140);
  const fullTextFromParagraphs =
    params.fullParagraphs && params.fullParagraphs.length > 0
      ? params.fullParagraphs.join("\n")
      : "";
  const body = fullTextFromParagraphs || stripHtml(params.rawBody || title);
  const combined = `${title} ${body.slice(0, 600)}`;
  const channel = classifyChannel(combined, params.defaultChannel);
  const sentiment = detectSentiment(title, body);
  const filingType = extractFilingType(combined, params.filingTypeHint);
  const publishedAtIso = toBeijingIso(params.publishedAt);
  const id = await makeDeterministicId(params.sourceId, params.uniqueKey);
  const excerpt = buildExcerpt(title, params.rawBody || body);
  const keyPoints = buildKeyPoints(title, body, params.sourceName, filingType);
  const paragraphs = buildParagraphs(
    body,
    params.sourceName,
    params.sourceTier,
    params.fullParagraphs
  );

  const normalizedImg = params.coverImageUrl
    ? params.coverImageUrl.startsWith("//")
      ? `https:${params.coverImageUrl}`
      : params.coverImageUrl.replace(/^http:\/\//, "https://")
    : undefined;

  return {
    id,
    title,
    subtitle: params.rawSubtitle ? normalizeWhitespace(params.rawSubtitle).slice(0, 120) : undefined,
    channel,
    sourceId: params.sourceId,
    sourceName: params.sourceName,
    sourceTier: params.sourceTier,
    sentiment,
    filingType,
    sourceUrl: params.sourceUrl,
    publishedAt: publishedAtIso,
    publishedLabel: formatRelativeLabel(publishedAtIso),
    readTime: estimateReadTime(`${title} ${paragraphs.join(" ")}`),
    bookmarkCount: 0,
    isLead: false,
    isSecondaryFocus: false,
    excerpt,
    keyPoints,
    paragraphs,
    cover:
      normalizedImg || params.withCover
        ? buildCoverForChannel(channel, params.sourceTier, filingType, normalizedImg)
        : undefined,
    importanceScore: params.importanceScore ?? 0,
  };
}
