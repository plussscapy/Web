# 行情核验记录 · 2026-12-11 交易日

2026-12-12 读取腾讯财经、东方财富、Yahoo Finance 的公开响应，并只读检查项目 D1 快照。下表来自本地重放真实的单日行情响应，不代表线上已部署。上游链接会随交易日更新。数字沿用各来源的原始单位，沪深以手计，跨市场不可直接相加。

27 个板块均取得分时价格，23 个保留分时量。腾讯累计量按相邻有效分钟差分。东方财富分钟量来自 f56，参照值取同标的东财批量行情 f5。两列来自同一家时只能验证内部一致性。0.1% 是项目采用的异常筛查容差，不能证明每笔成交无误。

| 标的 | 分时来源与代码 | 原始分钟合计 | 东财日量 | 处理 |
| --- | --- | ---: | ---: | --- |
| 上证指数 | [腾讯 sh000001](https://web.ifzq.gtimg.cn/appstock/app/minute/query?code=sh000001) | 558,403,534 | 558,403,534 | 保留 |
| 深证成指 | [腾讯 sz399001](https://web.ifzq.gtimg.cn/appstock/app/minute/query?code=sz399001) | 613,735,966 | 613,735,966 | 保留 |
| 创业板指 | [腾讯 sz399006](https://web.ifzq.gtimg.cn/appstock/app/minute/query?code=sz399006) | 165,702,715 | 173,531,788 | 双源差异，隐藏量 |
| 沪深300 | [腾讯 sh000300](https://web.ifzq.gtimg.cn/appstock/app/minute/query?code=sh000300) | 227,797,541 | 227,797,541 | 保留 |
| 科创50 | [腾讯 sh000688](https://web.ifzq.gtimg.cn/appstock/app/minute/query?code=sh000688) | 16,921,513 | 16,921,513 | 保留 |
| 中证红利 | [腾讯 sh000922](https://web.ifzq.gtimg.cn/appstock/app/minute/query?code=sh000922) | 90,907,159 | 90,907,159 | 保留 |
| 恒生指数 | [东财 100.HSI](https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1&secid=100.HSI) | 12,179,450,760 | 12,179,450,880 | 保留 |
| 恒生科技 | [东财 124.HSTECH](https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1&secid=124.HSTECH) | 2,183,857,147 | 2,183,857,152 | 保留 |
| 纳斯达克综合指数 | [东财 100.NDX](https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1&secid=100.NDX) | 9,733,141,927 | 9,732,739,328 | 保留 |
| 标普 500 | [东财 100.SPX](https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1&secid=100.SPX) | 2,620,764,792 | 3,636,278,080 | 分时与日量不符，隐藏量 |
| 纳斯达克 100 | [东财 100.NDX100](https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1&secid=100.NDX100) | 1,880,817,343 | 1,880,803,136 | 保留 |
| 道琼斯工业平均指数 | [东财 100.DJIA](https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1&secid=100.DJIA) | 606,975,879 | 606,975,872 | 保留 |
| 罗素 2000 | [Yahoo ^RUT](https://query1.finance.yahoo.com/v8/finance/chart/%5ERUT?range=1d&interval=1m) | 0 | 未取得 | 全零，隐藏量 |
| 日经225 | [东财 100.N225](https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1&secid=100.N225) | 0 | 0 | 全零，隐藏量 |
| 韩国综合 | [东财 100.KS11](https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1&secid=100.KS11) | 201,604 | 201,604 | 保留 |
| 半导体板块 | [东财 90.BK0917](https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1&secid=90.BK0917) | 117,060,257 | 117,060,260 | 保留 |
| 人工智能 | [东财 90.BK0800](https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1&secid=90.BK0800) | 217,053,893 | 217,053,892 | 保留 |
| 低波红利 | [东财 2.H30269](https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1&secid=2.H30269) | 53,246,006 | 53,246,012 | 保留 |
| 新能源车 | [东财 90.BK0900](https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1&secid=90.BK0900) | 128,580,319 | 128,580,313 | 保留 |
| 银行 | [东财 90.BK0475](https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1&secid=90.BK0475) | 58,763,908 | 58,763,906 | 保留 |
| 证券 | [东财 90.BK0473](https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1&secid=90.BK0473) | 21,964,147 | 21,964,139 | 保留 |
| 电力 | [东财 90.BK0428](https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1&secid=90.BK0428) | 59,067,945 | 59,067,944 | 保留 |
| 化学制药 | [东财 90.BK0465](https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1&secid=90.BK0465) | 19,365,357 | 19,365,353 | 保留 |
| 有色金属 | [东财 90.BK0478](https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1&secid=90.BK0478) | 39,314,695 | 39,314,698 | 保留 |
| 软件开发 | [东财 90.BK0737](https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1&secid=90.BK0737) | 30,539,370 | 30,539,368 | 保留 |
| 煤炭 | [东财 90.BK0437](https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1&secid=90.BK0437) | 14,830,720 | 14,830,713 | 保留 |
| 汽车零部件 | [东财 90.BK0481](https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1&secid=90.BK0481) | 28,586,171 | 28,586,170 | 保留 |

## 异常与证据

- 上证开盘成交 6,463,263 手在东财单日接口标为 09:26，腾讯标为 09:30。收盘 15:00 成交 14,369,780 手。全日按单一来源计入各一次。[上交所交易规则](https://www.sse.com.cn/lawandrules/sselawsrules2025/stocks/exchange/c/c_20260424_10816482.shtml)列明收盘集合竞价时间。
- [腾讯恒指](https://web.ifzq.gtimg.cn/appstock/app/minute/query?code=hkHSI)末行第三列 21,430,037，与第四列 214,300,368,001.251 除以一万取整后吻合。[腾讯恒科](https://web.ifzq.gtimg.cn/appstock/app/minute/query?code=hkHSTECH)同样符合该关系。两者均不采用腾讯该列作为成交量。
- 创业板指的腾讯累计量与其日线一致，东方财富分钟合计 173,531,791 与其日量仅差 3。两家数据差异原因尚未确认。标普 500 的 [Yahoo 分钟合计](https://query1.finance.yahoo.com/v8/finance/chart/%5EGSPC?range=1d&interval=1m)为 2,498,615,728，其日量为 3,638,493,000，也无法补足。日经 225 的东财和 Yahoo 分时量均为零，罗素 2000 的 Yahoo 分时量全零，未用 ETF 代替。
- D1 现有 16 个板块的历史快照已逐字段验证编码往返，原始 1,312,525 字节，紧凑编码 644,109 字节。原数据库未修改。8 个新增 A 股板块依赖东财，复测曾断连，无法保证持续可用。
- 通过 `node scripts/check-market.mjs --live` 可按当前交易日重新读取来源。实时请求受网络和交易时段影响。未标明提供方的旧快照不猜测来源。
- 上证五日分时另行对照了[腾讯五日接口](https://web.ifzq.gtimg.cn/appstock/app/day/query?code=sh000001)和[东方财富五日接口](https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=5&secid=1.000001)。12 月 7 日至 11 日分桶后的每日合计与腾讯原始尾行累计量逐日一致，依次为 455,226,318、463,646,977、434,697,901、473,409,966 和 558,403,534 手。

## 2026-12-12 同花顺行业指数接入复核

上文保留切换前的东财核验结果。以下 7 个行业改用[同花顺行业](https://q.10jqka.com.cn/thshy/)自身的指数和历史，点位不可与原来的 BK 序列拼接。有色金属仍使用 BK0478。

2026-12-11 每个行业取得 241 个分时点，分钟合计和日量一致。12 月 7 日至 11 日共 35 个行业交易日，每日五分钟线合计和日量、最后一根五分钟线收盘点位和日线收盘点位均一致。这是同一数据商的多接口校验。

| 行业 | 代码与分时接口 | 收盘点位 | 分钟合计（股） | 核验接口 |
| --- | --- | ---: | ---: | --- |
| 银行 | [881155](https://d.10jqka.com.cn/v6/time/48_881155/last.js) | 1452.979 | 5,876,390,600 | [日线](https://d.10jqka.com.cn/v6/line/48_881155/00/last390.js) · [五分钟线](https://d.10jqka.com.cn/v6/line/48_881155/30/last240.js) |
| 证券 | [881157](https://d.10jqka.com.cn/v6/time/48_881157/last.js) | 1287.086 | 2,196,414,000 | [日线](https://d.10jqka.com.cn/v6/line/48_881157/00/last390.js) · [五分钟线](https://d.10jqka.com.cn/v6/line/48_881157/30/last240.js) |
| 电力 | [881145](https://d.10jqka.com.cn/v6/time/48_881145/last.js) | 1731.546 | 5,754,774,300 | [日线](https://d.10jqka.com.cn/v6/line/48_881145/00/last390.js) · [五分钟线](https://d.10jqka.com.cn/v6/line/48_881145/30/last240.js) |
| 化学制药 | [881140](https://d.10jqka.com.cn/v6/time/48_881140/last.js) | 5329.387 | 1,941,869,400 | [日线](https://d.10jqka.com.cn/v6/line/48_881140/00/last390.js) · [五分钟线](https://d.10jqka.com.cn/v6/line/48_881140/30/last240.js) |
| 软件开发 | [881272](https://d.10jqka.com.cn/v6/time/48_881272/last.js) | 1738.009 | 2,856,488,500 | [日线](https://d.10jqka.com.cn/v6/line/48_881272/00/last390.js) · [五分钟线](https://d.10jqka.com.cn/v6/line/48_881272/30/last240.js) |
| 煤炭开采加工 | [881105](https://d.10jqka.com.cn/v6/time/48_881105/last.js) | 2640.011 | 1,688,556,700 | [日线](https://d.10jqka.com.cn/v6/line/48_881105/00/last390.js) · [五分钟线](https://d.10jqka.com.cn/v6/line/48_881105/30/last240.js) |
| 汽车零部件 | [881126](https://d.10jqka.com.cn/v6/time/48_881126/last.js) | 5012.370 | 2,785,390,200 | [日线](https://d.10jqka.com.cn/v6/line/48_881126/00/last390.js) · [五分钟线](https://d.10jqka.com.cn/v6/line/48_881126/30/last240.js) |

以上链接会随交易日更新。收盘后可用 `node scripts/check-market.mjs --ths-live` 复测。同花顺分时第五列为股数，第三列为成交额。请求历史数据时曾遇到 HTTP 502，最终在线复测 7 个行业均通过。
