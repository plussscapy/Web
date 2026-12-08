export type MarketRange = "1d" | "5d" | "1m" | "1y";

export interface TrendPoint {
  label: string;
  value: number;
  volume: number; // relative bar height 10-100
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
  series: Record<MarketRange, TrendPoint[]>;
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
  spark: number[];
}

export const MAX_MARKET_BOARDS = 6;

export const DEFAULT_BOARD_IDS: string[] = [
  "sse",
  "szse",
  "chinext",
  "csi300",
  "hsi",
  "ixic",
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
  { key: "1m", label: "近1月" },
  { key: "1y", label: "近1年" },
];

const INTRADAY_LABELS = [
  "09:30", "09:45", "10:00", "10:15", "10:30", "10:45", "11:00", "11:15", "11:30",
  "13:15", "13:30", "13:45", "14:00", "14:15", "14:30", "14:45", "15:00",
];

const FIVE_DAY_LABELS = [
  "12-01 AM", "12-01 PM", "12-02 AM", "12-02 PM", "12-03 AM", "12-03 PM",
  "12-04 AM", "12-04 PM", "12-05 AM", "12-05 PM", "12-06 AM", "12-06 PM",
  "12-07 10:00", "12-07 11:30", "12-07 13:30", "12-07 14:30", "12-07 15:00",
];

const ONE_MONTH_LABELS = [
  "11-11", "11-13", "11-14", "11-15", "11-18", "11-19", "11-20", "11-21",
  "11-22", "11-25", "11-26", "11-27", "11-28", "11-29", "12-02", "12-04", "12-07",
];

const ONE_YEAR_LABELS = [
  "2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06",
  "2026-07", "2026-08", "2026-09", "2026-10", "2026-10M", "2026-11", "2026-11M",
  "2026-11L", "2026-12E", "2026-12",
];

const VOL_A = [86, 72, 64, 58, 52, 46, 48, 41, 44, 54, 62, 56, 66, 74, 82, 79, 92];
const VOL_B = [76, 66, 70, 54, 48, 52, 60, 46, 51, 58, 68, 62, 72, 65, 78, 84, 88];
const VOL_C = [68, 74, 58, 62, 55, 49, 44, 50, 56, 60, 64, 71, 66, 59, 63, 72, 77];

function buildSeries(labels: string[], values: number[], volumes: number[]): TrendPoint[] {
  return labels.map((label, idx) => ({
    label,
    value: values[idx] ?? values[values.length - 1],
    volume: volumes[idx] ?? 42,
  }));
}

function generateScaledSeries(
  basePrice: number,
  changePct: number,
  seed: number
): Record<MarketRange, TrendPoint[]> {
  const prevClose = basePrice / (1 + changePct / 100);
  const makeCurve = (labels: string[], startVal: number, endVal: number, amp: number, vols: number[]) => {
    const vals = labels.map((_, i) => {
      if (i === labels.length - 1) return Number(endVal.toFixed(2));
      const t = i / (labels.length - 1);
      const wave =
        Math.sin(t * Math.PI * 3.1 + seed) * amp +
        Math.cos(t * Math.PI * 5.7 + seed * 1.3) * amp * 0.45;
      const v = startVal + (endVal - startVal) * t + wave * Math.sin(t * Math.PI);
      return Number(v.toFixed(2));
    });
    return buildSeries(labels, vals, vols);
  };

  return {
    "1d": makeCurve(INTRADAY_LABELS, prevClose * (1 + (changePct >= 0 ? 0.001 : -0.001)), basePrice, basePrice * 0.0038, VOL_A),
    "5d": makeCurve(FIVE_DAY_LABELS, basePrice * (1 - (changePct * 1.8) / 100), basePrice, basePrice * 0.0085, VOL_B),
    "1m": makeCurve(ONE_MONTH_LABELS, basePrice * (1 - (changePct * 3.2) / 100), basePrice, basePrice * 0.018, VOL_C),
    "1y": makeCurve(ONE_YEAR_LABELS, basePrice * (seed % 2 === 0 ? 0.87 : 0.92), basePrice, basePrice * 0.045, VOL_A),
  };
}

export const ALL_MARKET_BOARDS: MarketIndexData[] = [
  {
    id: "sse",
    name: "上证指数",
    shortName: "上证",
    code: "000001.SH",
    market: "A股",
    category: "A股指数",
    price: 3386.42,
    prevClose: 3358.21,
    open: 3362.85,
    high: 3392.18,
    low: 3354.60,
    change: 28.21,
    changePct: 0.84,
    turnover: "6,842 亿",
    amplitude: "1.12%",
    turnoverRate: "1.34%",
    peTtm: "14.28",
    updatedAt: "2026-12-07 15:00",
    breadth: {
      title: "A股盘面宽度",
      up: 3418,
      flat: 214,
      down: 1726,
      totalTurnover: "1.62 万亿",
      leadingSectors: ["半导体设备 +2.9%", "电网制造 +2.1%", "红利电力 +1.4%"],
    },
    series: {
      "1d": buildSeries(
        INTRADAY_LABELS,
        [3362.85, 3367.4, 3361.2, 3356.8, 3364.5, 3371.1, 3368.9, 3374.6, 3373.2, 3376.8, 3381.4, 3379.5, 3384.2, 3389.6, 3385.1, 3388.3, 3386.42],
        VOL_A
      ),
      "5d": buildSeries(
        FIVE_DAY_LABELS,
        [3312.4, 3321.8, 3318.5, 3329.1, 3336.4, 3327.9, 3334.2, 3348.7, 3344.1, 3351.6, 3359.3, 3358.21, 3364.5, 3373.2, 3381.4, 3388.3, 3386.42],
        VOL_B
      ),
      "1m": buildSeries(
        ONE_MONTH_LABELS,
        [3268.1, 3284.5, 3272.3, 3255.8, 3264.2, 3289.6, 3302.4, 3294.7, 3318.2, 3331.5, 3319.8, 3340.6, 3332.9, 3346.4, 3354.8, 3358.21, 3386.42],
        VOL_C
      ),
      "1y": buildSeries(
        ONE_YEAR_LABELS,
        [2974.9, 2892.3, 3015.2, 3078.6, 3112.4, 3148.9, 3042.5, 2988.7, 2946.2, 3196.8, 3288.4, 3246.1, 3312.7, 3278.5, 3326.8, 3358.21, 3386.42],
        VOL_A
      ),
    },
  },
  {
    id: "szse",
    name: "深证成指",
    shortName: "深成",
    code: "399001.SZ",
    market: "A股",
    category: "A股指数",
    price: 10742.18,
    prevClose: 10619.03,
    open: 10638.40,
    high: 10768.90,
    low: 10612.50,
    change: 123.15,
    changePct: 1.16,
    turnover: "9,358 亿",
    amplitude: "1.47%",
    turnoverRate: "2.18%",
    peTtm: "25.64",
    updatedAt: "2026-12-07 15:00",
    breadth: {
      title: "A股盘面宽度",
      up: 3418,
      flat: 214,
      down: 1726,
      totalTurnover: "1.62 万亿",
      leadingSectors: ["消费电子 +2.6%", "储能电池 +2.3%", "工业母机 +1.9%"],
    },
    series: {
      "1d": buildSeries(
        INTRADAY_LABELS,
        [10638.4, 10654.2, 10631.8, 10622.6, 10658.9, 10681.4, 10675.2, 10698.6, 10691.4, 10708.2, 10726.5, 10719.3, 10738.4, 10761.2, 10744.8, 10751.6, 10742.18],
        VOL_B
      ),
      "5d": buildSeries(
        FIVE_DAY_LABELS,
        [10462.5, 10498.2, 10481.6, 10524.8, 10548.1, 10519.4, 10552.7, 10588.3, 10574.6, 10602.1, 10628.9, 10619.03, 10658.9, 10691.4, 10726.5, 10751.6, 10742.18],
        VOL_A
      ),
      "1m": buildSeries(
        ONE_MONTH_LABELS,
        [10218.4, 10294.6, 10248.2, 10186.5, 10234.8, 10342.1, 10412.6, 10378.4, 10465.2, 10518.9, 10482.3, 10562.7, 10538.4, 10592.6, 10608.2, 10619.03, 10742.18],
        VOL_C
      ),
      "1y": buildSeries(
        ONE_YEAR_LABELS,
        [9524.8, 9146.2, 9482.5, 9684.1, 9762.8, 9845.6, 9428.3, 9164.5, 8986.2, 9982.4, 10386.5, 10245.8, 10496.2, 10398.4, 10548.6, 10619.03, 10742.18],
        VOL_B
      ),
    },
  },
  {
    id: "chinext",
    name: "创业板指",
    shortName: "创业板",
    code: "399006.SZ",
    market: "A股",
    category: "A股指数",
    price: 2248.65,
    prevClose: 2214.98,
    open: 2221.30,
    high: 2258.42,
    low: 2212.15,
    change: 33.67,
    changePct: 1.52,
    turnover: "4,412 亿",
    amplitude: "2.09%",
    turnoverRate: "3.15%",
    peTtm: "32.14",
    updatedAt: "2026-12-07 15:00",
    breadth: {
      title: "A股盘面宽度",
      up: 3418,
      flat: 214,
      down: 1726,
      totalTurnover: "1.62 万亿",
      leadingSectors: ["光模块 +3.8%", "创新药 +2.4%", "固态电池 +2.1%"],
    },
    series: {
      "1d": buildSeries(
        INTRADAY_LABELS,
        [2221.3, 2228.6, 2219.4, 2215.2, 2227.8, 2234.5, 2231.9, 2239.4, 2236.8, 2241.5, 2248.2, 2244.6, 2251.8, 2256.4, 2249.2, 2252.1, 2248.65],
        VOL_A
      ),
      "5d": buildSeries(
        FIVE_DAY_LABELS,
        [2168.4, 2179.2, 2174.6, 2188.5, 2196.2, 2184.8, 2195.4, 2208.6, 2201.2, 2211.8, 2220.4, 2214.98, 2227.8, 2236.8, 2248.2, 2252.1, 2248.65],
        VOL_B
      ),
      "1m": buildSeries(
        ONE_MONTH_LABELS,
        [2098.6, 2124.2, 2112.5, 2092.8, 2114.6, 2148.2, 2168.9, 2154.3, 2182.6, 2198.4, 2184.2, 2206.8, 2196.5, 2212.4, 2218.6, 2214.98, 2248.65],
        VOL_C
      ),
      "1y": buildSeries(
        ONE_YEAR_LABELS,
        [1892.4, 1784.6, 1868.2, 1918.5, 1946.8, 1978.4, 1862.3, 1796.5, 1742.8, 2048.6, 2168.4, 2118.2, 2196.5, 2164.8, 2204.2, 2214.98, 2248.65],
        VOL_A
      ),
    },
  },
  {
    id: "csi300",
    name: "沪深300",
    shortName: "沪深300",
    code: "000300.SH",
    market: "A股",
    category: "A股指数",
    price: 3968.30,
    prevClose: 3931.72,
    open: 3938.50,
    high: 3975.80,
    low: 3928.40,
    change: 36.58,
    changePct: 0.93,
    turnover: "3,926 亿",
    amplitude: "1.21%",
    turnoverRate: "0.86%",
    peTtm: "12.94",
    updatedAt: "2026-12-07 15:00",
    breadth: {
      title: "沪深300成分表现",
      up: 214,
      flat: 12,
      down: 74,
      totalTurnover: "3,926 亿",
      leadingSectors: ["非银金融 +1.8%", "电力设备 +1.6%", "通信龙头 +1.5%"],
    },
    series: {
      "1d": buildSeries(
        INTRADAY_LABELS,
        [3938.5, 3944.2, 3936.8, 3931.2, 3942.6, 3949.8, 3947.4, 3955.2, 3953.6, 3958.4, 3964.2, 3961.8, 3967.5, 3973.4, 3966.8, 3970.2, 3968.3],
        VOL_C
      ),
      "5d": buildSeries(
        FIVE_DAY_LABELS,
        [3884.2, 3896.5, 3891.8, 3904.6, 3912.4, 3902.8, 3911.5, 3924.2, 3918.6, 3928.4, 3936.2, 3931.72, 3942.6, 3953.6, 3964.2, 3970.2, 3968.3],
        VOL_B
      ),
      "1m": buildSeries(
        ONE_MONTH_LABELS,
        [3826.4, 3848.2, 3836.5, 3818.9, 3834.6, 3862.4, 3878.2, 3868.5, 3894.6, 3912.4, 3898.6, 3918.2, 3912.8, 3926.4, 3934.8, 3931.72, 3968.3],
        VOL_A
      ),
      "1y": buildSeries(
        ONE_YEAR_LABELS,
        [3431.2, 3342.6, 3496.8, 3568.4, 3612.5, 3648.2, 3534.6, 3468.2, 3412.8, 3768.4, 3892.6, 3846.2, 3912.4, 3882.6, 3924.8, 3931.72, 3968.3],
        VOL_C
      ),
    },
  },
  {
    id: "star50",
    name: "科创50",
    shortName: "科创50",
    code: "000688.SH",
    market: "A股",
    category: "A股指数",
    price: 1046.85,
    prevClose: 1024.50,
    open: 1028.40,
    high: 1054.20,
    low: 1023.10,
    change: 22.35,
    changePct: 2.18,
    turnover: "1,184 亿",
    amplitude: "3.04%",
    turnoverRate: "2.94%",
    peTtm: "48.30",
    updatedAt: "2026-12-07 15:00",
    breadth: {
      title: "科创50成分表现",
      up: 41,
      flat: 1,
      down: 8,
      totalTurnover: "1,184 亿",
      leadingSectors: ["芯片设计 +3.4%", "半导体设备 +2.9%", "生物器械 +1.2%"],
    },
    series: generateScaledSeries(1046.85, 2.18, 2.1),
  },
  {
    id: "csidiv",
    name: "中证红利",
    shortName: "中证红利",
    code: "000922.CSI",
    market: "A股",
    category: "A股指数",
    price: 5284.60,
    prevClose: 5228.40,
    open: 5234.10,
    high: 5296.40,
    low: 5226.20,
    change: 56.20,
    changePct: 1.07,
    turnover: "946 亿",
    amplitude: "1.34%",
    turnoverRate: "0.72%",
    peTtm: "7.84",
    updatedAt: "2026-12-07 15:00",
    breadth: {
      title: "中证红利成分表现",
      up: 78,
      flat: 5,
      down: 17,
      totalTurnover: "946 亿",
      leadingSectors: ["国有大行 +1.6%", "水电公用 +1.4%", "煤炭高息 +1.1%"],
    },
    series: generateScaledSeries(5284.6, 1.07, 3.4),
  },
  {
    id: "hsi",
    name: "恒生指数",
    shortName: "恒指",
    code: "HSI.HK",
    market: "港股",
    category: "港美及亚太",
    price: 19846.70,
    prevClose: 19930.42,
    open: 19952.10,
    high: 19988.60,
    low: 19784.30,
    change: -83.72,
    changePct: -0.42,
    turnover: "1,482 亿港元",
    amplitude: "1.02%",
    turnoverRate: "0.64%",
    peTtm: "9.86",
    updatedAt: "2026-12-07 16:08",
    breadth: {
      title: "恒指成分涨跌分布",
      up: 31,
      flat: 5,
      down: 46,
      totalTurnover: "1,482 亿港元",
      leadingSectors: ["高股息公用 +1.1%", "生物医药 +0.7%", "科技互联网 -0.9%"],
    },
    series: {
      "1d": buildSeries(
        INTRADAY_LABELS,
        [19952.1, 19978.4, 19962.8, 19934.2, 19912.5, 19896.4, 19908.2, 19884.6, 19868.4, 19852.8, 19824.6, 19806.2, 19796.8, 19818.4, 19834.2, 19852.6, 19846.7],
        VOL_B
      ),
      "5d": buildSeries(
        FIVE_DAY_LABELS,
        [19684.2, 19742.6, 19788.4, 19846.2, 19892.5, 19854.8, 19912.4, 19968.2, 19942.6, 19984.5, 19956.8, 19930.42, 19912.5, 19868.4, 19824.6, 19852.6, 19846.7],
        VOL_C
      ),
      "1m": buildSeries(
        ONE_MONTH_LABELS,
        [19426.8, 19548.2, 19482.6, 19364.5, 19442.8, 19618.4, 19724.6, 19682.4, 19796.2, 19884.5, 19812.6, 19926.4, 19894.2, 19958.6, 19946.2, 19930.42, 19846.7],
        VOL_A
      ),
      "1y": buildSeries(
        ONE_YEAR_LABELS,
        [16824.5, 16142.8, 16986.4, 17428.2, 18124.6, 18642.8, 18026.4, 17648.2, 17892.6, 19486.4, 20248.6, 19842.2, 20124.8, 19786.4, 19962.5, 19930.42, 19846.7],
        VOL_B
      ),
    },
  },
  {
    id: "hstech",
    name: "恒生科技",
    shortName: "恒科",
    code: "HSTECH.HK",
    market: "港股",
    category: "港美及亚太",
    price: 4462.30,
    prevClose: 4512.80,
    open: 4524.10,
    high: 4538.90,
    low: 4436.20,
    change: -50.50,
    changePct: -1.12,
    turnover: "468 亿港元",
    amplitude: "2.28%",
    turnoverRate: "1.14%",
    peTtm: "21.40",
    updatedAt: "2026-12-07 16:08",
    breadth: {
      title: "恒生科技成分表现",
      up: 9,
      flat: 2,
      down: 19,
      totalTurnover: "468 亿港元",
      leadingSectors: ["智能汽车 +1.2%", "云软件 -0.8%", "电商平台 -1.6%"],
    },
    series: generateScaledSeries(4462.3, -1.12, 4.7),
  },
  {
    id: "ixic",
    name: "纳斯达克",
    shortName: "纳指",
    code: "IXIC.US",
    market: "美股",
    category: "港美及亚太",
    price: 19682.45,
    prevClose: 19549.51,
    open: 19578.20,
    high: 19714.80,
    low: 19542.60,
    change: 132.94,
    changePct: 0.68,
    turnover: "842 亿美元",
    amplitude: "0.88%",
    turnoverRate: "0.92%",
    peTtm: "34.50",
    updatedAt: "美东收盘参考",
    breadth: {
      title: "纳斯达克100表现",
      up: 67,
      flat: 3,
      down: 30,
      totalTurnover: "842 亿美元",
      leadingSectors: ["AI算力芯片 +2.4%", "云基础设施 +1.6%", "网络安全 +1.2%"],
    },
    series: {
      "1d": buildSeries(
        INTRADAY_LABELS,
        [19578.2, 19594.6, 19568.4, 19554.2, 19582.8, 19604.5, 19598.2, 19622.6, 19618.4, 19638.2, 19654.8, 19646.2, 19668.4, 19698.6, 19676.2, 19688.5, 19682.45],
        VOL_C
      ),
      "5d": buildSeries(
        FIVE_DAY_LABELS,
        [19284.6, 19342.2, 19318.5, 19386.4, 19428.2, 19394.6, 19448.5, 19496.2, 19472.8, 19518.4, 19562.6, 19549.51, 19582.8, 19618.4, 19654.8, 19688.5, 19682.45],
        VOL_A
      ),
      "1m": buildSeries(
        ONE_MONTH_LABELS,
        [18942.6, 19064.2, 19012.8, 18968.4, 19084.2, 19196.5, 19264.8, 19218.2, 19342.6, 19418.4, 19364.2, 19482.6, 19446.8, 19528.4, 19562.2, 19549.51, 19682.45],
        VOL_B
      ),
      "1y": buildSeries(
        ONE_YEAR_LABELS,
        [16482.5, 16894.2, 17246.8, 17562.4, 17128.6, 17842.5, 18264.8, 18042.2, 17786.4, 18462.8, 18924.6, 18742.2, 19168.4, 19042.8, 19386.2, 19549.51, 19682.45],
        VOL_C
      ),
    },
  },
  {
    id: "spx",
    name: "标普500",
    shortName: "标普500",
    code: "SPX.US",
    market: "美股",
    category: "港美及亚太",
    price: 6084.20,
    prevClose: 6052.75,
    open: 6059.40,
    high: 6095.10,
    low: 6048.30,
    change: 31.45,
    changePct: 0.52,
    turnover: "1,120 亿美元",
    amplitude: "0.77%",
    turnoverRate: "0.74%",
    peTtm: "25.80",
    updatedAt: "美东收盘参考",
    breadth: {
      title: "标普500成分表现",
      up: 326,
      flat: 12,
      down: 162,
      totalTurnover: "1,120 亿美元",
      leadingSectors: ["信息技术 +1.3%", "通信服务 +0.9%", "工业制造 +0.6%"],
    },
    series: generateScaledSeries(6084.2, 0.52, 5.5),
  },
  {
    id: "n225",
    name: "日经225",
    shortName: "日经",
    code: "N225.JP",
    market: "亚太",
    category: "港美及亚太",
    price: 39420.50,
    prevClose: 39634.60,
    open: 39580.00,
    high: 39660.20,
    low: 39315.40,
    change: -214.10,
    changePct: -0.54,
    turnover: "4.12 万亿日元",
    amplitude: "0.87%",
    turnoverRate: "0.81%",
    peTtm: "19.20",
    updatedAt: "东京收盘参考",
    breadth: {
      title: "日经225成分表现",
      up: 88,
      flat: 9,
      down: 128,
      totalTurnover: "4.12 万亿日元",
      leadingSectors: ["商社金融 +0.8%", "精密制造 -0.6%", "半导体设备 -1.4%"],
    },
    series: generateScaledSeries(39420.5, -0.54, 6.2),
  },
  {
    id: "ks11",
    name: "韩国综合",
    shortName: "韩综",
    code: "KS11.KR",
    market: "亚太",
    category: "港美及亚太",
    price: 2468.90,
    prevClose: 2477.32,
    open: 2480.10,
    high: 2486.40,
    low: 2461.20,
    change: -8.42,
    changePct: -0.34,
    turnover: "9.8 万亿韩元",
    amplitude: "1.02%",
    turnoverRate: "0.95%",
    peTtm: "12.40",
    updatedAt: "首尔收盘参考",
    breadth: {
      title: "KOSPI 成分表现",
      up: 368,
      flat: 62,
      down: 495,
      totalTurnover: "9.8 万亿韩元",
      leadingSectors: ["汽车制造 +0.9%", "电池材料 -0.7%", "存储芯片 -1.5%"],
    },
    series: generateScaledSeries(2468.9, -0.34, 7.1),
  },
  {
    id: "sec-semi",
    name: "半导体板块",
    shortName: "半导体",
    code: "BK0917",
    market: "板块",
    category: "热门板块",
    price: 3842.15,
    prevClose: 3733.80,
    open: 3748.50,
    high: 3868.90,
    low: 3741.20,
    change: 108.35,
    changePct: 2.90,
    turnover: "1,468 亿",
    amplitude: "3.42%",
    turnoverRate: "4.18%",
    peTtm: "56.20",
    updatedAt: "2026-12-07 15:00",
    breadth: {
      title: "半导体板块成分",
      up: 118,
      flat: 4,
      down: 22,
      totalTurnover: "1,468 亿",
      leadingSectors: ["光刻设备 +4.1%", "封装测试 +2.8%", "存储模组 +2.2%"],
    },
    series: generateScaledSeries(3842.15, 2.9, 8.3),
  },
  {
    id: "sec-ai",
    name: "人工智能",
    shortName: "AI板块",
    code: "BK0800",
    market: "板块",
    category: "热门板块",
    price: 2618.40,
    prevClose: 2566.80,
    open: 2574.10,
    high: 2634.50,
    low: 2562.40,
    change: 51.60,
    changePct: 2.01,
    turnover: "1,892 亿",
    amplitude: "2.81%",
    turnoverRate: "3.86%",
    peTtm: "49.70",
    updatedAt: "2026-12-07 15:00",
    breadth: {
      title: "人工智能板块成分",
      up: 164,
      flat: 9,
      down: 41,
      totalTurnover: "1,892 亿",
      leadingSectors: ["算力租赁 +3.5%", "光通信 +3.1%", "大模型应用 +1.8%"],
    },
    series: generateScaledSeries(2618.4, 2.01, 9.1),
  },
  {
    id: "sec-div",
    name: "低波红利",
    shortName: "低波红利",
    code: "H30269",
    market: "板块",
    category: "热门板块",
    price: 11482.30,
    prevClose: 11357.36,
    open: 11364.20,
    high: 11502.80,
    low: 11352.40,
    change: 124.94,
    changePct: 1.10,
    turnover: "684 亿",
    amplitude: "1.32%",
    turnoverRate: "0.61%",
    peTtm: "7.12",
    updatedAt: "2026-12-07 15:00",
    breadth: {
      title: "低波红利成分表现",
      up: 42,
      flat: 2,
      down: 6,
      totalTurnover: "684 亿",
      leadingSectors: ["城商银行 +1.5%", "高速公路 +1.3%", "火电水电 +1.2%"],
    },
    series: generateScaledSeries(11482.3, 1.1, 10.4),
  },
  {
    id: "sec-ev",
    name: "新能源车",
    shortName: "新能源",
    code: "BK0900",
    market: "板块",
    category: "热门板块",
    price: 2946.70,
    prevClose: 2911.20,
    open: 2916.40,
    high: 2962.80,
    low: 2906.50,
    change: 35.50,
    changePct: 1.22,
    turnover: "1,024 亿",
    amplitude: "1.93%",
    turnoverRate: "2.45%",
    peTtm: "27.40",
    updatedAt: "2026-12-07 15:00",
    breadth: {
      title: "新能源车板块成分",
      up: 94,
      flat: 6,
      down: 34,
      totalTurnover: "1,024 亿",
      leadingSectors: ["固态电池 +2.4%", "智能座舱 +1.9%", "整车制造 +1.1%"],
    },
    series: generateScaledSeries(2946.7, 1.22, 11.2),
  },
];

export const ALL_WATCHLIST_CATALOG: WatchlistItem[] = [
  {
    id: "etf-159687",
    name: "亚太精选ETF南方",
    code: "159687",
    marketTag: "T+0",
    group: "ETF/基金",
    sector: "亚太精选",
    price: 1.586,
    decimals: 3,
    changePct: -1.37,
    changeVal: -0.022,
    open: 1.602,
    high: 1.608,
    low: 1.579,
    turnover: "4.62 亿",
    accentBar: true,
    spark: [1.608, 1.604, 1.598, 1.595, 1.591, 1.584, 1.589, 1.586],
  },
  {
    id: "etf-581000",
    name: "大盘成长主动ETF摩根",
    code: "581000",
    marketTag: "沪",
    group: "ETF/基金",
    sector: "大盘成长",
    price: 0.966,
    decimals: 3,
    changePct: -2.33,
    changeVal: -0.023,
    open: 0.985,
    high: 0.988,
    low: 0.961,
    turnover: "1.84 亿",
    spark: [0.988, 0.984, 0.979, 0.976, 0.972, 0.968, 0.964, 0.966],
  },
  {
    id: "idx-ks11",
    name: "韩国综合",
    code: "KS11",
    group: "港股/亚太",
    sector: "亚太指数",
    price: 2468.90,
    decimals: 2,
    changePct: -0.34,
    changeVal: -8.42,
    open: 2480.10,
    high: 2486.40,
    low: 2461.20,
    turnover: "9.8 万亿韩元",
    spark: [2480, 2484, 2476, 2472, 2468, 2465, 2470, 2468.9],
  },
  {
    id: "idx-n225",
    name: "日经指数",
    code: "N225",
    group: "港股/亚太",
    sector: "日股宽基",
    price: 39420.50,
    decimals: 2,
    changePct: -0.54,
    changeVal: -214.10,
    open: 39580.00,
    high: 39660.20,
    low: 39315.40,
    turnover: "4.12 万亿日元",
    spark: [39610, 39640, 39550, 39490, 39440, 39360, 39410, 39420.5],
  },
  {
    id: "idx-spx",
    name: "标普 500",
    code: "SPX",
    group: "美股",
    sector: "美股大盘",
    price: 6084.20,
    decimals: 2,
    changePct: 0.52,
    changeVal: 31.45,
    open: 6059.40,
    high: 6095.10,
    low: 6048.30,
    turnover: "1,120 亿美元",
    spark: [6054, 6061, 6058, 6069, 6074, 6081, 6088, 6084.2],
  },
  {
    id: "us-tsm",
    name: "台积电",
    code: "TSM",
    marketTag: "US",
    group: "美股",
    sector: "半导体代工",
    price: 358.410,
    decimals: 3,
    changePct: -4.69,
    changeVal: -17.640,
    preMarket: {
      label: "盘前",
      price: 351.250,
      changePct: -2.00,
      changeVal: -7.160,
    },
    open: 369.50,
    high: 371.20,
    low: 355.80,
    turnover: "68.4 亿美元",
    accentBar: true,
    spark: [371, 368, 366, 363, 360, 358, 356, 358.41],
  },
  {
    id: "us-nvda",
    name: "英伟达",
    code: "NVDA",
    marketTag: "US",
    group: "美股",
    sector: "AI算力芯片",
    price: 142.650,
    decimals: 3,
    changePct: 2.18,
    changeVal: 3.040,
    preMarket: {
      label: "盘前",
      price: 143.800,
      changePct: 0.81,
      changeVal: 1.150,
    },
    open: 140.10,
    high: 143.50,
    low: 139.40,
    turnover: "284 亿美元",
    accentBar: true,
    spark: [139.8, 140.5, 141.1, 140.9, 141.8, 142.4, 143.1, 142.65],
  },
  {
    id: "etf-520660",
    name: "港股通央企红利ETF南方",
    code: "520660",
    marketTag: "T+0",
    group: "红利低波",
    sector: "港股红利",
    price: 0.928,
    decimals: 3,
    changePct: 1.42,
    changeVal: 0.013,
    open: 0.916,
    high: 0.931,
    low: 0.914,
    turnover: "3.92 亿",
    spark: [0.915, 0.918, 0.920, 0.922, 0.924, 0.926, 0.930, 0.928],
  },
  {
    id: "etf-513530",
    name: "港股通红利ETF华泰柏瑞",
    code: "513530",
    marketTag: "T+0",
    group: "红利低波",
    sector: "港股红利",
    price: 1.474,
    decimals: 3,
    changePct: 0.48,
    changeVal: 0.007,
    open: 1.468,
    high: 1.479,
    low: 1.464,
    turnover: "2.48 亿",
    spark: [1.467, 1.469, 1.471, 1.470, 1.472, 1.475, 1.476, 1.474],
  },
  {
    id: "etf-512890",
    name: "红利低波ETF华泰柏瑞",
    code: "512890",
    marketTag: "沪",
    group: "红利低波",
    sector: "低波红利",
    price: 1.142,
    decimals: 3,
    changePct: 1.10,
    changeVal: 0.012,
    open: 1.131,
    high: 1.145,
    low: 1.129,
    turnover: "7.85 亿",
    spark: [1.130, 1.132, 1.135, 1.136, 1.139, 1.141, 1.144, 1.142],
  },
  {
    id: "hk-00700",
    name: "腾讯控股",
    code: "00700",
    marketTag: "HK",
    group: "港股/亚太",
    sector: "港股科技",
    price: 412.60,
    decimals: 2,
    changePct: 0.88,
    changeVal: 3.60,
    open: 409.40,
    high: 415.20,
    low: 408.20,
    turnover: "96.4 亿港元",
    spark: [409.4, 410.2, 411.0, 410.6, 412.0, 413.4, 414.0, 412.6],
  },
  {
    id: "etf-513100",
    name: "纳指ETF国泰",
    code: "513100",
    marketTag: "T+0",
    group: "ETF/基金",
    sector: "纳斯达克100",
    price: 1.682,
    decimals: 3,
    changePct: 0.72,
    changeVal: 0.012,
    open: 1.672,
    high: 1.686,
    low: 1.668,
    turnover: "6.41 亿",
    spark: [1.671, 1.674, 1.673, 1.677, 1.679, 1.681, 1.684, 1.682],
  },
  {
    id: "etf-513500",
    name: "标普500ETF博时",
    code: "513500",
    marketTag: "T+0",
    group: "ETF/基金",
    sector: "标普500",
    price: 2.094,
    decimals: 3,
    changePct: 0.58,
    changeVal: 0.012,
    open: 2.083,
    high: 2.098,
    low: 2.080,
    turnover: "5.18 亿",
    spark: [2.082, 2.085, 2.087, 2.086, 2.090, 2.092, 2.095, 2.094],
  },
  {
    id: "cn-600887",
    name: "伊利股份",
    code: "600887",
    marketTag: "沪",
    group: "A股",
    sector: "必选消费",
    price: 29.84,
    decimals: 2,
    changePct: 0.64,
    changeVal: 0.19,
    open: 29.68,
    high: 29.96,
    low: 29.55,
    turnover: "14.2 亿",
    spark: [29.68, 29.72, 29.70, 29.76, 29.81, 29.88, 29.90, 29.84],
  },
  {
    id: "cn-600900",
    name: "长江电力",
    code: "600900",
    marketTag: "沪",
    group: "红利低波",
    sector: "水电高息",
    price: 29.16,
    decimals: 2,
    changePct: 1.25,
    changeVal: 0.36,
    open: 28.82,
    high: 29.28,
    low: 28.76,
    turnover: "21.6 亿",
    spark: [28.82, 28.88, 28.94, 28.98, 29.05, 29.12, 29.20, 29.16],
  },
  {
    id: "cn-300750",
    name: "宁德时代",
    code: "300750",
    marketTag: "深",
    group: "A股",
    sector: "动力电池",
    price: 268.50,
    decimals: 2,
    changePct: 2.14,
    changeVal: 5.62,
    open: 263.40,
    high: 270.80,
    low: 262.10,
    turnover: "84.6 亿",
    spark: [263.4, 264.8, 265.2, 266.9, 267.4, 269.1, 269.8, 268.5],
  },
  {
    id: "cn-688981",
    name: "中芯国际",
    code: "688981",
    marketTag: "沪",
    group: "A股",
    sector: "半导体代工",
    price: 96.42,
    decimals: 2,
    changePct: 3.45,
    changeVal: 3.22,
    open: 93.80,
    high: 97.60,
    low: 93.40,
    turnover: "112.4 亿",
    spark: [93.8, 94.4, 95.0, 94.8, 95.6, 96.8, 97.1, 96.42],
  },
  {
    id: "us-aapl",
    name: "苹果",
    code: "AAPL",
    marketTag: "US",
    group: "美股",
    sector: "消费电子",
    price: 242.840,
    decimals: 3,
    changePct: 0.96,
    changeVal: 2.310,
    open: 240.90,
    high: 243.60,
    low: 240.20,
    turnover: "96.2 亿美元",
    spark: [240.9, 241.3, 241.6, 241.9, 242.2, 242.9, 243.2, 242.84],
  },
  {
    id: "us-msft",
    name: "微软",
    code: "MSFT",
    marketTag: "US",
    group: "美股",
    sector: "云计算AI",
    price: 446.200,
    decimals: 3,
    changePct: 1.12,
    changeVal: 4.940,
    open: 442.10,
    high: 447.80,
    low: 441.50,
    turnover: "81.5 亿美元",
    spark: [442.1, 443.0, 443.6, 444.2, 445.0, 445.9, 446.8, 446.2],
  },
  {
    id: "hk-09988",
    name: "阿里巴巴-W",
    code: "09988",
    marketTag: "HK",
    group: "港股/亚太",
    sector: "港股科技",
    price: 86.45,
    decimals: 2,
    changePct: -0.92,
    changeVal: -0.80,
    open: 87.30,
    high: 87.65,
    low: 85.90,
    turnover: "62.8 亿港元",
    spark: [87.3, 87.4, 87.0, 86.8, 86.5, 86.2, 86.6, 86.45],
  },
];

export const MARKET_TREND_SUMMARY = {
  shortName: ALL_MARKET_BOARDS[0].shortName,
  changePct: ALL_MARKET_BOARDS[0].changePct,
  isUp: ALL_MARKET_BOARDS[0].change >= 0,
  badgeText: `${ALL_MARKET_BOARDS[0].shortName} ${ALL_MARKET_BOARDS[0].change >= 0 ? "+" : ""}${ALL_MARKET_BOARDS[0].changePct.toFixed(2)}%`,
};
