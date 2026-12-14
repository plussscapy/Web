import { ADDITIONAL_A_SHARE_SECTORS, ADDITIONAL_US_INDICES } from "../../crawler/src/additional-market-boards";

export type MarketRange = "1d" | "5d" | "1m" | "1y" | "1M";

export interface TrendPoint {
  label: string;
  value: number;
  volume?: number;
  volumeCheck?: "matched" | "conflict";
  provider?: "tencent" | "yahoo" | "eastmoney" | "ths" | "mixed";
  time?: string;
  open?: number;
  high?: number;
  low?: number;
}

export type BoardCategory = "A股指数" | "港美及亚太" | "热门板块";

export interface MarketIndexData {
  id: string;
  name: string;
  shortName: string;
  code: string;
  market: "A股" | "港股" | "美股" | "亚太" | "板块";
  category: BoardCategory;
  price: number;
  prevClose: number;
  open: number;
  high: number;
  low: number;
  change: number;
  changePct: number;
  turnover: string;
  amplitude: string;
  turnoverRate: string;
  peTtm: string;
  updatedAt: string;
  breadth: {
    title: string;
    up: number;
    flat: number;
    down: number;
    totalTurnover: string;
    leadingSectors: string[];
  };
  series: Record<Exclude<MarketRange, "1M">, TrendPoint[]> & Partial<Record<"1M", TrendPoint[]>>;
  quoteMode: "live" | "snapshot" | "unavailable";
  quoteSource?: string;
  officialClose?: { date: string; price: number; source: string };
}

export type WatchlistGroup = "全部" | "ETF/基金" | "A股" | "美股" | "港股/亚太" | "红利低波";

export interface WatchlistItem {
  id: string;
  name: string;
  code: string;
  marketTag?: "US" | "HK" | "外期" | "T+0" | "沪" | "深";
  group: Exclude<WatchlistGroup, "全部">;
  sector: string;
  price: number;
  decimals: number;
  changePct: number;
  changeVal: number;
  preMarket?: {
    label: string;
    price: number;
    changePct: number;
    changeVal: number;
  };
  open: number;
  high: number;
  low: number;
  turnover: string;
  accentBar?: boolean;
  updatedAt?: string;
  quoteSource?: string;
}

export const FEATURED_MARKET_BOARD_COUNT = 4;
export const DESKTOP_FEATURED_MARKET_BOARD_COUNT = 8;

export const DEFAULT_BOARD_IDS: string[] = [
  "sse",
  "szse",
  "hsi",
  "spx",
  "chinext",
  "csi300",
  "ixic",
  "dji",
  "ndx",
  "rut",
];

export const DEFAULT_WATCHLIST_IDS: string[] = [
  "etf-159687",
  "etf-581000",
  "idx-ks11",
  "idx-n225",
  "idx-spx",
  "us-tsm",
  "us-nvda",
  "etf-520660",
  "etf-513530",
  "etf-512890",
  "hk-00700",
];

export const MARKET_RANGES: { key: MarketRange; label: string }[] = [
  { key: "1d", label: "分时" },
  { key: "5d", label: "近5日" },
  { key: "1m", label: "日K" },
  { key: "1y", label: "周K" },
  { key: "1M", label: "月K" },
];

type BoardDefinition = Pick<MarketIndexData, "id" | "name" | "shortName" | "code" | "market" | "category"> & { breadthTitle: string };

const BOARD_DEFINITIONS: BoardDefinition[] = [
  { id: "sse", name: "上证指数", shortName: "上证", code: "000001.SH", market: "A股", category: "A股指数", breadthTitle: "A股盘面宽度" },
  { id: "szse", name: "深证成指", shortName: "深成", code: "399001.SZ", market: "A股", category: "A股指数", breadthTitle: "A股盘面宽度" },
  { id: "chinext", name: "创业板指", shortName: "创业板", code: "399006.SZ", market: "A股", category: "A股指数", breadthTitle: "A股盘面宽度" },
  { id: "csi300", name: "沪深300", shortName: "沪深300", code: "000300.SH", market: "A股", category: "A股指数", breadthTitle: "沪深300成分表现" },
  { id: "star50", name: "科创50", shortName: "科创50", code: "000688.SH", market: "A股", category: "A股指数", breadthTitle: "科创50成分表现" },
  { id: "csidiv", name: "中证红利", shortName: "中证红利", code: "000922.CSI", market: "A股", category: "A股指数", breadthTitle: "中证红利成分表现" },
  { id: "hsi", name: "恒生指数", shortName: "恒指", code: "HSI.HK", market: "港股", category: "港美及亚太", breadthTitle: "恒指成分涨跌分布" },
  { id: "hstech", name: "恒生科技", shortName: "恒科", code: "HSTECH.HK", market: "港股", category: "港美及亚太", breadthTitle: "恒生科技成分表现" },
  { id: "ixic", name: "纳斯达克综合指数", shortName: "纳指", code: "IXIC.US", market: "美股", category: "港美及亚太", breadthTitle: "纳斯达克综合指数" },
  { id: "spx", name: "标普 500", shortName: "标普500", code: "SPX.US", market: "美股", category: "港美及亚太", breadthTitle: "标普500成分表现" },
  ...ADDITIONAL_US_INDICES.map(({ id, name, shortName, code }): BoardDefinition => ({
    id, name, shortName, code, market: "美股", category: "港美及亚太", breadthTitle: name,
  })),
  { id: "n225", name: "日经225", shortName: "日经", code: "N225.JP", market: "亚太", category: "港美及亚太", breadthTitle: "日经225成分表现" },
  { id: "ks11", name: "韩国综合", shortName: "韩综", code: "KS11.KR", market: "亚太", category: "港美及亚太", breadthTitle: "KOSPI 成分表现" },
  { id: "sec-semi", name: "半导体板块", shortName: "半导体", code: "BK0917", market: "板块", category: "热门板块", breadthTitle: "半导体板块成分" },
  { id: "sec-ai", name: "人工智能", shortName: "AI板块", code: "BK0800", market: "板块", category: "热门板块", breadthTitle: "人工智能板块成分" },
  { id: "sec-div", name: "低波红利", shortName: "低波红利", code: "H30269", market: "板块", category: "热门板块", breadthTitle: "低波红利成分表现" },
  { id: "sec-ev", name: "新能源车", shortName: "新能源", code: "BK0900", market: "板块", category: "热门板块", breadthTitle: "新能源车板块成分" },
  ...ADDITIONAL_A_SHARE_SECTORS.map(({ id, name, code }): BoardDefinition => ({
    id, name, shortName: name, code, market: "板块", category: "热门板块", breadthTitle: `${name}板块成分`,
  })),
];

export const ALL_MARKET_BOARDS: MarketIndexData[] = BOARD_DEFINITIONS.map(({ breadthTitle, ...board }) => ({
  ...board,
  price: 0,
  prevClose: 0,
  open: 0,
  high: 0,
  low: 0,
  change: 0,
  changePct: 0,
  turnover: "—",
  amplitude: "—",
  turnoverRate: "—",
  peTtm: "—",
  updatedAt: "—",
  quoteMode: "unavailable",
  breadth: { title: breadthTitle, up: 0, flat: 0, down: 0, totalTurnover: "—", leadingSectors: [] },
  series: { "1d": [], "5d": [], "1m": [], "1y": [], "1M": [] },
}));

type WatchlistDefinition = Pick<WatchlistItem, "id" | "name" | "code" | "marketTag" | "group" | "sector" | "decimals" | "accentBar">;

const WATCHLIST_DEFINITIONS: WatchlistDefinition[] = [
  { id: "etf-159687", name: "亚太精选ETF南方", code: "159687", marketTag: "T+0", group: "ETF/基金", sector: "亚太精选", decimals: 3, accentBar: true },
  { id: "etf-581000", name: "大盘成长主动ETF摩根", code: "581000", marketTag: "沪", group: "ETF/基金", sector: "大盘成长", decimals: 3 },
  { id: "idx-ks11", name: "韩国综合", code: "KS11", group: "港股/亚太", sector: "亚太指数", decimals: 2 },
  { id: "idx-n225", name: "日经指数", code: "N225", group: "港股/亚太", sector: "日股宽基", decimals: 2 },
  { id: "idx-spx", name: "标普 500", code: "SPX", group: "美股", sector: "美股大盘", decimals: 2 },
  { id: "us-tsm", name: "台积电", code: "TSM", marketTag: "US", group: "美股", sector: "半导体代工", decimals: 3, accentBar: true },
  { id: "us-nvda", name: "英伟达", code: "NVDA", marketTag: "US", group: "美股", sector: "AI算力芯片", decimals: 3, accentBar: true },
  { id: "etf-520660", name: "港股通央企红利ETF南方", code: "520660", marketTag: "T+0", group: "红利低波", sector: "港股红利", decimals: 3 },
  { id: "etf-513530", name: "港股通红利ETF华泰柏瑞", code: "513530", marketTag: "T+0", group: "红利低波", sector: "港股红利", decimals: 3 },
  { id: "etf-512890", name: "红利低波ETF华泰柏瑞", code: "512890", marketTag: "沪", group: "红利低波", sector: "低波红利", decimals: 3 },
  { id: "hk-00700", name: "腾讯控股", code: "00700", marketTag: "HK", group: "港股/亚太", sector: "港股科技", decimals: 2 },
  { id: "etf-513100", name: "纳指ETF国泰", code: "513100", marketTag: "T+0", group: "ETF/基金", sector: "纳斯达克100", decimals: 3 },
  { id: "etf-513500", name: "标普500ETF博时", code: "513500", marketTag: "T+0", group: "ETF/基金", sector: "标普500", decimals: 3 },
  { id: "cn-600887", name: "伊利股份", code: "600887", marketTag: "沪", group: "A股", sector: "必选消费", decimals: 2 },
  { id: "cn-600900", name: "长江电力", code: "600900", marketTag: "沪", group: "红利低波", sector: "水电高息", decimals: 2 },
  { id: "cn-300750", name: "宁德时代", code: "300750", marketTag: "深", group: "A股", sector: "动力电池", decimals: 2 },
  { id: "cn-688981", name: "中芯国际", code: "688981", marketTag: "沪", group: "A股", sector: "半导体代工", decimals: 2 },
  { id: "us-aapl", name: "苹果", code: "AAPL", marketTag: "US", group: "美股", sector: "消费电子", decimals: 3 },
  { id: "us-msft", name: "微软", code: "MSFT", marketTag: "US", group: "美股", sector: "云计算AI", decimals: 3 },
  { id: "hk-09988", name: "阿里巴巴-W", code: "09988", marketTag: "HK", group: "港股/亚太", sector: "港股科技", decimals: 2 },
];

export const ALL_WATCHLIST_CATALOG: WatchlistItem[] = WATCHLIST_DEFINITIONS.map((item) => ({
  ...item, price: 0, changePct: 0, changeVal: 0, open: 0, high: 0, low: 0, turnover: "—",
}));
