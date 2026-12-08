import type { Channel } from "./site-config";
import type { Article, SourceTier } from "./types";

/**
 * 演示数据仓储层（股市资讯 · 含 Tier 1 一手官方源与 Tier 2 权威媒体）：
 * 后续接入真实 SEC EDGAR / 美联储 RSS / 巨潮资讯 / 港交所披露易抓取管线时，
 * 只需替换本文件的数据读取来源，页面组件与 /api/articles 契约保持不变。
 */
const DEMO_ARTICLES: Article[] = [
  {
    id: "a-share-growth-liquidity-2026",
    isLead: true,
    channel: "A股",
    title: "A股科技制造与高股息双线放量：中长线资金加速回流核心宽基指数",
    sourceId: "sse-szse",
    source: "上交所 / 深交所",
    sourceTier: "primary",
    sentiment: "bullish",
    filingType: "交易所官方统计",
    sourceUrl: "https://www.sse.com.cn",
    publishedAt: "2026-12-07T09:50:00+08:00",
    publishedLabel: "8分钟前",
    readTime: "3 分钟阅读",
    bookmarkCount: 342,
    excerpt:
      "交易所最新统计显示沪深核心宽基 ETF 份额延续净申购，半导体设备、电网制造与高股息公用事业成交活跃度同步抬升。",
    keyPoints: [
      "沪深核心宽基与行业主题 ETF 连续多个交易日录得净申购，增量资金持续入场",
      "科技制造链条与稳健红利资产形成“哑铃型”轮动，两市成交结构趋于均衡",
      "两融余额与机构席位净买入集中度向四季报业绩确定性较高的龙头倾斜",
    ],
    paragraphs: [
      "根据上交所与深交所最新披露的市场统计数据，沪深两市核心宽基 ETF 份额保持稳步净流入，科技制造与高股息权重板块形成双线支撑。半导体设备、工业母机及新能源储能等方向资金承接有力，银行与电力板块继续发挥底仓稳定器作用。",
      "从盘后披露的份额与两融明细来看，中长线机构资金在年末调仓窗口更加重视估值与自由现金流的匹配度，市场整体振幅较前期有所收敛。",
      "规则提炼提示：本条目基于交易所公开数据口径整理，点击下方“查看原文”可直达交易所官方披露栏目核对完整统计明细。",
    ],
    cover: {
      aspect: "4/3",
      tone: "cobalt",
      label: "A股核心宽基动向",
      tag: "16:9 焦点",
      pattern: "waves",
      imageUrl: "/images/news/a-share-lujiazui.jpg",
    },
  },
  {
    id: "us-tech-semiconductor-guidance",
    isSecondaryFocus: true,
    channel: "美股",
    title: "美股半导体与云计算板块走强：数据中心资本开支指引超预期提振供应链",
    subtitle: "SEC 8-K 披露重申明年服务器与网络扩容计划，光模块与存储可见度延长",
    sourceId: "sec-edgar",
    source: "SEC EDGAR",
    sourceTier: "primary",
    sentiment: "bullish",
    filingType: "8-K 重大事件",
    sourceUrl: "https://www.sec.gov/edgar/searchedgar/companysearch",
    publishedAt: "2026-12-07T09:32:00+08:00",
    publishedLabel: "26分钟前",
    readTime: "4 分钟阅读",
    bookmarkCount: 218,
    excerpt:
      "多家美股云与半导体龙头在最新 SEC 8-K 与季报披露中重申明年数据中心资本开支计划，高速互联与存储链条可见度延长。",
    keyPoints: [
      "SEC 8-K 披露文件确认头部云厂商明年服务器与网络资本开支维持双位数增长",
      "算力芯片、高带宽存储与高速光模块在手订单交付排期已延伸至明年下半年",
      "管理层同步披露新一期股份回购授权额度，强化股东现金回报预期",
    ],
    paragraphs: [
      "依据 SEC EDGAR 公开披露的最新 Form 8-K 重大事项公告，多家大型云基础设施与半导体龙头重申了明年数据中心及配套电力网络资本开支指引，高于此前市场一致预期，有效缓解了投资者对硬件周期提前见顶的担忧。",
      "细拆公告附件中的业务分部口径可见，高速光通信、高带宽存储及液冷服务器代工环节的长期采购承诺均较上季继续抬升。",
    ],
    cover: {
      aspect: "4/3",
      tone: "indigo",
      label: "SEC 8-K 披露",
      tag: "4:3 一手",
      pattern: "chips",
      imageUrl: "/images/news/us-semiconductor-wafer.jpg",
    },
  },
  {
    id: "macro-fiscal-monetary-coordination",
    isSecondaryFocus: true,
    channel: "宏观政策",
    title: "央行与财政协同发力稳增长：结构性流动性工具精准滴灌制造业与消费升级",
    subtitle: "财政贴息与专项再贷款协同落地，长端利率预期维持平稳区间",
    sourceId: "pboc-mof",
    source: "央行 / 财政部",
    sourceTier: "primary",
    sentiment: "bullish",
    filingType: "官方政策原文",
    sourceUrl: "https://www.pbc.gov.cn",
    publishedAt: "2026-12-07T08:10:00+08:00",
    publishedLabel: "2小时前",
    readTime: "4 分钟阅读",
    bookmarkCount: 289,
    excerpt:
      "央行与财政部联合披露最新稳增长政策安排，强调财政贴息与结构性货币工具协同配合，精准支持设备更新与消费升级。",
    keyPoints: [
      "保持银行体系流动性合理充裕，推动实体企业中长期融资综合成本稳中有降",
      "财政贴息叠加专项再贷款，加快制造业设备更新与绿色转型项目落地",
    ],
    paragraphs: [
      "根据央行与财政部官网最新发布的政策原文，下一阶段宏观调控将坚持总量适度与结构精准并重，通过财政贴息和结构性货币政策工具协同发力，提升制造业技改、设备更新与服务消费领域的资金使用效率。",
      "公开市场操作层面，官方表态将继续平滑年底跨年资金面波动，为实体经济与资本市场提供稳定、可预期的流动性环境。",
    ],
    cover: {
      aspect: "3/2",
      tone: "teal",
      label: "部委政策原文",
      tag: "3:2 一手",
      pattern: "grid",
      imageUrl: "/images/news/macro-manufacturing.jpg",
    },
  },
  {
    id: "hk-tech-southbound-inflow",
    isSecondaryFocus: true,
    channel: "港股",
    title: "港股互联网与蓝筹龙头持续回购注销：翌日披露报表强化股东回报预期",
    subtitle: "估值处历史偏低分位，高比例回购叠加稳定派息成核心支撑",
    sourceId: "hkexnews",
    source: "港交所披露易",
    sourceTier: "primary",
    sentiment: "bullish",
    filingType: "翌日披露报表",
    sourceUrl: "https://www.hkexnews.hk",
    publishedAt: "2026-12-07T06:20:00+08:00",
    publishedLabel: "4小时前",
    readTime: "3 分钟阅读",
    bookmarkCount: 164,
    excerpt:
      "港交所披露易最新翌日披露报表显示，多家港股互联网与蓝筹龙头持续执行股份回购注销计划，强化每股收益与股东回报。",
    keyPoints: [
      "披露易公开报表显示头部平台公司连续多个交易日按计划开展场内回购",
      "高比例回购注销叠加稳定派息，使港股核心资产综合股东回报率显著抬升",
    ],
    paragraphs: [
      "根据港交所披露易（HKEXnews）最新挂网的《翌日披露报表》，多家港股互联网与本地蓝筹公司继续在二级市场稳步回购并注销股份，直接增厚每股收益并向市场传递管理层对估值的信心。",
      "结合港股通公开持仓变动数据，现金流充沛且回购执行力度持续兑现的头部标的仍是南向资金重点配置方向。",
    ],
    cover: {
      aspect: "16/10",
      tone: "violet",
      label: "港交所披露易",
      tag: "16:10 一手",
      pattern: "nodes",
      imageUrl: "/images/news/hk-central-harbour.jpg",
    },
  },
  {
    id: "annual-earnings-preview-dividend",
    isSecondaryFocus: true,
    channel: "财报研报",
    title: "机构年度策略前瞻：盈利周期筑底回升，三条高确定性主线获重点推荐",
    subtitle: "出海制造、国产替代与自由现金流资产成为多家头部券商共识方向",
    sourceId: "cicc-research",
    source: "中金研报速递",
    sourceTier: "media",
    sentiment: "bullish",
    sourceUrl: "https://research.cicc.com",
    publishedAt: "2026-12-07T05:45:00+08:00",
    publishedLabel: "5小时前",
    readTime: "4 分钟阅读",
    bookmarkCount: 276,
    excerpt:
      "多家头部券商发布年度投资策略，认为上市公司毛利率与库存周期正逐步走出底部，选股重心回归自由现金流。",
    keyPoints: [
      "全市场非金融企业营收增速有望温和修复，资本开支趋于理性",
      "具备全球化交付能力的工程机械、电网设备与汽车零部件龙头受青睐",
    ],
    paragraphs: [
      "随着年报预告窗口临近，卖方研究机构陆续发布新一年度策略框架。综合多家头部券商观点，市场正从估值修复阶段过渡至基本面验证阶段，具备稳定自由现金流和持续分红能力的公司有望享有更高估值溢价。",
      "细分行业上，海外新兴市场基建需求拉动的电力设备出海、国产高端芯片与仪器替代，以及供给格局出清后的化工与航运龙头被高频提及。",
    ],
    cover: {
      aspect: "4/3",
      tone: "cobalt",
      label: "年度策略研报",
      tag: "4:3 研报",
      pattern: "waves",
      imageUrl: "/images/news/export-port-terminal.jpg",
    },
  },
  {
    id: "a-share-ipo-ma-restructuring",
    channel: "A股",
    title: "并购重组审核提速样本梳理：硬科技产业链纵向整合公告数量明显增加",
    sourceId: "cninfo",
    source: "巨潮资讯 CNINFO",
    sourceTier: "primary",
    sentiment: "bullish",
    filingType: "并购重组公告",
    sourceUrl: "https://www.cninfo.com.cn",
    publishedAt: "2026-12-07T09:05:00+08:00",
    publishedLabel: "52分钟前",
    readTime: "3 分钟阅读",
    bookmarkCount: 195,
    excerpt:
      "巨潮资讯网本周新增披露多份硬科技产业链并购预案，半导体材料、高端装备与医疗器械成为产业纵向整合高频方向。",
    keyPoints: [
      "最新公告预案普遍聚焦同业强链补链，交易对价与业绩承诺设置更趋审慎",
      "科创板与创业板上市公司运用定向可转债与分期支付工具比例提升",
    ],
    paragraphs: [
      "从巨潮资讯网法定披露的并购重组预案来看，围绕主业开展的上下游核心部件整合案例明显增多，跨界盲目并购占比降至历史低位。",
      "多项交易方案首次采用分期支付与差异化估值安排，有助于平衡交易各方风险并提升审核与落地效率。",
    ],
  },
  {
    id: "us-fed-treasury-yield-watch",
    channel: "美股",
    title: "美联储官员释放偏鹰信号：通胀回落慢于预期，美债收益率走高施压成长股估值",
    sourceId: "fed-rss",
    source: "美联储 Fed",
    sourceTier: "primary",
    sentiment: "bearish",
    filingType: "FOMC 纪要与讲话",
    sourceUrl: "https://www.federalreserve.gov/newsevents.htm",
    publishedAt: "2026-12-07T07:15:00+08:00",
    publishedLabel: "3小时前",
    readTime: "3 分钟阅读",
    bookmarkCount: 127,
    excerpt:
      "美联储官网最新披露的官员讲话指出核心服务通胀仍具黏性，市场下调短期降息预期，长久期科技股估值短期承压。",
    keyPoints: [
      "官方表态强调在确认通胀持续回落前需维持限制性利率更长时间",
      "十年期美债收益率上行，对利率敏感的高估值成长板块面临回调压力",
    ],
    paragraphs: [
      "美联储官网最新发布的官员演讲全文指出，尽管商品通胀已明显回落，但核心服务与住房分项仍具较强黏性，决策层在看到更多连续改善数据前不宜过快放松金融条件。",
      "讲话公布后，利率期货市场下调了明年一季度降息概率，中长期美债收益率顺势走高，高估值成长板块短线承压。",
    ],
  },
  {
    id: "macro-export-grid-equipment",
    channel: "宏观政策",
    title: "外贸高附加值机电产品出口维持韧性：电网变压器与储能系统海外订单饱满",
    sourceId: "stcn",
    source: "证券时报",
    sourceTier: "media",
    sentiment: "bullish",
    sourceUrl: "https://www.stcn.com",
    publishedAt: "2026-12-07T05:30:00+08:00",
    publishedLabel: "5小时前",
    readTime: "4 分钟阅读",
    bookmarkCount: 231,
    excerpt:
      "欧美老旧电网改造叠加数据中心用电激增，国内头部电力设备厂商海外收入占比持续抬升，毛利率表现稳健。",
    keyPoints: [
      "海外高压变压器交付周期仍处高位，头部企业产能利用率保持满载",
      "中东、拉美与东南亚新能源配套储能项目贡献新增订单增量",
    ],
    paragraphs: [
      "最新外贸结构数据显示，机电与新能源装备出口继续成为外需重要支撑。由于欧美电网基础设施老化且数据中心与算力集群带来新增负荷，变压器、开关柜等核心电网设备供需偏紧格局延续。",
      "多家已披露海外业务进展的上市公司表示，随着本地化售后网络完善与产品认证壁垒建立，出海业务正从单纯价格竞争转向交付周期与可靠性竞争。",
    ],
  },
  {
    id: "hk-dividend-banks-utilities",
    channel: "港股",
    title: "港股高股息板块稳步走高：电力、电信与大型银行受险资与稳健资金青睐",
    sourceId: "gelonghui",
    source: "格隆汇",
    sourceTier: "media",
    sentiment: "bullish",
    sourceUrl: "https://www.gelonghui.com",
    publishedAt: "2026-12-06T22:10:00+08:00",
    publishedLabel: "昨天",
    readTime: "3 分钟阅读",
    bookmarkCount: 158,
    excerpt:
      "低利率环境下红利资产配置价值凸显，港股较 A 股存在折价的高分红标的成为长线资金年末重点配置对象。",
    keyPoints: [
      "港股央国企高股息标的股息率普遍具备较厚安全边际",
      "分红频次提升与中期派息普及进一步增强现金流吸引力",
    ],
    paragraphs: [
      "在无风险收益率中枢下移的背景下，稳定派息资产在机构组合中的底仓地位不断巩固。相较同类 A 股，部分港股大型金融、运营商与公用事业龙头仍具备显著折价优势，税后股息率具备较高吸引力。",
      "市场观察人士指出，随着越来越多上市公司明确未来三年分红比例下限，红利策略正从短期防御走向长期复利配置。",
    ],
    cover: {
      aspect: "4/3",
      tone: "cobalt",
      label: "港股高股息配置",
      tag: "4:3 策略",
      pattern: "waves",
      imageUrl: "/images/news/hk-offshore-wind.jpg",
    },
  },
  {
    id: "earnings-consumer-electronics-cycle",
    channel: "财报研报",
    title: "消费电子龙头官方 IR 披露季度展望：端侧换机周期启动，光学与散热盈利回升",
    sourceId: "ir-official",
    source: "上市公司官方 IR",
    sourceTier: "primary",
    sentiment: "bullish",
    filingType: "官方业绩指引",
    sourceUrl: "https://investor.apple.com",
    publishedAt: "2026-12-06T19:40:00+08:00",
    publishedLabel: "昨天",
    readTime: "4 分钟阅读",
    bookmarkCount: 184,
    excerpt:
      "全球消费电子与供应链龙头官方 IR 披露最新季度出货与毛利率展望，端侧新品备货带动光学与散热环节盈利回升。",
    keyPoints: [
      "官方 IR 业绩简报确认渠道库存回到健康水位，高端机型占比持续提升",
      "精密结构件、高规格散热与光学模组单机价值量改善明显",
    ],
    paragraphs: [
      "梳理头部消费电子品牌及上游供应链公司官方投资者关系页面发布的季度简报可见，行业已基本走出过去两年的去库存周期，毛利率与经营性现金流同步改善。",
      "后续可重点关注官方披露的四季度实际出货指引及明年新品规格升级节奏。",
    ],
  },
  {
    id: "a-share-new-energy-supply-clear",
    channel: "A股",
    title: "光伏中游阶段性库存承压：多家硅片与组件企业提示四季度毛利率仍面临下行风险",
    sourceId: "cls",
    source: "财联社",
    sourceTier: "media",
    sentiment: "bearish",
    sourceUrl: "https://www.cls.cn",
    publishedAt: "2026-12-06T16:15:00+08:00",
    publishedLabel: "昨天",
    readTime: "3 分钟阅读",
    bookmarkCount: 112,
    excerpt:
      "终端装机淡季叠加前期库存消化偏慢，部分二三线光伏制造环节开工率下调，短期盈利修复节奏不及预期。",
    keyPoints: [
      "硅片与组件招标价格仍在低位徘徊，部分中小企业面临现金流考验",
      "机构预计行业实质性产能出清仍需 2 至 3 个季度观察窗口",
    ],
    paragraphs: [
      "伴随四季度海外传统装机淡季来临，光伏中游制造环节库存压力再度显现。多家企业近期在投资者互动平台提示，受产业链价格低位运行影响，短期毛利率仍面临阶段性下行压力。",
      "行业分析师指出，在过剩产能完成彻底出清前，缺乏成本与海外渠道优势的二三线厂商仍将承受较大盈利波动。",
    ],
    cover: {
      aspect: "3/2",
      tone: "indigo",
      label: "光伏库存承压",
      tag: "3:2 产业",
      pattern: "chips",
      imageUrl: "/images/news/a-share-solar-pv.jpg",
    },
  },
  {
    id: "us-earnings-software-margin",
    channel: "美股",
    title: "美股企业软件财报季观察：订阅续费率企稳，利润率扩张成股价核心催化",
    sourceId: "wallstreetcn",
    source: "华尔街见闻",
    sourceTier: "media",
    sentiment: "bullish",
    sourceUrl: "https://wallstreetcn.com",
    publishedAt: "2026-12-06T13:20:00+08:00",
    publishedLabel: "昨天",
    readTime: "3 分钟阅读",
    bookmarkCount: 146,
    excerpt:
      "本季美股 SaaS 与网络安全龙头普遍交出超预期营业利润率，企业 IT 预算向高 ROI 自动化工具集中。",
    keyPoints: [
      "大客户净留存率结束连续下行，新签合同期限稳中有升",
      "严格控费叠加产品提价推动自由现金流利润率创历史新高",
    ],
    paragraphs: [
      "美股企业级软件板块在本轮财报季迎来久违的业绩与估值共振。多家网络安全、数据管理与云协作软件商披露的剩余履约义务增速超出预期，显示北美大型企业 IT 支出已从收缩转入择优恢复阶段。",
      "机构点评称，市场当下更看重“规则 40”（营收增速与自由现金流利润率之和）的持续改善，商业化变现路径清晰的头部软件公司更具防御与弹性。",
    ],
    cover: {
      aspect: "16/10",
      tone: "teal",
      label: "美股软件财报季",
      tag: "16:10 财报",
      pattern: "waves",
      imageUrl: "/images/news/us-cloud-datacenter.jpg",
    },
  },
  {
    id: "macro-capital-market-long-money",
    channel: "宏观政策",
    title: "中长期资金入市配套机制细化：长周期考核落地助力险资与理财提升权益配置",
    sourceId: "caixin",
    source: "财新网",
    sourceTier: "media",
    sentiment: "bullish",
    sourceUrl: "https://www.caixin.com",
    publishedAt: "2026-12-06T11:30:00+08:00",
    publishedLabel: "昨天",
    readTime: "3 分钟阅读",
    bookmarkCount: 173,
    excerpt:
      "三年以上长周期业绩考核机制逐步覆盖更多机构投资者，减少短期净值波动对权益资产配置的掣肘。",
    keyPoints: [
      "优化保险资金权益投资偿付能力风险因子，释放增量入市空间",
      "鼓励公募与银行理财推出更多低费率宽基指数与红利策略产品",
    ],
    paragraphs: [
      "围绕打通中长期资金入市堵点，相关配套细则正在加速落地。通过拉长国有险企与养老金管理人的业绩考核周期，机构投资者得以克服短期考核压力，在市场估值低位更从容地逆周期布局优质权益资产。",
      "业内普遍认为，长钱长投生态的逐步完善，将从根本上改善市场资金久期结构，降低情绪化追涨杀跌带来的剧烈波动。",
    ],
  },
  {
    id: "hk-biotech-licensing-deals",
    channel: "港股",
    title: "港股创新药出海授权交易频传：双抗与 ADC 管线首付款规模刷新阶段纪录",
    sourceId: "yicai",
    source: "第一财经",
    sourceTier: "media",
    sentiment: "bullish",
    sourceUrl: "https://www.yicai.com",
    publishedAt: "2026-12-06T10:05:00+08:00",
    publishedLabel: "昨天",
    readTime: "4 分钟阅读",
    bookmarkCount: 204,
    excerpt:
      "多家港股生物科技公司近期与跨国药企达成海外权益合作，首付款与里程碑款项显著改善研发型企业现金储备。",
    keyPoints: [
      "海外 License-out 成为验证本土原研药全球竞争力的关键标尺",
      "叠加国内商保与创新药目录支持，板块商业化预期同步升温",
    ],
    paragraphs: [
      "港股生物医药板块近期催化不断，多起面向欧美市场的新药对外授权合作接连落地，不仅带来可观的即时现金流，也让国际制药巨头为中国生物科技公司的早期临床数据背书。",
      "医药行业分析师指出，经历前期深度调整后，现金充沛、核心大单品进入商业化放量期且具备出海能力的创新药龙头正重获海内外资金关注。",
    ],
    cover: {
      aspect: "4/3",
      tone: "violet",
      label: "港股创新药出海",
      tag: "4:3 医药",
      pattern: "grid",
      imageUrl: "/images/news/hk-biotech-lab.jpg",
    },
  },
  {
    id: "earnings-brokerage-wealth-recovery",
    channel: "财报研报",
    title: "上市券商月度经营快报披露：两融余额与日均成交额回升打开经纪修复空间",
    sourceId: "cninfo",
    source: "巨潮资讯 CNINFO",
    sourceTier: "primary",
    sentiment: "bullish",
    filingType: "业绩快报披露",
    sourceUrl: "https://www.cninfo.com.cn",
    publishedAt: "2026-12-06T09:15:00+08:00",
    publishedLabel: "昨天",
    readTime: "4 分钟阅读",
    bookmarkCount: 189,
    excerpt:
      "多家上市券商在巨潮资讯网披露最新月度经营与两融数据：股基成交额回升直接带动经纪与信用业务净收入改善。",
    keyPoints: [
      "日均股基成交额抬升对零售经纪与两融业务收入拉动最为直接",
      "头部机构同步披露并购整合进展与资本充足率最新口径",
    ],
    paragraphs: [
      "根据多家上市券商通过法定披露渠道发布的经营简报，市场交投活跃度维持高位直接推升了经纪业务手续费与两融利息净收入，同时固收及权益自营投资收益同比改善。",
      "结合公告中的资本充足率与业务结构明细，机构业务与财富管理转型领先的头部券商经营韧性尤为突出。",
    ],
    cover: {
      aspect: "3/2",
      tone: "cobalt",
      label: "券商经营快报",
      tag: "3:2 一手",
      pattern: "nodes",
      imageUrl: "/images/news/brokerage-glass-towers.jpg",
    },
  },
  {
    id: "hk-retail-same-store-pressure",
    channel: "港股",
    title: "港股可选消费盈利预警增多：同店客单价承压，多家零售品牌下调全年开店指引",
    sourceId: "hkexnews",
    source: "港交所披露易",
    sourceTier: "primary",
    sentiment: "bearish",
    filingType: "盈利警告公告",
    sourceUrl: "https://www.hkexnews.hk",
    publishedAt: "2026-12-06T08:40:00+08:00",
    publishedLabel: "昨天",
    readTime: "3 分钟阅读",
    bookmarkCount: 134,
    excerpt:
      "港交所披露易近期出现多份可选消费盈利警告公告，受促销折扣加深与租金刚性影响，部分连锁品牌净利率承压。",
    keyPoints: [
      "披露易公告显示多家品牌四季度同店销售增速放缓，全年净开店目标收缩",
      "管理层表态将关闭低效门店并优先压缩存货周转天数以稳住现金流",
    ],
    paragraphs: [
      "根据港交所披露易最新发布的盈利警告公告，部分可选消费与线下连锁品牌在四季度面临客单价回落与促销费用抬升的双重挤压，年内净利润预计同比下滑。",
      "多家公司同时宣布放缓明年新店扩张步伐，把经营重心转向存量门店坪效优化与库存去化。",
    ],
  },
];

export function getAllArticles(): Article[] {
  return DEMO_ARTICLES;
}

export function queryArticles(params?: {
  channel?: Channel | string;
  q?: string;
  tier?: SourceTier;
  disabledSourceIds?: string[];
}): Article[] {
  const channel = params?.channel && params.channel !== "全部" ? params.channel : undefined;
  const q = params?.q?.trim().toLowerCase();
  const disabledSet = params?.disabledSourceIds?.length
    ? new Set(params.disabledSourceIds)
    : undefined;

  return DEMO_ARTICLES.filter((article) => {
    if (channel && article.channel !== channel) return false;
    if (params?.tier && article.sourceTier !== params.tier) return false;
    if (disabledSet && disabledSet.has(article.sourceId)) return false;
    if (!q) return true;
    const haystack = `${article.title} ${article.subtitle ?? ""} ${article.excerpt} ${article.source} ${article.filingType ?? ""} ${article.channel}`.toLowerCase();
    return haystack.includes(q);
  });
}

export function getArticleById(id: string): Article | undefined {
  return DEMO_ARTICLES.find((article) => article.id === id);
}

export function getRelatedArticles(article: Article, limit = 4): Article[] {
  const sameChannel = DEMO_ARTICLES.filter(
    (item) => item.id !== article.id && item.channel === article.channel
  );
  const others = DEMO_ARTICLES.filter(
    (item) => item.id !== article.id && item.channel !== article.channel
  );
  return [...sameChannel, ...others].slice(0, limit);
}
