import { stockBasicsLessons, type StockBasicsLesson } from "./catalog";

export type MicroTipContext =
  | "instrument:etf"
  | "instrument:stock"
  | "instrument:fund"
  | "thermometer"
  | "ledger";

export interface ContextMicroTipConfig {
  id: MicroTipContext;
  eyebrow: string;
  lessonSlugs: readonly string[];
}

export interface LessonPracticeAction {
  badge: string;
  title: string;
  description: string;
  ctaLabel: string;
  href: string;
}

const LESSON_BY_SLUG = new Map<string, StockBasicsLesson>(
  stockBasicsLessons.map((lesson) => [lesson.slug, lesson]),
);

const CONTEXT_CONFIGS: Readonly<Record<MicroTipContext, ContextMicroTipConfig>> = {
  "instrument:etf": {
    id: "instrument:etf",
    eyebrow: "ETF 微课堂",
    lessonSlugs: ["etf-nav-and-tracking", "stock-indexes"],
  },
  "instrument:stock": {
    id: "instrument:stock",
    eyebrow: "个股微课堂",
    lessonSlugs: ["reading-a-candlestick", "market-cap-and-float", "comparing-price-to-earnings"],
  },
  "instrument:fund": {
    id: "instrument:fund",
    eyebrow: "基金微课堂",
    lessonSlugs: ["returns-and-compounding", "diversification-and-correlation"],
  },
  thermometer: {
    id: "thermometer",
    eyebrow: "估值微课堂",
    lessonSlugs: ["comparing-price-to-earnings", "price-to-book", "dividends-and-adjusted-prices"],
  },
  ledger: {
    id: "ledger",
    eyebrow: "账本微课堂",
    lessonSlugs: ["diversification-and-correlation", "drawdown-and-recovery", "costs-and-net-return"],
  },
};

export function getMicroTipLessons(context: MicroTipContext): {
  eyebrow: string;
  lessons: StockBasicsLesson[];
} {
  const cfg = CONTEXT_CONFIGS[context];
  const lessons = cfg.lessonSlugs
    .map((slug) => LESSON_BY_SLUG.get(slug))
    .filter((item): item is StockBasicsLesson => Boolean(item));
  return { eyebrow: cfg.eyebrow, lessons };
}

export function lessonHref(slug: string): string {
  return `/me/stock-basics?lesson=${encodeURIComponent(slug)}`;
}

const PRACTICE_ACTIONS: Readonly<Record<string, LessonPracticeAction>> = {
  "what-is-a-stock": {
    badge: "学完实战一步",
    title: "去搜索一只你熟悉的公司看看实时行情",
    description: "结合刚学完的股价与公司股权概念，打开真实标的详情页观察价格与最新动态。",
    ctaLabel: "去全局搜索",
    href: "/search?q=600519",
  },
  "market-cap-and-float": {
    badge: "学完实战一步",
    title: "对比头部宽基龙头与成长股的体量差异",
    description: "进入标的详情查看代码、市场标签与历史走势，建立对公司规模的直观认知。",
    ctaLabel: "看贵州茅台详情",
    href: "/instrument/sh600519",
  },
  "bid-ask-and-spread": {
    badge: "学完实战一步",
    title: "在分时图中观察真实成交与盘口变化",
    description: "打开高流动性宽基 ETF 的分时走势，感受盘中成交密集度与价差影响。",
    ctaLabel: "看沪深300ETF",
    href: "/instrument/sh510300",
  },
  "orders-and-execution": {
    badge: "学完实战一步",
    title: "前往自选列表跟踪关注标的的盘中波动",
    description: "把感兴趣的股票或 ETF 加入全市场自选，先观察再动手。",
    ctaLabel: "打开我的自选",
    href: "/market?tab=watchlist",
  },
  "reading-a-candlestick": {
    badge: "学完实战一步",
    title: "切换到日 K / 周 K 实战拆解真实 K 线",
    description: "用刚学到的开高低收四要素，打开标的详情页逐根查看历史 K 线形态。",
    ctaLabel: "实战看日 K 线",
    href: "/instrument/sh600519",
  },
  "volume-and-turnover": {
    badge: "学完实战一步",
    title: "在大盘走势中对照成交量与价格波动",
    description: "查看核心指数的日内分时与量能变化，区分放量突破与缩量整理。",
    ctaLabel: "查看大盘走势",
    href: "/market",
  },
  "returns-and-compounding": {
    badge: "学完实战一步",
    title: "在账本里记录成本价，追踪真实复利收益",
    description: "支持按金额和持有收益反算份额与成本，自动核算累计收益率。",
    ctaLabel: "去我的账本",
    href: "/ledger",
  },
  "dividends-and-adjusted-prices": {
    badge: "学完实战一步",
    title: "查看红利低波指数的长期股息率与估值温度",
    description: "把分红与股息率放到 5~10 年历史估值分位里观察，看清红利策略所处位置。",
    ctaLabel: "打开估值温度计",
    href: "/market?tab=thermometer",
  },
  "reports-and-announcements": {
    badge: "学完实战一步",
    title: "去首页按「仅官方」筛选交易所与监管公告",
    description: "直达港交所披露易、巨潮资讯与 SEC 8-K 等一手信源，核对原始公告。",
    ctaLabel: "看首页精选要闻",
    href: "/",
  },
  "income-statement": {
    badge: "学完实战一步",
    title: "结合公司公告与财报研报跟踪盈利变化",
    description: "去首页查看「我的持仓」动态流，及时捕捉持仓公司的业绩预告与财报点评。",
    ctaLabel: "看我的持仓动态",
    href: "/?view=portfolio",
  },
  "balance-sheet": {
    badge: "学完实战一步",
    title: "搜索你关注的上市公司查看关联公告",
    description: "在标的详情页下方直接浏览近 14 天相关公告与一手财经动态。",
    ctaLabel: "去搜索标的",
    href: "/search",
  },
  "cash-flow-statement": {
    badge: "学完实战一步",
    title: "关注高自由现金流红利代表 ETF",
    description: "查看红利低波 ETF 的前十大重仓股与近期净值走势。",
    ctaLabel: "看红利低波ETF",
    href: "/instrument/sh512890",
  },
  "receivables-and-inventory": {
    badge: "学完实战一步",
    title: "查看制造业与科技龙头标的详情",
    description: "打开宁德时代详情页，结合近期行业动态观察基本面变化。",
    ctaLabel: "看宁德时代详情",
    href: "/instrument/sz300750",
  },
  "return-on-equity": {
    badge: "学完实战一步",
    title: "查看大盘宽基估值温度与长期盈利中枢",
    description: "对比沪深300、中证红利等指数的 PE 与历史分位，辅助判断估值性价比。",
    ctaLabel: "查看估值温度",
    href: "/market?tab=thermometer",
  },
  "comparing-price-to-earnings": {
    badge: "学完实战一步",
    title: "用估值温度计对比主流指数的长期市盈率分位",
    description: "把刚学完的市盈率比较法用到真实市场：查看 10 只主流指数近 5~10 年估值位置。",
    ctaLabel: "打开估值温度计",
    href: "/market?tab=thermometer",
  },
  "price-to-book": {
    badge: "学完实战一步",
    title: "在估值温度计中结合 PE / PB 看周期与宽基冷热",
    description: "查看多只宽基与红利指数的估值温度曲线，理解不同资产的估值锚。",
    ctaLabel: "查看估值温度",
    href: "/market?tab=thermometer",
  },
  "price-to-sales": {
    badge: "学完实战一步",
    title: "观察高成长科技指数的估值温度与代表 ETF",
    description: "查看纳斯达克100、科创50等成长方向的历史估值区间与对应 ETF。",
    ctaLabel: "去估值温度计",
    href: "/market?tab=thermometer",
  },
  "stock-indexes": {
    badge: "学完实战一步",
    title: "打开估值温度计，一次看清主流宽基与策略指数",
    description: "从沪深300到红利低波、恒生科技与标普500，直达各指数的代表 ETF。",
    ctaLabel: "探索指数温度",
    href: "/market?tab=thermometer",
  },
  "etf-nav-and-tracking": {
    badge: "学完实战一步",
    title: "打开宽基或红利 ETF 详情页，核对前十大重仓股",
    description: "查看代表 ETF 的最新价格、日 K 走势与披露重仓股，并可一键加入自选。",
    ctaLabel: "看红利低波ETF",
    href: "/instrument/sh512890",
  },
  "diversification-and-correlation": {
    badge: "学完实战一步",
    title: "去账本做一次「持仓穿透诊断」，检查隐性重仓重叠",
    description: "合并你的直持股票与多只基金的前十大重仓股，一眼看出是否全押同一批票。",
    ctaLabel: "去做穿透诊断",
    href: "/ledger",
  },
  "drawdown-and-recovery": {
    badge: "学完实战一步",
    title: "在账本收益日历里复盘近 30 天逐日盈亏波动",
    description: "查看历史收盘与净值回溯核算的逐日涨跌，直观理解组合回撤节奏。",
    ctaLabel: "查看收益日历",
    href: "/ledger",
  },
  "costs-and-net-return": {
    badge: "学完实战一步",
    title: "补全账本持仓成本价，核对真实持有收益率",
    description: "对照券商或基金平台录入成本，看清扣除波动后的真实累计盈亏。",
    ctaLabel: "管理我的账本",
    href: "/ledger",
  },
  "leverage-and-margin": {
    badge: "学完实战一步",
    title: "在账本中检查单一标的仓位占比与集中度",
    description: "保持合理分散与安全边际，避免单一资产过度暴露。",
    ctaLabel: "检查持仓仓位",
    href: "/ledger",
  },
  "checking-investment-information": {
    badge: "学完实战一步",
    title: "回到首页用一手官方信源核对市场消息",
    description: "优先查看带「官方」标识的交易所公告与央行监管原文，远离失真传闻。",
    ctaLabel: "查看一手资讯",
    href: "/",
  },
};

export function getLessonPracticeAction(slug: string): LessonPracticeAction {
  return (
    PRACTICE_ACTIONS[slug] ?? {
      badge: "学完实战一步",
      title: "回到市场行情与账本，把知识用到真实标的里",
      description: "查看估值温度、跟踪自选或在账本里做一次持仓穿透诊断。",
      ctaLabel: "查看估值温度",
      href: "/market?tab=thermometer",
    }
  );
}
