# SEO / GEO strategy for Picklevibes

> Generated 2026-12-23 from onboarding profile v21 and playbook 212f827e00b1. Draft until you approve it in onboarding ring 6.

## 1. Product

- Product lines: 場地預約、活動及課程、積分充值、網上商店; first: 場地預約
- Customers: 匹克球愛好者;公司團建活動;聚會
- What SEO should drive: B
- Main competitor: thebaypickle.com; primary market: zh-HK

## 2. Where it stands

- Stage: **Just launched** (confirmed)
- Maturity: Technical L3 (partial evidence); Content L2; Authority L1; AI visibility L1; Measurement L2 (partial evidence)
- Weakest area: Authority, AI visibility

## 3. Three strategies

1. **Brand entity and AI visibility**:Build the brand entity: sameAs and platform profiles, Be readable by AI: llms.txt and consistent facts, Own page one for the Picklevibes name
2. **Indexing and cold start**:Draft index submissions: GSC, Bing, IndexNow, Find why pages are not indexed
3. **Links and partnerships**:Cold-start links: directories, launch platforms, communities, partner pages

## 4. 90-day roadmap

| # | When | Action | Pages | Metric | How to measure |
|---|---|---|---|---|---|
| 1 | Weeks 1-2 | **Build the brand entity: sameAs and platform profiles**:Complete sameAs in the homepage Organization markup and align every profile of Picklevibes to the brand fact card; consider Wikidata only if it qualifies | 首页结构化数据、社媒主页 | sameAs 数量;品牌词搜索结果第一页是自己的页数 | schema_lint.py;oracle_check.py |
| 3 | Weeks 1-2 | **Draft index submissions: GSC, Bing, IndexNow**:Draft the sitemap submission and IndexNow push (the user clicks submit), core pages for 場地預約、活動及課程、積分充值、網上商店 first; check the index rate after two weeks | sitemap.xml、核心页 | 已收录页 / sitemap 页 | GSC 页面报告;sitemap_audit.py |
| 7 | Week 1 | **Connect GSC and save the first baseline**:Connect GSC (service account or export) and save a first 28-day baseline: impressions, clicks, query count, brand vs non-brand; weekly ops compares to it | 测量 | 有 28 天基线 | gsc_api.py;monitor.py |
| 2 | Weeks 2-7 | **Cold-start links: directories, launch platforms, communities, partner pages**:List directories, launch platforms and communities 匹克球愛好者;公司團建活動;聚會 use, plus partner and integration pages, and draft each submission or outreach note (the user sends) | 站外:目录、上架平台、合作页 | 引用域数量 | directory_tracker.py;backlink_import.py |
| 4 | Weeks 2-7 | **First core content: 3-5 pieces per product line**:From validated question terms, write 3-5 pieces for 場地預約 answering what 匹克球愛好者;公司團建活動;聚會 ask before buying, each linking to the product page and leading to 'B' | 博客 / 指南 | 这批页的展示和点击 | GSC 按页过滤,8 周 |
| 9 | Weeks 2-13 | **Start the weekly ops sheet**:Run the weekly ops sheet for Picklevibes: hard alerts, this week's roadmap item, the single pick; four weeks in a row, watching 場地預約 | 测量 | 运营单期数和已读 | project.py ops weekly |
| 5 | Week 3 | **Be readable by AI: llms.txt and consistent facts**:Publish llms.txt listing core pages for 場地預約、活動及課程、積分充值、網上商店; check that the name and description of Picklevibes match across site, docs and social | llms.txt、品牌事实页 | AI 引荐流量开始出现 | ai_referral_log.py |
| 8 | Weeks 3-4 | **Find why pages are not indexed**:After two weeks, group unindexed 場地預約 pages in the GSC page report by reason (discovered, crawled not indexed, duplicate) and fix each group | 没收录的页 | 已收录页 / sitemap 页 | GSC 页面报告;sitemap_audit.py |
| 10 | Weeks 3-6 | **Comparison and alternative pages**:Build 'Picklevibes vs thebaypickle.com' and 'thebaypickle.com alternative' pages for 場地預約; only verifiable facts; say which 匹克球愛好者;公司團建活動;聚會 situation each fits | 对比页、替代页 | 对比页的非品牌点击和「B」 | GSC + GA4 按页,8 周 |
| 6 | Weeks 4-5 | **Own page one for the Picklevibes name**:Searching the brand should show the site, docs and official profiles on page one; if a namesake takes it, add profiles and a fact page | 首页、社媒主页 | 品牌词第一页自己的结果数 | oracle_check.py;人工搜一次 |

## 5. Metrics for this stage

- 收录:GSC 已收录页数 / sitemap 页数
- 展示:近 28 天展示和查询词数
- 品牌搜索:品牌词展示和点击
- 引用域:引用域数量

## 6. What we are not doing, and why

- 已经做完:先修 {product} 的体检 CRITICAL(health.critical=0)

## 7. Unconfirmed assumptions

- Unknown to the user (unconfirmed): jargon、capacity

## 8. Follow-up

- Weekly ops sheet: hard alerts > this week's roadmap item > the single pick (`project.py ops weekly`)
- Review the profile monthly and competitors and strategy quarterly; when the product changes, revisit that ring
