import type { ArticleChannel, PublicationType, SourceTier } from "./types.js";

export interface FeedSource {
  id: string;
  name: string;
  tier: SourceTier;
  publicationType?: PublicationType;
  market: ArticleChannel;
  ingestType: string;
  homepageUrl: string;
  feedUrl: string;
  description: string;
  social?: true;
  format?: "sina-roll";
}

export const FEED_SOURCES: readonly FeedSource[] = [
  {
    id: "ecb-rss",
    name: "欧洲央行 ECB",
    tier: "primary",
    market: "宏观政策",
    ingestType: "官方 RSS",
    homepageUrl: "https://www.ecb.europa.eu",
    feedUrl: "https://www.ecb.europa.eu/rss/press.html",
    description: "欧洲央行公告、政策讲话与公开采访。",
  },
  {
    id: "boe-rss",
    name: "英格兰银行",
    tier: "primary",
    market: "宏观政策",
    ingestType: "官方 RSS",
    homepageUrl: "https://www.bankofengland.co.uk",
    feedUrl: "https://www.bankofengland.co.uk/rss/news",
    description: "英国央行的货币政策、金融稳定与市场公告。",
  },
  {
    id: "bea-rss",
    name: "美国经济分析局 BEA",
    tier: "primary",
    market: "宏观政策",
    ingestType: "官方 RSS",
    homepageUrl: "https://www.bea.gov",
    feedUrl: "https://apps.bea.gov/rss/rss.xml",
    description: "美国 GDP、个人消费支出和国际贸易等数据发布。",
  },
  {
    id: "sina-finance",
    name: "新浪财经",
    tier: "media",
    market: "A股",
    ingestType: "财经滚动资讯",
    homepageUrl: "https://finance.sina.com.cn",
    feedUrl: "https://feed.mix.sina.com.cn/api/roll/get?pageid=153&lid=2516&num=12&page=1",
    description: "新浪财经滚动新闻，包括证券市场、上市公司与宏观资讯。",
    format: "sina-roll",
  },
  {
    id: "chinanews-finance",
    name: "中新网财经",
    tier: "media",
    market: "宏观政策",
    ingestType: "财经 RSS",
    homepageUrl: "https://www.chinanews.com.cn",
    feedUrl: "https://www.chinanews.com.cn/rss/finance.xml",
    description: "中国新闻网财经频道的经济、金融市场与产业资讯。",
  },
  {
    id: "damodaran",
    name: "Aswath Damodaran",
    tier: "media",
    publicationType: "personal",
    market: "财报研报",
    ingestType: "作者博客 RSS",
    homepageUrl: "https://aswathdamodaran.blogspot.com",
    feedUrl: "https://aswathdamodaran.blogspot.com/feeds/posts/default?alt=rss",
    description: "纽约大学金融教授对企业估值、财报与市场的个人分析。",
  },
  {
    id: "ben-carlson",
    name: "Ben Carlson",
    tier: "media",
    publicationType: "personal",
    market: "美股",
    ingestType: "作者博客 RSS",
    homepageUrl: "https://awealthofcommonsense.com",
    feedUrl: "https://awealthofcommonsense.com/feed/",
    description: "A Wealth of Common Sense 的市场评论、投资行为与资产配置文章。",
  },
  {
    id: "meb-faber",
    name: "Meb Faber",
    tier: "media",
    publicationType: "personal",
    market: "美股",
    ingestType: "作者博客 RSS",
    homepageUrl: "https://mebfaber.com",
    feedUrl: "https://mebfaber.com/feed/",
    description: "Cambria Investment Management 联合创始人的投资研究与市场观点。",
  },
  {
    id: "kyla-scanlon",
    name: "Kyla Scanlon",
    tier: "media",
    publicationType: "personal",
    market: "宏观政策",
    ingestType: "Bluesky 公开 RSS",
    homepageUrl: "https://bsky.app/profile/kyla.bsky.social",
    feedUrl: "https://bsky.app/profile/did:plc:i4klw5rqmg3w4xxrcwvizoss/rss",
    description: "Kyla Scanlon 在 Bluesky 发布的经济和市场评论。",
    social: true,
  },
];
