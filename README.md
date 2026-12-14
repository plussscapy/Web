# 见势 TRENDLENS（Next.js 全栈工程 + Cloudflare D1）

面向移动优先阅读体验的股市与财经资讯网站，支持多来源聚合展示、来源与时间清晰标注、浅色/暗色双主题切换、独立搜索结果页、底部上滑文章弹窗，以及基于 **Cloudflare D1** 的文章、信源与用户全量状态云端持久化。

## 技术栈与架构

- **框架**：Next.js 15（App Router）+ React 19 + TypeScript
- **样式**：Tailwind CSS + 双主题 CSS 语义变量
- **网站托管**：Cloudflare Workers，通过 OpenNext 运行 Next.js 页面和 API 路由
- **数据库**：Cloudflare D1（SQLite）。网站 Worker 通过 `NEWS_DB` 原生绑定访问现有数据库，本地 Next.js 和 Netlify 可通过 REST API 访问。
- **数据表（见 `db/schema.sql`）**：
  - `sources`：官方一手与权威财经媒体信源表
  - `articles`：资讯文章表（含实时收藏计数）
  - `market_snapshots`：大盘指数、自选标的、日韩与全球热点板块实时行情快照表
  - `ingest_runs`：定时抓取运行日志表（用于健康检查与信源排障）
  - `user_profiles`：用户资料与偏好（昵称、头像、主题、涨跌配色、字号、自动摘要、自定义行情看板、自选标的）
  - `user_bookmarks`：用户收藏列表
  - `user_reading_history`：用户最近阅读历史（按账号保留最近阅读的 10 篇，重复阅读置顶）

## 定时抓取引擎（Cloudflare Workers Cron）

位于 [`crawler/`](./crawler) 目录，使用 Cloudflare Workers 原生 D1 Binding 直连 `ai-news-db`（零中间 HTTP Token 开销，纯规则清洗，无第三方 AI 费用）：

- **实时资讯（`*/5 * * * *`，深夜自动降频）**：并发抓取华尔街见闻、第一财经、格隆汇、港交所披露易、巨潮资讯 CNINFO、美联储 Fed RSS、SEC EDGAR（8-K），按确定性 ID 幂等去重入库并从最近 48 小时的资讯中按市场影响、站内阅读和收藏、信源重要标记与时效挑选首页头条和次焦点。保留信源发布时间，瀑布流按发布时间倒序，未知时间排在末尾。
- **补充信源（每半小时）**：新浪财经滚动新闻、中新网财经 RSS、欧洲央行、英格兰银行、美国经济分析局，以及 Aswath Damodaran、Ben Carlson、Meb Faber 的博客和 Kyla Scanlon 的 Bluesky 公开订阅。作者内容标为「个人发布」，保留作者、发布时间、简短预览和原文链接。
- **核心行情与分时（`* * * * *`）**：交易时段每分钟写入指数和分时快照，供历史曲线与上游暂时不可用时读取。
- **日韩市场、全球热点板块与历史 K 线（`4-59/15 * * * *`）**：指数和可关注行业的日 K、近五日走势按两组交替刷新。数据来自腾讯财经、东方财富、同花顺和 Yahoo Finance。周 K、月 K 由日 K 聚合。标普 500 进入默认大盘看板，另支持纳斯达克 100、道琼斯、罗素 2000 和银行、证券、电力等 A 股行业。
- **每日数据清理（`0 19 * * *`，北京时间 03:00）**：自动清理 30 天前未被用户收藏的旧资讯及 14 天前抓取日志。
- **接口与观测**：
  - 网站行情接口：`/api/market` 刷新报价、盘面宽度与美股主题样本，`/api/market/series` 单独刷新所选走势图，`/api/market/holdings` 提供 ETF 披露持仓及其报价、分时。页面可见时以 1 秒为周期请求，切回页面时立即请求。同一服务实例内的并发请求共享最近一次采集结果。
  - 以行情源的证券代码和时间戳为准。源端延迟与停牌、休市期间可能没有新的报价。缺失字段显示为破折号，走势图只使用来源返回的有效交易数据。A 股全日分时保留开盘竞价实际成交、连续竞价和收盘竞价。开盘成交时间沿用来源标记，不在 09:26 和 09:30 之间搬移或补量。
  - 抓取状态检查：`/api/health/db`（可查看 `market_snapshots` 更新时间与最近 10 条 `ingest_runs`）
  - 本地更新 Worker：进入 `crawler/` 目录执行 `npm install && npm run deploy`（通过 `wrangler.jsonc` 部署）

已有数据库需在升级抓取 Worker 前执行 `db/migrations/0001_article_source_priority.sql`。新数据库直接使用 `db/schema.sql`。

## 账号与跨设备同步

在「我的」使用邮箱和密码注册或登录。访客可继续阅读、收藏和设置自选。注册会保留当前浏览器的个人数据。登录已有账号时会合并访客的收藏与阅读历史，自选、看板和偏好以账号为准。新闻页的列表位置和筛选保存在当前标签页。

已有 D1 数据库需按顺序应用缺少的迁移。课程和账号分别使用 `db/migrations/0003_stock_basics_activation.sql` 与 `db/migrations/0004_password_auth.sql`，上线账号注销前应用 `db/migrations/0005_account_deletion.sql`。新库执行 `db/schema.sql` 即可。

- 用 `openssl rand -hex 32` 生成 `AUTH_SECRET`，保存在 Worker Secrets 或本地 `.env.local` 中。已创建账号依赖这份密钥验证密码，部署更新时持续使用相同的值。
- 公开部署配置 `TURNSTILE_SITE_KEY` 和 `TURNSTILE_SECRET_KEY`，并在 Turnstile 允许的网站主机名中加上站点域名。登录频控使用 Cloudflare 边缘写入的 `CF-Connecting-IP`。使用其他代理时应由可信代理设置并覆盖该请求头。
- 使用自己能访问的邮箱注册。仅发送找回密码邮件，包含 10 分钟内有效的 6 位数字重置码。同一账号和邮箱两次申请间隔至少 60 秒，滚动 24 小时最多 5 次。
- 本地 Next.js 开发时，在使用测试 D1 的前提下设置 `AUTH_DEV_LOG_RESET=1`，从服务端终端读取重置码。通过 localhost 或回环地址访问时，可以在测试环境留空 Turnstile 配置。
- 公共域名就绪后，在 Resend 验证发信域名，设置 `MAIL_PROVIDER=resend`、`MAIL_API_KEY`、`MAIL_FROM`（如 `见势 TRENDLENS <no-reply@mail.example.com>`）。未配置发信时，自助找回处于未启用状态。

## 股票基础知识激活码

从「我的 → 市场工具 → 股票基础知识」打开课程。登录后即可免费试读前三章，兑换激活码后解锁全部内容。成功打开的章节记为已读，记录随账号同步。

已有 D1 数据库应用 `db/migrations/0006_stock_basics_read_lessons.sql` 后启用阅读记录。注销账号时自动清除对应记录。

首次启用时将 `db/migrations/0003_stock_basics_activation.sql` 应用到已有 D1 数据库。新库的 `db/schema.sql` 已包含激活码表。购码跳转默认关闭，示例配置使用占位地址 `https://example.invalid/stock-basics`。将 `STOCK_BASICS_PURCHASE_URL` 改为第三方平台的 HTTPS 商品页地址即可开启跳转。

在仓库外指定一个**尚未创建**的私有输出目录，每个激活码占一行。示例生成 100 个激活码。

```bash
node scripts/issue-stock-basics-codes.mjs 100 ../stock-basics-batch-001
npx wrangler d1 execute NEWS_DB --remote --file=../stock-basics-batch-001/import.sql
```

D1 导入成功后，将 `codes.txt` 录入第三方平台的自动发货库存。请私下保管明文文件。激活码只能在登录后兑换，兑换成功即绑定账号。换设备登录同一个账号即可继续阅读。此前以访客身份激活过的读者，可在保留原 Cookie 的浏览器登录，将课程授权绑定到账号。

撤销时可用课文水印上的 16 位匿名编号定位已激活记录。以下 SQL 中以实际编号替换 `<编号>`。

```sql
UPDATE stock_basics_activation_codes
SET revoked_at = datetime('now')
WHERE upper(substr(code_hash, 1, 16)) = '<编号>' AND redeemed_at IS NOT NULL AND revoked_at IS NULL;
```

## 部署网站到 Cloudflare Workers

在没有本地 `.env*` 配置文件的干净检出目录中执行。OpenNext 会将这些文件的值编译进 Worker，网站 Worker 使用 D1 原生绑定即可。示例文件 `.env.example` 可以保留。

```bash
npm ci
npx wrangler login
npm run cf:deploy
```

`wrangler.jsonc` 将网站 Worker `ai-news` 绑定到现有 `ai-news-db`。网站部署后使用 `NEWS_DB`，无需为运行时配置 D1 API Token。资讯和行情仍由 `crawler/` 的 `ai-news-crawler` 定时写入同一数据库。

首次创建网站 Worker 需要数据库所属账号的 Workers 产品级 Admin 权限。更新已有 Worker 只需该 Worker 的 Editor 权限。

在部署输出的 `workers.dev` 地址检查首页、行情、搜索和 `/api/health/db`。健康检查应返回 `ok: true`、`mode: "cloudflare-d1"` 和 `connection: "binding"`。如使用自有域名，验证通过后在 Worker 的 **Domains & Routes** 中配置现有域名，并复查 HTTPS 和用户状态接口。原网站只有 `netlify.app` 地址时，Cloudflare 会提供新的访问地址。

需要在本地 Worker 环境验证时，在同一目录初始化本地 D1 并启动预览：

```bash
npx wrangler d1 execute NEWS_DB --local --file=db/schema.sql
npm run cf:preview
```

## 本地 Next.js / Netlify 环境变量

复制 `.env.example` 为 `.env.local`，或在 Netlify 中配置以下变量，以便通过 REST API 访问 D1：

```bash
CLOUDFLARE_ACCOUNT_ID=3b2337b3ca1b349838e76e7a6274c19c
CLOUDFLARE_D1_DATABASE_ID=30ba4c96-f84f-4e2b-90fa-bc6df33ef745
CLOUDFLARE_API_TOKEN=你的仅具备_D1_Edit_权限的_API_Token
```

> 说明：
> - 切勿将 `.env.local` 或真实 `CLOUDFLARE_API_TOKEN` 提交到 GitHub。
> - 未配置 D1 连接的本地或 Netlify 环境使用内置演示数据与浏览器本地缓存。
> - 部署后可访问 `/api/health/db` 一键检查数据库连接状态与各表行数。

## 本地启动与验证

本机 Node.js 已便携安装于 `/Users/zcy/.local/node/bin`。

```bash
export PATH="/Users/zcy/.local/node/bin:$PATH"
cd /Users/zcy/Documents/网站/行业网站/ai-news
npm install
npm run dev
```

- **本机浏览器访问**：`http://localhost:3000`
- **数据库健康检查**：`http://localhost:3000/api/health/db`
- **文章接口**：`http://localhost:3000/api/articles`
- **信源接口**：`http://localhost:3000/api/sources`
- **用户状态接口**：`http://localhost:3000/api/user/state`

## 推送到 GitHub

在 GitHub 新建一个空仓库（不要勾选初始化 README / .gitignore）后，在项目根目录执行：

```bash
git remote add origin https://github.com/<你的用户名>/<你的仓库名>.git
git branch -M main
git push -u origin main
```

如启用 Cloudflare Workers Builds，可连接该 GitHub 仓库并将部署命令设为 `npm run cf:deploy`。

### 行情数据核验

运行 `node scripts/check-market.mjs` 离线检查解析、分时量、聚合和历史快照的往返一致性。加 `--live` 可只读抓取各板块的实际报价、分钟、五日和日线，按交易日期打印源名与合计。休市后核对最合适。上游不可用时会报告缺项。

- 腾讯沪深分时第三列是累计量，按交易日去重、排序后差分。腾讯恒指和恒科第三列与成交额相关，不能作为成交量。东方财富分时第六列直接按分钟读取。不同数据源使用各自的统计范围。
- 缺量不补零，全日只有零的量不显示。有对应已收盘日量或沪深双源收盘分时时，分时合计偏差超过 0.1% 会隐藏当日分时量，价格保留。0.1% 是本站的容差，不能证明每分钟都已独立核实。
- 历史快照使用 `bars-v1` 紧凑编码，读取端兼容旧对象。发布时先更新网站读取端，再更新采集 Worker。旧记录没有明确提供方时显示“来源未标注”。

### 同花顺行业行情

银行、证券、电力、化学制药、软件开发、煤炭开采加工、汽车零部件使用[同花顺行业指数](https://q.10jqka.com.cn/thshy/)。保留看板关注 ID，展示同花顺实际名称、代码和点位。旧东方财富 BK 快照不能拼接到这些指数。有色金属沿用东方财富 BK0478。

- 通过同花顺 `v6/time` 批量读取分钟价格、昨收和交易日期，同一网站实例缓存 30 秒。分时第五列为该分钟成交股数，第三列为成交额。日内最高、最低和成交额从同日同价的 `00/today` 读取。
- 通过 `v6/line` 的 `00` 日线和 `30` 五分钟线读取历史。五分钟线沿用同花顺的区间结束时刻。校验来源代码、名称和交易日，保留同源有效快照，不从其他指数补点。单独检查同花顺可在收盘后运行 `node scripts/check-market.mjs --ths-live`。
