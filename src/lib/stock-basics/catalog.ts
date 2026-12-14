export const stockBasicsLessons = [
  {
    slug: "what-is-a-stock",
    title: "股票到底是什么",
    description: "理解买入股票后持有什么，以及股价和公司市值的关系。",
  },
  {
    slug: "market-cap-and-float",
    title: "总市值和流通市值",
    description: "分清总股本与流通股本，学会比较公司规模。",
  },
  {
    slug: "bid-ask-and-spread",
    title: "买一、卖一与买卖价差",
    description: "读懂行情里的报价、挂单数量和最近成交价。",
  },
  {
    slug: "orders-and-execution",
    title: "委托、撮合与成交",
    description: "比较限价委托和市价委托，理解部分成交。",
  },
  {
    slug: "reading-a-candlestick",
    title: "怎么看懂一根 K 线",
    description: "从开盘、最高、最低、收盘四个价格读懂一根 K 线。",
  },
  {
    slug: "volume-and-turnover",
    title: "成交量、成交额和换手率",
    description: "用三个指标区分成交股数、交易金额与流通规模。",
  },
  {
    slug: "returns-and-compounding",
    title: "涨跌幅与复利",
    description: "搞懂收益率的计算基数及多期涨跌如何累积。",
  },
  {
    slug: "dividends-and-adjusted-prices",
    title: "现金分红、除息与复权",
    description: "用一个分红例子理解除息，并选对行情图的价格口径。",
  },
  {
    slug: "reports-and-announcements",
    title: "年报与上市公司公告",
    description: "学会找原始披露，核对报告期间、数据口径和风险。",
  },
  {
    slug: "income-statement",
    title: "利润表、毛利率和净利率",
    description: "沿着收入、成本与费用拆解利润怎样形成。",
  },
  {
    slug: "balance-sheet",
    title: "资产负债表",
    description: "读懂资产、负债和权益，识别短期偿债压力。",
  },
  {
    slug: "cash-flow-statement",
    title: "现金流量表",
    description: "区分经营、投资和筹资现金流，理解利润与现金的差异。",
  },
  {
    slug: "receivables-and-inventory",
    title: "应收账款、存货与资金占用",
    description: "从回款与存货周转观察经营资金去了哪里。",
  },
  {
    slug: "return-on-equity",
    title: "净资产收益率 ROE",
    description: "理解净资产的盈利效率，辨认利润率、周转和杠杆的作用。",
  },
  {
    slug: "comparing-price-to-earnings",
    title: "用市盈率做比较",
    description: "学会计算市盈率，识别比较时容易忽略的口径差异。",
  },
  {
    slug: "price-to-book",
    title: "市净率与账面价值",
    description: "计算市净率，并从资产质量和盈利能力理解差异。",
  },
  {
    slug: "price-to-sales",
    title: "市销率与利润率",
    description: "用市销率对比收入规模，核查收入能转化成多少利润。",
  },
  {
    slug: "stock-indexes",
    title: "股票指数是怎么编的",
    description: "理解指数样本、权重，以及价格指数与全收益指数。",
  },
  {
    slug: "etf-nav-and-tracking",
    title: "ETF 净值、折溢价与跟踪",
    description: "分清基金份额净值、交易价格和标的指数表现。",
  },
  {
    slug: "diversification-and-correlation",
    title: "分散投资与相关性",
    description: "从行业与持仓重叠看集中风险，理解相关性会变化。",
  },
  {
    slug: "drawdown-and-recovery",
    title: "最大回撤与回本涨幅",
    description: "用净值路径计算最大回撤，了解下跌后回本要涨多少。",
  },
  {
    slug: "costs-and-net-return",
    title: "交易成本与实际收益",
    description: "用资金流水核算扣除费用后的收益，并识别价差成本。",
  },
  {
    slug: "leverage-and-margin",
    title: "杠杆、利息与强制平仓",
    description: "用借款买入的例子看懂损益如何被放大。",
  },
  {
    slug: "checking-investment-information",
    title: "辨别荐股陷阱与核对信息",
    description: "识别保证收益、虚假截图与催促转账，学会核对信息源。",
  },
] as const;

export type StockBasicsLesson = (typeof stockBasicsLessons)[number];

export const stockBasicsPreviewLessons = stockBasicsLessons.slice(0, 3);

export interface StockBasicsLessonContent {
  sections: { title: string; paragraphs: string[] }[];
  exercise?: { kind: "candlestick"; open: number; high: number; low: number; close: number }
    | { kind: "price-to-earnings"; price: number; earningsPerShare: number };
}
