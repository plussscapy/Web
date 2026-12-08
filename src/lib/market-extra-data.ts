export interface RegionQuoteTile {
  id: string;
  name: string;
  changePct: number;
  pointValue?: string;
  leaders: string[];
  note: string;
}

export interface GlobalSectorTile {
  id: string;
  name: string;
  icon: string;
  changePct: number;
  leaders: string[];
  note: string;
}

export const KOREA_INDICES: RegionQuoteTile[] = [
  {
    id: "kr-kospi",
    name: "KOSPI",
    changePct: -0.34,
    pointValue: "2,468.90",
    leaders: ["三星电子", "SK海力士", "现代汽车"],
    note: "权重存储芯片回调拖累指数小幅收跌，造船与化工逆势走强。",
  },
  {
    id: "kr-kosdaq",
    name: "KOSDAQ",
    changePct: -0.58,
    pointValue: "688.42",
    leaders: ["EcoPro BM", "HLB", "Alteogen"],
    note: "二次电池材料板块承压，成长股成交额温和收敛。",
  },
];

export const KOREA_SECTORS: RegionQuoteTile[] = [
  {
    id: "kr-memory",
    name: "存储",
    changePct: -1.75,
    leaders: ["SK海力士", "三星电子"],
    note: "HBM 产能预期高位震荡，海外算力股盘前分歧带来短线回吐。",
  },
  {
    id: "kr-semi",
    name: "半导体",
    changePct: -1.52,
    leaders: ["韩美半导体", "DB HiTek"],
    note: "半导体设备与封装链随费城半导体走势小幅回落。",
  },
  {
    id: "kr-battery",
    name: "电池",
    changePct: -2.74,
    leaders: ["LG新能源", "三星SDI", "POSCO Future M"],
    note: "北美电动车补贴预期扰动，动力电池及正极材料走弱。",
  },
  {
    id: "kr-ce",
    name: "消费电子",
    changePct: -1.57,
    leaders: ["LG电子", "三星电机"],
    note: "消费电子终端出货季节性趋缓，板块随大盘承压。",
  },
  {
    id: "kr-auto",
    name: "汽车",
    changePct: -0.56,
    leaders: ["现代汽车", "起亚汽车"],
    note: "混动车型海外销量稳健，关税预期压制短线弹性。",
  },
  {
    id: "kr-internet",
    name: "互联网",
    changePct: -0.55,
    leaders: ["NAVER", "Kakao"],
    note: "本土广告与云业务平稳，资金观望 AI 商业化节奏。",
  },
  {
    id: "kr-bio",
    name: "生物医药",
    changePct: -0.23,
    leaders: ["三星生物制剂", "Celltrion"],
    note: "CDMO 订单韧性较强，整体波动小于成长板块。",
  },
  {
    id: "kr-chem",
    name: "化工",
    changePct: 1.81,
    leaders: ["LG化学", "乐天化学"],
    note: "上游石脑油成本回落叠加产能出清预期，板块明显反弹。",
  },
  {
    id: "kr-ship",
    name: "造船",
    changePct: 3.92,
    leaders: ["HD现代重工", "韩华海洋", "三星重工"],
    note: "LNG 船与高附加值新船订单排期饱满，领涨韩国核心板块。",
  },
  {
    id: "kr-finance",
    name: "金融",
    changePct: 0.0,
    leaders: ["KB金融", "新韩金融"],
    note: "高股息与企业价值提升计划提供底部支撑，全天平盘报收。",
  },
];

export const JAPAN_INDICES: RegionQuoteTile[] = [
  {
    id: "jp-n225",
    name: "日经225",
    changePct: -0.54,
    pointValue: "39,420.50",
    leaders: ["迅销", "东京电子", "软银集团"],
    note: "半导体设备权重承压，商社与金融板块跌幅受限。",
  },
  {
    id: "jp-topix",
    name: "TOPIX",
    changePct: -0.60,
    pointValue: "2,738.15",
    leaders: ["丰田汽车", "三菱UFJ", "索尼集团"],
    note: "日元汇率窄幅波动，东证大盘价值与成长分化有限。",
  },
];

export const JAPAN_SECTORS: RegionQuoteTile[] = [
  {
    id: "jp-semi",
    name: "半导体设备",
    changePct: -1.42,
    leaders: ["东京电子", "爱德万测试", "迪思科"],
    note: "受美股半导体盘前回调情绪影响，设备龙头小幅承压。",
  },
  {
    id: "jp-trading",
    name: "商社",
    changePct: 0.86,
    leaders: ["三菱商事", "伊藤忠商事", "三井物产"],
    note: "资源分红与回购预期稳健，成为日股防御配置重心。",
  },
  {
    id: "jp-auto",
    name: "汽车制造",
    changePct: -0.48,
    leaders: ["丰田汽车", "本田汽车"],
    note: "汇率企稳后出口车企表现平稳，维持区间震荡。",
  },
  {
    id: "jp-bank",
    name: "银行金融",
    changePct: 0.62,
    leaders: ["三菱UFJ", "三井住友金融"],
    note: "日本长端国债收益率上行预期利好银行净息差改善。",
  },
  {
    id: "jp-precision",
    name: "精密仪器",
    changePct: -0.74,
    leaders: ["基恩士", "豪雅", "奥林巴斯"],
    note: "高端光学与工业检测订单复苏温和，短线随大盘整理。",
  },
  {
    id: "jp-game",
    name: "游戏娱乐",
    changePct: 1.18,
    leaders: ["任天堂", "索尼集团", "卡普空"],
    note: "主机换代周期与 IP 内容出海催化，逆势录得正收益。",
  },
  {
    id: "jp-robot",
    name: "工业机器人",
    changePct: -0.95,
    leaders: ["发那科", "安川电机"],
    note: "海外制造业资本开支节奏偏缓，自动化链小幅回落。",
  },
  {
    id: "jp-shipping",
    name: "海运航运",
    changePct: 1.45,
    leaders: ["日本邮船", "商船三井", "川崎汽船"],
    note: "航线运价维持韧性叠加高股息属性，资金流入明显。",
  },
];

export const GLOBAL_PREMARKET_SECTORS: GlobalSectorTile[] = [
  { id: "s-ai-compute", name: "AI算力", icon: "🧠", changePct: -2.19, leaders: ["NVDA", "AMD", "工业富联"], note: "算力龙头高位获利回吐，盘前情绪略偏谨慎。" },
  { id: "s-cpo", name: "CPO", icon: "💡", changePct: -2.07, leaders: ["COHR", "LITE", "中际旭创"], note: "光模块与共封装光学随算力链同步震荡整理。" },
  { id: "s-semi", name: "半导体", icon: "🔬", changePct: -1.78, leaders: ["TSM", "AVGO", "中芯国际"], note: "晶圆代工与芯片设计盘前普遍小幅回调。" },
  { id: "s-memory", name: "存储", icon: "💾", changePct: -2.47, leaders: ["MU", "WDC", "兆易创新"], note: "消费级存储报价平稳，市场等待新一季财报指引。" },
  { id: "s-dc", name: "数据中心", icon: "🖥️", changePct: -1.32, leaders: ["EQIX", "DLR", "润泽科技"], note: "IDC 基础设施随美债收益率波动小幅回落。" },
  { id: "s-cloud", name: "云计算", icon: "☁️", changePct: 1.00, leaders: ["MSFT", "AMZN", "ORCL"], note: "企业级云服务与 AI API 调用增速强劲，盘前逆势走高。" },
  { id: "s-space", name: "商业航天", icon: "🚀", changePct: -0.32, leaders: ["RKLB", "ASTS", "中国卫星"], note: "火箭发射高频推进，板块盘前维持窄幅整理。" },
  { id: "s-sat", name: "卫星", icon: "🛰️", changePct: 0.07, leaders: ["IRDM", "GSAT", "海格通信"], note: "低轨卫星通信组网持续催化，小幅收红。" },
  { id: "s-robot", name: "机器人", icon: "🤖", changePct: -2.33, leaders: ["ISRG", "SYM", "拓普集团"], note: "人形与仓储机器人前期涨幅较大，短线技术性消化。" },
  { id: "s-auto-drive", name: "自动驾驶", icon: "🚗", changePct: -3.08, leaders: ["TSLA", "MBLY", "德赛西威"], note: "智驾整车与视觉方案标的盘前回调幅度居前。" },
  { id: "s-nuclear", name: "核电", icon: "⚛️", changePct: -7.25, leaders: ["SMR", "OKLO", "CEG"], note: "小型模块化核电高弹性标的获利了结，短线剧烈波动。" },
  { id: "s-grid", name: "电网", icon: "⚡", changePct: -3.54, leaders: ["VRT", "ETN", "国电南瑞"], note: "数据中心配电及变压器链随算力主线同步回踩。" },
  { id: "s-defense", name: "军工", icon: "🛡️", changePct: 0.70, leaders: ["LMT", "RTX", "中航沈飞"], note: "避险需求与国防预算刚性支撑军工板块逆势走强。" },
  { id: "s-new-energy", name: "新能源", icon: "🔋", changePct: -1.55, leaders: ["ENPH", "NEE", "宁德时代"], note: "新能源综合资产受利率预期扰动小幅承压。" },
  { id: "s-pv", name: "光伏", icon: "☀️", changePct: -2.62, leaders: ["FSLR", "SEDG", "隆基绿能"], note: "北美户储与组件排产节奏偏缓，光伏链整体偏弱。" },
  { id: "s-lithium", name: "锂电池", icon: "🔌", changePct: -3.02, leaders: ["ALB", "SQM", "赣锋锂业"], note: "碳酸锂期货价格震荡，上游锂矿及电芯板块回调。" },
  { id: "s-oil", name: "石油", icon: "🛢️", changePct: 0.13, leaders: ["XOM", "CVX", "中国海油"], note: "国际原油价格企稳，油气巨头盘前表现稳健。" },
  { id: "s-gas", name: "天然气", icon: "🔥", changePct: -0.46, leaders: ["EQT", "LNG", "新奥股份"], note: "冬季库存相对充裕，天然气价格小幅回落。" },
  { id: "s-copper", name: "铜/有色", icon: "🟠", changePct: 0.09, leaders: ["FCX", "SCCO", "紫金矿业"], note: "全球铜矿供给偏紧，有色金属板块保持韧性。" },
  { id: "s-gold", name: "黄金", icon: "🥇", changePct: 2.21, leaders: ["NEM", "GOLD", "山东黄金"], note: "避险情绪升温叠加央行购金支撑，黄金领涨资源板块。" },
  { id: "s-bank", name: "银行金融", icon: "🏦", changePct: -1.26, leaders: ["JPM", "BAC", "招商银行"], note: "美债收益率回落压制银行股短线息差弹性。" },
  { id: "s-biomed", name: "生物医药", icon: "💊", changePct: 0.74, leaders: ["LLY", "NVO", "药明康德"], note: "防御属性叠加重磅临床进展，生物医药稳步走强。" },
  { id: "s-consumer", name: "消费", icon: "🛒", changePct: 0.32, leaders: ["WMT", "COST", "贵州茅台"], note: "必选消费与零售龙头防御表现突出，小幅飘红。" },
  { id: "s-rare-earth", name: "稀土永磁", icon: "🧲", changePct: -4.78, leaders: ["MP", "北方稀土", "金力永磁"], note: "前期事件驱动涨幅回吐，稀土永磁盘前调整较深。" },
  { id: "s-innov-drug", name: "创新药", icon: "🧬", changePct: -0.78, leaders: ["MRNA", "BIIB", "百济神州"], note: "中小市值 Biotech 受风险偏好回落小幅走软。" },
  { id: "s-quantum", name: "量子计算", icon: "🌀", changePct: 5.20, leaders: ["IONQ", "RGTI", "国盾量子"], note: "量子纠错技术突破消息持续发酵，强势领涨全场板块。" },
  { id: "s-solid-bat", name: "固态电池", icon: "🪫", changePct: -0.05, leaders: ["QS", "SLDP", "当升科技"], note: "车企装车测试节点临近，板块抗跌接近平盘。" },
  { id: "s-ce", name: "消费电子", icon: "📱", changePct: -0.78, leaders: ["AAPL", "SONY", "立讯精密"], note: "端侧 AI 新品备货平稳，盘前温和整理。" },
  { id: "s-low-alt", name: "低空经济", icon: "🚁", changePct: -1.36, leaders: ["JOBY", "ACHR", "万丰奥威"], note: "eVTOL 概念随高贝塔成长方向同步回调。" },
  { id: "s-med-dev", name: "医疗器械", icon: "🩺", changePct: 1.52, leaders: ["ABT", "MDT", "迈瑞医疗"], note: "手术量恢复与高值耗材出海稳健，盘前明显走强。" },
];
