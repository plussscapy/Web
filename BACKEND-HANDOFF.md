# 阅读与收藏同步交接

2026-12-14，本地工作区有本轮之前的未提交更改，接续时保留现有文件。已发布 ai-news Worker 版本 446bede6-488f-4808-846b-8a1f4bc3ba27，已执行远程 D1 迁移 0007。

- 阅读历史由现有服务端会话确定用户，沿用游客登录时合并的逻辑。弹窗和独立详情页共用 recordRead。上限在 src/lib/reading-history.ts 中定义为 10，已有超量记录在下次阅读时按账号裁剪。
- src/lib/db/user-store.ts 将阅读写入、裁剪、返回列表及收藏人数放在同一批请求。D1 的 user_bookmarks 是人数依据。数据库触发器维护 articles.bookmark_count，覆盖清空、恢复和账号删除。
- 本次先发布 Worker，再执行 db/migrations/0007_reader_activity.sql。修正了 10 篇文章的收藏计数，复查 11,525 篇无差异。旧应用会手动增减计数，如需回滚，注意避免与新触发器同时写入。
- 线上版本标识、主题 CSS、首页、行情、搜索、我的、课程及 D1 健康检查、用户状态、新闻列表和单篇摘要均已通过只读检查。
- 本地验证用 npm run typecheck、node scripts/check-reader-activity.mjs 和 npm run build。SQLite 测试在内存中运行，需要 Node 22.13 或以上。尚需在测试环境验证真实 D1 会话、跨设备切换账号及弱网重连。
