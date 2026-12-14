export interface RegionQuoteTile {
  id: string;
  name: string;
  changePct?: number;
  updatedAt?: string;
  pointValue?: string;
  source?: string;
  leaders?: string[];
  note?: string;
}

export interface GlobalSectorTile {
  id: string;
  name: string;
  icon: string;
  changePct?: number;
  updatedAt?: string;
  leaders?: string[];
  note?: string;
}

export const KOREA_INDICES: RegionQuoteTile[] = [
  { id: "kr-kospi", name: "KOSPI" },
  { id: "kr-kosdaq", name: "KOSDAQ" },
];

export const JAPAN_INDICES: RegionQuoteTile[] = [
  { id: "jp-n225", name: "日经225" },
  { id: "jp-topix", name: "TOPIX" },
];

export const GLOBAL_PREMARKET_SECTORS: GlobalSectorTile[] = [
  { id: "s-ai-compute", name: "AI算力", icon: "🧠" },
  { id: "s-cpo", name: "CPO", icon: "💡" },
  { id: "s-semi", name: "半导体", icon: "🔬" },
  { id: "s-memory", name: "存储", icon: "💾" },
  { id: "s-dc", name: "数据中心", icon: "🖥️" },
  { id: "s-cloud", name: "云计算", icon: "☁️" },
  { id: "s-space", name: "商业航天", icon: "🚀" },
  { id: "s-sat", name: "卫星", icon: "🛰️" },
  { id: "s-robot", name: "机器人", icon: "🤖" },
  { id: "s-auto-drive", name: "自动驾驶", icon: "🚗" },
  { id: "s-nuclear", name: "核电", icon: "⚛️" },
  { id: "s-grid", name: "电网", icon: "⚡" },
  { id: "s-defense", name: "军工", icon: "🛡️" },
  { id: "s-new-energy", name: "新能源", icon: "🔋" },
  { id: "s-pv", name: "光伏", icon: "☀️" },
  { id: "s-lithium", name: "锂电池", icon: "🔌" },
  { id: "s-oil", name: "石油", icon: "🛢️" },
  { id: "s-gas", name: "天然气", icon: "🔥" },
  { id: "s-copper", name: "铜/有色", icon: "🟠" },
  { id: "s-gold", name: "黄金", icon: "🥇" },
  { id: "s-bank", name: "银行金融", icon: "🏦" },
  { id: "s-biomed", name: "生物医药", icon: "💊" },
  { id: "s-consumer", name: "消费", icon: "🛒" },
  { id: "s-rare-earth", name: "稀土永磁", icon: "🧲" },
  { id: "s-innov-drug", name: "创新药", icon: "🧬" },
  { id: "s-quantum", name: "量子计算", icon: "🌀" },
  { id: "s-solid-bat", name: "固态电池", icon: "🪫" },
  { id: "s-ce", name: "消费电子", icon: "📱" },
  { id: "s-low-alt", name: "低空经济", icon: "🚁" },
  { id: "s-med-dev", name: "医疗器械", icon: "🩺" },
];
