import { FEED_SOURCES } from "../../crawler/src/feed-sources";
import type { NewsSource } from "./types";

/**
 * 信源注册表（分层管理）：
 * - primary：交易所、监管机构、央行与上市公司官方一手披露（免费公开 API / 官方 RSS / 披露平台）
 * - media：权威财经媒体官方快讯与深度报道（仅展示标题、要点与原文直达链接）
 */
export const NEWS_SOURCES: NewsSource[] = [
  // Tier 1 · 一手官方信源
  {
    id: "cninfo",
    name: "巨潮资讯 CNINFO",
    tier: "primary",
    market: "A股",
    ingestType: "法定披露接口",
    homepageUrl: "https://www.cninfo.com.cn",
    description: "证监会指定 A 股信息披露平台：年报季报、业绩预告、并购重组与重大公告原文。",
  },
  {
    id: "sse-szse",
    name: "上交所 / 深交所",
    tier: "primary",
    market: "A股",
    ingestType: "交易所公告",
    homepageUrl: "https://www.sse.com.cn",
    description: "交易所监管函、问询回复、指数调整与两融/ETF 份额官方统计。",
  },
  {
    id: "pboc-mof",
    name: "央行 / 财政部",
    tier: "primary",
    market: "宏观政策",
    ingestType: "部委官网发布",
    homepageUrl: "https://www.pbc.gov.cn",
    description: "货币政策执行报告、公开市场操作、LPR/降准与财政贴息官方原文。",
  },
  {
    id: "hkexnews",
    name: "港交所披露易",
    tier: "primary",
    market: "港股",
    ingestType: "HKEX 公开披露",
    homepageUrl: "https://www.hkexnews.hk",
    description: "港股上市公司财报、股份回购翌日披露报表、增减持与对外授权公告。",
  },
  {
    id: "sec-edgar",
    name: "SEC EDGAR",
    tier: "primary",
    market: "美股",
    ingestType: "SEC 开放 API",
    homepageUrl: "https://www.sec.gov/edgar",
    description: "美国证监会免费官方数据接口：10-K/10-Q 财报、8-K 重大事件与 13F 机构持仓。",
  },
  {
    id: "fed-rss",
    name: "美联储 Fed",
    tier: "primary",
    market: "美股",
    ingestType: "官方 RSS",
    homepageUrl: "https://www.federalreserve.gov",
    description: "FOMC 利率决议声明、会议纪要、点阵图及美联储官员公开演讲原文。",
  },
  {
    id: "ir-official",
    name: "上市公司官方 IR",
    tier: "primary",
    market: "财报研报",
    ingestType: "官方新闻稿 RSS",
    homepageUrl: "https://investor.apple.com",
    description: "全球核心科技与消费龙头投资者关系官网的一手财报新闻稿与业绩指引。",
  },

  // Tier 2 · 权威财经媒体
  {
    id: "cls",
    name: "财联社",
    tier: "media",
    market: "A股",
    ingestType: "财经快讯",
    homepageUrl: "https://www.cls.cn",
    description: "盘中高频电报与 A 股资金面追踪。",
  },
  {
    id: "wallstreetcn",
    name: "华尔街见闻",
    tier: "media",
    market: "美股",
    ingestType: "全球市场快讯",
    homepageUrl: "https://wallstreetcn.com",
    description: "全球宏观、美股科技财报与海外市场实时解读。",
  },
  {
    id: "stcn",
    name: "证券时报",
    tier: "media",
    market: "宏观政策",
    ingestType: "官方媒体",
    homepageUrl: "https://www.stcn.com",
    description: "资本市场政策追踪与监管动态解读。",
  },
  {
    id: "yicai",
    name: "第一财经",
    tier: "media",
    market: "A股",
    ingestType: "财经媒体",
    homepageUrl: "https://www.yicai.com",
    description: "宏观经济、产业升级与资本市场深度报道。",
  },
  {
    id: "caixin",
    name: "财新网",
    tier: "media",
    market: "宏观政策",
    ingestType: "深度财经",
    homepageUrl: "https://www.caixin.com",
    description: "金融监管、债市与宏观经济深度调查。",
  },
  {
    id: "gelonghui",
    name: "格隆汇",
    tier: "media",
    market: "港股",
    ingestType: "港美股资讯",
    homepageUrl: "https://www.gelonghui.com",
    description: "港股南向资金、回购统计与跨境市场速递。",
  },
  {
    id: "cicc-research",
    name: "中金研报速递",
    tier: "media",
    market: "财报研报",
    ingestType: "机构研究摘要",
    homepageUrl: "https://research.cicc.com",
    description: "卖方宏观策略、行业周期复盘与盈利预测要点。",
  },
  ...FEED_SOURCES.map(({ id, name, tier, publicationType, market, ingestType, homepageUrl, description }) => ({
    id, name, tier, publicationType, market, ingestType, homepageUrl, description,
  })),
];

const sourceById = new Map(NEWS_SOURCES.map(source => [source.id, source]));

export function getSourceById(id: string): NewsSource | undefined {
  return sourceById.get(id);
}
