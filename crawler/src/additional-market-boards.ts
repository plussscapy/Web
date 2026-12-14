export const ADDITIONAL_A_SHARE_SECTORS = [
  { id: "sec-bank", name: "银行", code: "881155", provider: "ths" },
  { id: "sec-brokerage", name: "证券", code: "881157", provider: "ths" },
  { id: "sec-power", name: "电力", code: "881145", provider: "ths" },
  { id: "sec-pharma", name: "化学制药", code: "881140", provider: "ths" },
  { id: "sec-metals", name: "有色金属", code: "BK0478", provider: "eastmoney" },
  { id: "sec-software", name: "软件开发", code: "881272", provider: "ths" },
  { id: "sec-coal", name: "煤炭开采加工", code: "881105", provider: "ths" },
  { id: "sec-auto-parts", name: "汽车零部件", code: "881126", provider: "ths" },
] as const;

export const ADDITIONAL_US_INDICES = [
  { id: "ndx", name: "纳斯达克 100", shortName: "纳指100", code: "NDX.US", tencent: "usNDX", yahoo: "^NDX" },
  { id: "dji", name: "道琼斯工业平均指数", shortName: "道琼斯", code: "DJI.US", tencent: "usDJI", yahoo: "^DJI" },
  { id: "rut", name: "罗素 2000", shortName: "罗素2000", code: "RUT.US", tencent: undefined, yahoo: "^RUT" },
] as const;
