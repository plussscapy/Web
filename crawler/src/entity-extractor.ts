export type EntityType = "symbol" | "theme" | "market";

export interface ExtractedEntity {
  entityType: EntityType;
  entityKey: string;
  matchSource: "rule";
}

export interface EntityExtractionInput {
  title: string;
  subtitle?: string | null;
  excerpt?: string | null;
  channel?: string | null;
  filingType?: string | null;
  sourceId?: string | null;
}

export const THEME_LABELS: Readonly<Record<string, string>> = {
  "theme:dividend": "红利高股息",
  "theme:semiconductor": "半导体芯片",
  "theme:ai": "人工智能算力",
  "theme:fed": "美联储与通胀",
  "theme:ev": "新能源与智驾",
  "theme:consumer": "大消费白酒",
  "theme:pharma": "创新药医疗",
  "theme:resources": "黄金有色资源",
  "theme:finance": "大金融与流动性",
  "theme:china_macro": "国内宏观政策",
};

export const MARKET_LABELS: Readonly<Record<string, string>> = {
  "market:cn": "A股市场",
  "market:hk": "港股市场",
  "market:us": "美股市场",
  "market:macro": "全球宏观",
};

interface SymbolRule {
  symbols: readonly string[];
  aliases: readonly string[];
  /** Case-insensitive word-boundary aliases for English names/tickers */
  wordAliases?: readonly string[];
}

const SYMBOL_RULES: readonly SymbolRule[] = [
  // A-share leaders (and A+H dual listings where relevant)
  { symbols: ["sh600519"], aliases: ["贵州茅台", "茅台集团", "飞天茅台"] },
  { symbols: ["sz000858"], aliases: ["五粮液"] },
  { symbols: ["sz000568"], aliases: ["泸州老窖"] },
  { symbols: ["sh600809"], aliases: ["山西汾酒"] },
  { symbols: ["sz002304"], aliases: ["洋河股份"] },
  { symbols: ["sz300750"], aliases: ["宁德时代"], wordAliases: ["CATL"] },
  { symbols: ["sz002594", "hk01211"], aliases: ["比亚迪", "比亚迪股份"] },
  { symbols: ["sh600036", "hk03968"], aliases: ["招商银行"] },
  { symbols: ["sh601398", "hk01398"], aliases: ["工商银行"] },
  { symbols: ["sh601939", "hk00939"], aliases: ["建设银行"] },
  { symbols: ["sh601288", "hk01288"], aliases: ["农业银行"] },
  { symbols: ["sh601988", "hk03988"], aliases: ["中国银行"] },
  { symbols: ["sh601166"], aliases: ["兴业银行"] },
  { symbols: ["sh601318", "hk02318"], aliases: ["中国平安"] },
  { symbols: ["sh601601", "hk02601"], aliases: ["中国太保"] },
  { symbols: ["sh601628", "hk02628"], aliases: ["中国人寿"] },
  { symbols: ["sh600900"], aliases: ["长江电力"] },
  { symbols: ["sh601088", "hk01088"], aliases: ["中国神华"] },
  { symbols: ["sh601225"], aliases: ["陕西煤业"] },
  { symbols: ["sh600941", "hk00941"], aliases: ["中国移动"] },
  { symbols: ["sh601728", "hk00728"], aliases: ["中国电信"] },
  { symbols: ["sh600050", "hk00762"], aliases: ["中国联通"] },
  { symbols: ["sh600938", "hk00883"], aliases: ["中国海油", "中海油"] },
  { symbols: ["sh601857", "hk00857"], aliases: ["中国石油", "中石油"] },
  { symbols: ["sh600028", "hk00386"], aliases: ["中国石化", "中石化"] },
  { symbols: ["sh601899", "hk02899"], aliases: ["紫金矿业"] },
  { symbols: ["sh603993", "hk03993"], aliases: ["洛阳钼业"] },
  { symbols: ["sh600547", "hk01787"], aliases: ["山东黄金"] },
  { symbols: ["sh688981", "hk00981"], aliases: ["中芯国际"], wordAliases: ["SMIC"] },
  { symbols: ["sh688256"], aliases: ["寒武纪"] },
  { symbols: ["sh688041"], aliases: ["海光信息"] },
  { symbols: ["sz300308"], aliases: ["中际旭创"] },
  { symbols: ["sz300502"], aliases: ["新易盛"] },
  { symbols: ["sz300394"], aliases: ["天孚通信"] },
  { symbols: ["sh601138"], aliases: ["工业富联"] },
  { symbols: ["sz002475"], aliases: ["立讯精密"] },
  { symbols: ["sz002371"], aliases: ["北方华创"] },
  { symbols: ["sh688012"], aliases: ["中微公司"] },
  { symbols: ["sh603501"], aliases: ["韦尔股份"] },
  { symbols: ["sh603986"], aliases: ["兆易创新"] },
  { symbols: ["sh688008"], aliases: ["澜起科技"] },
  { symbols: ["sz300760"], aliases: ["迈瑞医疗"] },
  { symbols: ["sh600276"], aliases: ["恒瑞医药"] },
  { symbols: ["sh603259", "hk02359"], aliases: ["药明康德"] },
  { symbols: ["sh600436"], aliases: ["片仔癀"] },
  { symbols: ["sz300015"], aliases: ["爱尔眼科"] },
  { symbols: ["sz000333", "hk00300"], aliases: ["美的集团"] },
  { symbols: ["sz000651"], aliases: ["格力电器"] },
  { symbols: ["sh600690", "hk06690"], aliases: ["海尔智家"] },
  { symbols: ["sh600887"], aliases: ["伊利股份"] },
  { symbols: ["sh603288"], aliases: ["海天味业"] },
  { symbols: ["sz002714"], aliases: ["牧原股份"] },
  { symbols: ["sh601012"], aliases: ["隆基绿能"] },
  { symbols: ["sz300274"], aliases: ["阳光电源"] },
  { symbols: ["sh600438"], aliases: ["通威股份"] },
  { symbols: ["sz300059"], aliases: ["东方财富"] },
  { symbols: ["sh600030", "hk06030"], aliases: ["中信证券"] },
  { symbols: ["sh601688", "hk06886"], aliases: ["华泰证券"] },
  { symbols: ["sz002352", "hk06936"], aliases: ["顺丰控股"] },
  { symbols: ["sh600309"], aliases: ["万华化学"] },
  { symbols: ["sh600031"], aliases: ["三一重工"] },
  { symbols: ["sh600660", "hk03606"], aliases: ["福耀玻璃"] },
  { symbols: ["sh601127"], aliases: ["赛力斯"] },
  { symbols: ["sz002230"], aliases: ["科大讯飞"] },
  { symbols: ["sh688111"], aliases: ["金山办公"] },
  { symbols: ["sz002415"], aliases: ["海康威视"] },
  { symbols: ["sz000063", "hk00763"], aliases: ["中兴通讯"] },
  { symbols: ["sh601919", "hk01919"], aliases: ["中远海控"] },
  { symbols: ["sh601816"], aliases: ["京沪高铁"] },
  // HK leaders
  { symbols: ["hk00700"], aliases: ["腾讯控股", "腾讯"], wordAliases: ["Tencent"] },
  { symbols: ["hk09988"], aliases: ["阿里巴巴", "阿里集团", "阿里云"], wordAliases: ["Alibaba"] },
  { symbols: ["hk03690"], aliases: ["美团"], wordAliases: ["Meituan"] },
  { symbols: ["hk01810"], aliases: ["小米集团", "小米汽车", "小米"], wordAliases: ["Xiaomi"] },
  { symbols: ["hk09618"], aliases: ["京东集团", "京东"], wordAliases: ["JD.com"] },
  { symbols: ["hk09999"], aliases: ["网易"], wordAliases: ["NetEase"] },
  { symbols: ["hk01024"], aliases: ["快手"], wordAliases: ["Kuaishou"] },
  { symbols: ["hk09961"], aliases: ["携程集团", "携程"], wordAliases: ["Trip.com"] },
  { symbols: ["hk09888"], aliases: ["百度集团", "百度"], wordAliases: ["Baidu"] },
  { symbols: ["hk00005"], aliases: ["汇丰控股", "汇丰"], wordAliases: ["HSBC"] },
  { symbols: ["hk01299"], aliases: ["友邦保险"], wordAliases: ["AIA"] },
  { symbols: ["hk00388"], aliases: ["港交所", "香港交易所"], wordAliases: ["HKEX"] },
  { symbols: ["hk02015"], aliases: ["理想汽车"] },
  { symbols: ["hk09868"], aliases: ["小鹏汽车"] },
  { symbols: ["hk09866"], aliases: ["蔚来汽车", "蔚来"] },
  { symbols: ["hk09633"], aliases: ["农夫山泉"] },
  { symbols: ["hk09992"], aliases: ["泡泡玛特"] },
  { symbols: ["hk02020"], aliases: ["安踏体育"] },
  { symbols: ["hk00175"], aliases: ["吉利汽车"] },
  { symbols: ["hk00288"], aliases: ["万洲国际"] },
  { symbols: ["hk02269"], aliases: ["药明生物"] },
  // US leaders
  { symbols: ["usNVDA"], aliases: ["英伟达"], wordAliases: ["NVIDIA"] },
  { symbols: ["usAAPL"], aliases: ["苹果公司", "苹果"], wordAliases: ["Apple"] },
  { symbols: ["usMSFT"], aliases: ["微软"], wordAliases: ["Microsoft"] },
  { symbols: ["usGOOGL"], aliases: ["谷歌", "字母表"], wordAliases: ["Google", "Alphabet"] },
  { symbols: ["usAMZN"], aliases: ["亚马逊"], wordAliases: ["Amazon"] },
  { symbols: ["usMETA"], aliases: ["脸书"], wordAliases: ["Meta"] },
  { symbols: ["usTSLA"], aliases: ["特斯拉"], wordAliases: ["Tesla"] },
  { symbols: ["usAVGO"], aliases: ["博通"], wordAliases: ["Broadcom"] },
  { symbols: ["usTSM"], aliases: ["台积电"], wordAliases: ["TSMC"] },
  { symbols: ["usAMD"], aliases: ["超威半导体"], wordAliases: ["AMD"] },
  { symbols: ["usASML"], aliases: ["阿斯麦"], wordAliases: ["ASML"] },
  { symbols: ["usBRK.B"], aliases: ["伯克希尔"], wordAliases: ["Berkshire"] },
  { symbols: ["usLLY"], aliases: ["礼来"], wordAliases: ["Eli Lilly"] },
  { symbols: ["usNFLX"], aliases: ["奈飞"], wordAliases: ["Netflix"] },
  { symbols: ["usORCL"], aliases: ["甲骨文"], wordAliases: ["Oracle"] },
  { symbols: ["usINTC"], aliases: ["英特尔"], wordAliases: ["Intel"] },
  { symbols: ["usQCOM"], aliases: ["高通"], wordAliases: ["Qualcomm"] },
  { symbols: ["usPDD"], aliases: ["拼多多"], wordAliases: ["PDD", "Temu"] },
  { symbols: ["usMU"], aliases: ["美光科技", "美光"], wordAliases: ["Micron"] },
  { symbols: ["usARM"], aliases: ["安谋"], wordAliases: ["Arm Holdings"] },
  // Popular broad & strategy ETFs
  { symbols: ["sh512890"], aliases: ["红利低波ETF", "红利低波"] },
  { symbols: ["sh513100"], aliases: ["纳指ETF", "纳指100ETF"] },
  { symbols: ["sh513500"], aliases: ["标普500ETF"] },
  { symbols: ["sh510300"], aliases: ["沪深300ETF"] },
  { symbols: ["sh588000"], aliases: ["科创50ETF"] },
  { symbols: ["sh513180"], aliases: ["恒生科技ETF"] },
  { symbols: ["sz159915"], aliases: ["创业板ETF"] },
  { symbols: ["sh518880"], aliases: ["黄金ETF"] },
];

interface ThemeRule {
  key: string;
  keywords: readonly string[];
  wordKeywords?: readonly string[];
}

const THEME_RULES: readonly ThemeRule[] = [
  {
    key: "theme:dividend",
    keywords: ["红利", "高股息", "央企分红", "股息率", "特别分红", "中证红利", "红利低波", "分红派息", "现金分红"],
  },
  {
    key: "theme:semiconductor",
    keywords: ["半导体", "芯片", "光刻机", "晶圆", "存储芯片", "封测", "集成电路", "算力芯片", "国产替代"],
    wordKeywords: ["HBM", "GPU", "CPU", "DRAM", "NAND", "TSMC", "ASML", "NVIDIA", "AMD"],
  },
  {
    key: "theme:ai",
    keywords: ["人工智能", "大模型", "算力", "智算", "数据中心", "人形机器人", "具身智能", "智能体", "光模块", "液冷"],
    wordKeywords: ["AI", "AIGC", "OpenAI", "DeepSeek", "Claude", "Gemini", "LLM", "AI Agent"],
  },
  {
    key: "theme:fed",
    keywords: ["美联储", "降息", "加息", "鲍威尔", "非农", "美债收益率", "缩表", "美国通胀", "点阵图", "联邦基金利率"],
    wordKeywords: ["FOMC", "CPI", "PCE", "Fed"],
  },
  {
    key: "theme:ev",
    keywords: ["新能源车", "新能源汽车", "电动车", "锂电", "动力电池", "固态电池", "自动驾驶", "智能驾驶", "充电桩", "光伏", "储能"],
  },
  {
    key: "theme:consumer",
    keywords: ["白酒", "消费复苏", "社零", "免税", "以旧换新", "食品饮料", "家电消费", "必选消费", "促消费"],
  },
  {
    key: "theme:pharma",
    keywords: ["创新药", "生物医药", "医保谈判", "集采", "医疗器械", "减肥药", "仿制药", "临床试验"],
    wordKeywords: ["GLP-1", "ADC", "FDA"],
  },
  {
    key: "theme:resources",
    keywords: ["黄金", "金价", "原油", "油价", "铜价", "有色金属", "煤炭", "稀土", "大宗商品", "白银", "铁矿石"],
    wordKeywords: ["OPEC"],
  },
  {
    key: "theme:finance",
    keywords: ["降准", "社融", "险资", "中长期资金", "国有大行", "券商并购", "净息差", "货币政策"],
    wordKeywords: ["LPR", "MLF"],
  },
  {
    key: "theme:china_macro",
    keywords: ["国务院", "发改委", "财政部", "央行", "稳增长", "化债", "特别国债", "政治局会议", "经济工作会议", "政府工作报告"],
    wordKeywords: ["PMI"],
  },
];

const NON_TICKER_WORDS = new Set([
  "AI", "AM", "API", "APP", "BOJ", "CEO", "CFO", "CN", "CNY", "CPI", "CPU",
  "DRAM", "ECB", "EPS", "ETF", "EU", "EUR", "EV", "FDA", "FED", "FOMC", "GDP",
  "GLP", "GPU", "HBM", "HK", "HKD", "IPO", "IT", "JP", "JPY", "KR", "LLM",
  "LPR", "MLF", "NAND", "NAV", "NYSE", "OPEC", "PB", "PC", "PCE", "PE", "PM",
  "PMI", "PS", "PV", "QDII", "QOQ", "REIT", "ROE", "SAAS", "SDK", "SEC", "SH",
  "SZ", "TV", "UK", "US", "USA", "USD", "YOY",
]);

const KNOWN_TICKERS = new Set(SYMBOL_RULES.flatMap(rule =>
  rule.symbols.filter(symbol => symbol.startsWith("us")).map(symbol => symbol.slice(2))
));

function cnPrefixForSixDigit(code: string): "sh" | "sz" | "bj" | null {
  if (/^(?:600|601|603|605|688|689|5[1268]\d)\d{3}$/.test(code)) {
    return "sh";
  }
  if (/^(?:000|001|002|003|300|301|159)\d{3}$/.test(code)) {
    return "sz";
  }
  if (/^(?:430|830|831|832|833|834|835|836|837|838|839|870|871|872|873|920)\d{3}$/.test(code)) {
    return "bj";
  }
  return null;
}

const wordRegexCache = new Map<string, RegExp>();

function wordBoundaryRegex(term: string): RegExp {
  let cached = wordRegexCache.get(term);
  if (!cached) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    cached = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, "i");
    wordRegexCache.set(term, cached);
  }
  return cached;
}

export function extractArticleEntities(input: EntityExtractionInput): ExtractedEntity[] {
  const rawText = [input.title, input.subtitle ?? "", input.excerpt ?? "", input.filingType ?? ""]
    .filter(Boolean)
    .join(" ");
  if (!rawText.trim()) return [];

  const text = rawText.normalize("NFKC");
  const lower = text.toLowerCase();
  const entities = new Map<string, ExtractedEntity>();

  const add = (entityType: EntityType, entityKey: string) => {
    const mapKey = `${entityType}:${entityKey}`;
    if (!entities.has(mapKey)) {
      entities.set(mapKey, { entityType, entityKey, matchSource: "rule" });
    }
  };

  // 1. Explicit prefixed CN / HK / Fund codes (e.g. sh600519, SH:600519, 600519.SH, 00700.HK, fund110011)
  for (const match of text.matchAll(/(?<![a-z0-9])(sh|sz|bj)[.: ]?(\d{6})(?![0-9])/gi)) {
    add("symbol", `${match[1].toLowerCase()}${match[2]}`);
  }
  for (const match of text.matchAll(/(?<![0-9])(\d{6})\.(SH|SZ|BJ)(?![a-z0-9])/gi)) {
    add("symbol", `${match[2].toLowerCase()}${match[1]}`);
  }
  for (const match of text.matchAll(/(?<![a-z0-9])fund[.: ]?(\d{6})(?![0-9])/gi)) {
    add("symbol", `fund${match[1]}`);
  }
  for (const match of text.matchAll(/(?<![a-z0-9])hk[.: ]?(\d{4,5})(?![0-9])/gi)) {
    add("symbol", `hk${match[1].padStart(5, "0")}`);
  }
  for (const match of text.matchAll(/(?<![0-9])(\d{4,5})\.HK(?![a-z0-9])/gi)) {
    add("symbol", `hk${match[1].padStart(5, "0")}`);
  }

  // Standalone codes need either a recognisable exchange range or explicit fund context.
  for (const match of text.matchAll(/(?<![a-z0-9.])(\d{6})(?![a-z0-9]|\.\d)/gi)) {
    const code = match[1];
    const before = text.slice(Math.max(0, match.index! - 16), match.index);
    if (/(?:场外基金|基金代码|基金|fund)[:.\s(]*$/i.test(before)) {
      add("symbol", `fund${code}`);
    } else if (!/(?:sh|sz|bj)[:.\s]*$/i.test(before) && !/^\.(SH|SZ|BJ)/i.test(text.slice(match.index! + 6))) {
      const prefix = cnPrefixForSixDigit(code);
      if (prefix) add("symbol", `${prefix}${code}`);
      else if (/^(?:00[4-9]|01\d|02\d|110|16\d)\d{3}$/.test(code)) add("symbol", `fund${code}`);
    }
  }

  // HK codes need context when no exchange is given.
  const isHkContext =
    input.channel === "港股" ||
    input.sourceId === "hkexnews" ||
    /港股|港交所|联交所|港元/.test(text);
  if (isHkContext) {
    for (const match of text.matchAll(/(?<![a-z0-9.])(0\d{4})(?![a-z0-9]|\.\d)/gi)) {
      add("symbol", `hk${match[1]}`);
    }
  }

  // 4. Explicit US tickers ($NVDA, NASDAQ:NVDA, NYSE:TSM, US:AAPL)
  for (const match of text.matchAll(/(?:(?<![a-z0-9])(?:NASDAQ|NYSE|AMEX|US)[.: ]+|\$)([A-Z]{1,5}(?:\.[A-Z])?)(?![a-z0-9])/g)) {
    const ticker = match[1].toUpperCase();
    if (!NON_TICKER_WORDS.has(ticker)) {
      add("symbol", `us${ticker}`);
    }
  }

  // Unprefixed English tokens must be known tickers, not arbitrary abbreviations.
  for (const match of text.matchAll(/(?<![a-zA-Z0-9])(?:us)?([A-Z]{2,5}(?:\.[A-Z])?)(?![a-zA-Z0-9])/g)) {
    if (KNOWN_TICKERS.has(match[1])) add("symbol", `us${match[1]}`);
  }

  // 5. High-frequency company & ETF alias dictionary
  for (const rule of SYMBOL_RULES) {
    const hitAlias = rule.aliases.some((alias) => lower.includes(alias.toLowerCase()));
    const hitWord = !hitAlias && Boolean(rule.wordAliases?.some((alias) => wordBoundaryRegex(alias).test(text)));
    if (hitAlias || hitWord) {
      for (const sym of rule.symbols) {
        add("symbol", sym);
      }
    }
  }

  // 6. Theme rules
  for (const rule of THEME_RULES) {
    const hitKw = rule.keywords.some((kw) => lower.includes(kw.toLowerCase()));
    const hitWord = !hitKw && Boolean(rule.wordKeywords?.some((kw) => wordBoundaryRegex(kw).test(text)));
    if (hitKw || hitWord) {
      add("theme", rule.key);
    }
  }

  // 7. Market tags from channel and matched symbols
  if (input.channel === "A股") add("market", "market:cn");
  else if (input.channel === "港股") add("market", "market:hk");
  else if (input.channel === "美股") add("market", "market:us");
  else if (input.channel === "宏观政策") add("market", "market:macro");

  // Also infer market tags from extracted symbols for cross-channel filings/reports
  for (const entity of entities.values()) {
    if (entity.entityType !== "symbol") continue;
    if (/^(?:sh|sz|bj|fund)/.test(entity.entityKey)) add("market", "market:cn");
    else if (entity.entityKey.startsWith("hk")) add("market", "market:hk");
    else if (entity.entityKey.startsWith("us")) add("market", "market:us");
  }

  if (entities.has("theme:theme:fed") || entities.has("theme:theme:china_macro")) {
    add("market", "market:macro");
  }

  return [...entities.values()];
}

const SYMBOL_THEMES_MAP: Readonly<Record<string, readonly string[]>> = {
  // Semiconductor & AI
  usNVDA: ["theme:ai", "theme:semiconductor"],
  usAVGO: ["theme:ai", "theme:semiconductor"],
  usTSM: ["theme:semiconductor"],
  usAMD: ["theme:ai", "theme:semiconductor"],
  usASML: ["theme:semiconductor"],
  usINTC: ["theme:semiconductor"],
  usQCOM: ["theme:semiconductor"],
  usMU: ["theme:semiconductor"],
  usMSFT: ["theme:ai"],
  usGOOGL: ["theme:ai"],
  usMETA: ["theme:ai"],
  usAMZN: ["theme:ai"],
  usORCL: ["theme:ai"],
  sh688981: ["theme:semiconductor"],
  hk00981: ["theme:semiconductor"],
  sh688256: ["theme:ai", "theme:semiconductor"],
  sh688041: ["theme:ai", "theme:semiconductor"],
  sz300308: ["theme:ai"],
  sz300502: ["theme:ai"],
  sz300394: ["theme:ai"],
  sh601138: ["theme:ai"],
  sz002371: ["theme:semiconductor"],
  sh688012: ["theme:semiconductor"],
  // Dividend & Finance
  sh512890: ["theme:dividend"],
  sh600900: ["theme:dividend"],
  sh601088: ["theme:dividend", "theme:resources"],
  hk01088: ["theme:dividend", "theme:resources"],
  sh600941: ["theme:dividend"],
  hk00941: ["theme:dividend"],
  sh600938: ["theme:dividend", "theme:resources"],
  hk00883: ["theme:dividend", "theme:resources"],
  sh601398: ["theme:dividend", "theme:finance"],
  sh601939: ["theme:dividend", "theme:finance"],
  sh601288: ["theme:dividend", "theme:finance"],
  sh600036: ["theme:dividend", "theme:finance"],
  sh601318: ["theme:finance"],
  // EV & Solar
  sz300750: ["theme:ev"],
  sz002594: ["theme:ev"],
  hk01211: ["theme:ev"],
  usTSLA: ["theme:ev", "theme:ai"],
  sh601012: ["theme:ev"],
  sz300274: ["theme:ev"],
  hk02015: ["theme:ev"],
  hk09868: ["theme:ev"],
  hk09866: ["theme:ev"],
  // Consumer
  sh600519: ["theme:consumer"],
  sz000858: ["theme:consumer"],
  sz000568: ["theme:consumer"],
  sh600809: ["theme:consumer"],
  sz000333: ["theme:consumer"],
  sz000651: ["theme:consumer"],
  // Pharma
  sz300760: ["theme:pharma"],
  sh600276: ["theme:pharma"],
  sh603259: ["theme:pharma"],
  usLLY: ["theme:pharma"],
  // Resources
  sh601899: ["theme:resources"],
  sh518880: ["theme:resources"],
  sh600547: ["theme:resources"],
};

/**
 * Infer relevant L3 theme and market entity keys for a holding or watchlist item.
 */
export function inferInstrumentThemesAndMarkets(input: {
  symbol: string;
  name?: string;
}): { themes: string[]; markets: string[] } {
  const themes = new Set<string>();
  const markets = new Set<string>();

  const mapped = SYMBOL_THEMES_MAP[input.symbol];
  if (mapped) {
    for (const key of mapped) themes.add(key);
  }

  if (input.name) {
    const normalized = input.name.normalize("NFKC").toLowerCase();
    for (const rule of THEME_RULES) {
      if (
        rule.keywords.some((kw) => normalized.includes(kw.toLowerCase())) ||
        rule.wordKeywords?.some((kw) => wordBoundaryRegex(kw).test(input.name!))
      ) {
        themes.add(rule.key);
      }
    }
    if (/纳斯达克|纳指|标普|美股|美国|道琼斯|全球科技|海外/.test(input.name)) {
      markets.add("market:us");
      themes.add("theme:fed");
    }
    if (/恒生|港股|中概|香港/.test(input.name)) {
      markets.add("market:hk");
    }
  }

  if (input.symbol.startsWith("us")) {
    markets.add("market:us");
    themes.add("theme:fed");
  } else if (input.symbol.startsWith("hk")) {
    markets.add("market:hk");
  } else if (/^(?:sh|sz|bj|fund)/.test(input.symbol)) {
    markets.add("market:cn");
  }

  return { themes: [...themes], markets: [...markets] };
}
