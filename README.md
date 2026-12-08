# 股市资讯（Next.js 全栈工程 + Cloudflare D1）

面向移动优先阅读体验的股市与财经资讯网站，支持多来源聚合展示、来源与时间清晰标注、浅色/暗色双主题切换、独立搜索结果页、底部上滑文章弹窗，以及基于 **Cloudflare D1** 的文章、信源与用户全量状态云端持久化。

## 技术栈与架构

- **框架**：Next.js 15（App Router）+ React 19 + TypeScript
- **样式**：Tailwind CSS + 双主题 CSS 语义变量
- **数据库**：Cloudflare D1（SQLite，通过 HTTP REST API 跨云访问，当前支持 Netlify 部署，后续可零改造迁移至阿里云）
- **数据表（见 `db/schema.sql`）**：
  - `sources`：官方一手与权威财经媒体信源表
  - `articles`：资讯文章表（含实时收藏计数）
  - `user_profiles`：用户资料与偏好（昵称、头像、主题、涨跌配色、字号、自动摘要、屏蔽信源、自定义行情看板、自选标的）
  - `user_bookmarks`：用户收藏列表
  - `user_reading_history`：用户最近阅读历史（自动保留最新 20 条）

## 环境变量配置

复制 `.env.example` 为 `.env.local`（本地开发）或在 Netlify / 阿里云控制台环境变量中配置以下 3 项：

```bash
CLOUDFLARE_ACCOUNT_ID=3b2337b3ca1b349838e76e7a6274c19c
CLOUDFLARE_D1_DATABASE_ID=30ba4c96-f84f-4e2b-90fa-bc6df33ef745
CLOUDFLARE_API_TOKEN=你的仅具备_D1_Edit_权限的_API_Token
```

> 说明：
> - 切勿将 `.env.local` 或真实 `CLOUDFLARE_API_TOKEN` 提交到 GitHub。
> - 若暂未配置 `CLOUDFLARE_API_TOKEN`，应用会自动优雅降级为内置演示数据与浏览器本地缓存，不会报错白屏；配置完成后立即切入 `cloudflare-d1` 模式。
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

随后在 Netlify（或未来阿里云）连接该 GitHub 仓库并配置上述 3 个环境变量，每次 `git push` 即可自动构建上线。
