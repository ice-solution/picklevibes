# 产品档案(seo-suite 开局)

> 由 onboard.py 生成,别手改;改内容用 onboard.py answer --correct。版本 v22,更新 2026-12-23T03:28:47Z。

站点:https://picklevibes.hk;仓库:工作区所在的仓库(..);阶段:2(已确认)

## 第 1 环 · 产品是什么(confirmed)

- product.name:Picklevibes(confirmed,出处 https://picklevibes.hk/)
- product.one_liner:Picklevibes 是香港最受歡迎的智能無人匹克球室。提供24小時網上自助租場服務，致力於提升您的球技與社交體驗。立即預約，輕鬆享受匹克球樂趣！(confirmed,出处 https://picklevibes.hk/)
- pricing.model:None(confirmed,出处 查过:https://picklevibes.hk/pricing、https://picklevibes.hk/、client/src/pages/pricing.tsx)
- product.lines:場地預約、活動及課程、積分充值、網上商店、VIP會員(confirmed,出处 client/src/App.tsx)
- conversion.primary:B(confirmed,出处 用户回答(第 1 环 conversion))
- customers:匹克球愛好者、公司團建活動、聚會(confirmed,出处 用户回答(第 1 环 customers))
- 答 main_line:場地預約
- 答 conversion:B
- 答 customers:匹克球愛好者;公司團建活動;聚會
- 答 profile_ok:未说

## 第 2 环 · 客户与搜索意图(confirmed)

- intents.inferred:購買:匹克球場租用 香港 / pickleball court hong kong / 匹克球場 預約 / 24小時匹克球場;了解:匹克球是什麼 / 匹克球規則 / 匹克球 初學;找活動:公司團建活動 香港 / team building 運動 / 生日派對 場地;比較:匹克球場 價錢 / 匹克球 vs 網球;課程:匹克球課程 香港 / 匹克球 教練(confirmed,出处 推測(第1環產品線+客戶),未有GSC數據)
- answer.jargon:None(unknown,出处 用户不知道)
- 答 pre_purchase_questions:有冇場地;有冇提供球拍;幾錢
- 答 seasonality:旺季:夏天同雨天(室內有冷氣,出面太熱);淡季:冬天
- 答 jargon:(用户不知道)

## 第 3 环 · 竞品(confirmed)

- competitors.serp:courts.theground.io(場地比較目錄);hkpicklehub.com(場地目錄);dink.hk(場地目錄);pickle.hk(場地目錄);linkcourt.app(攻略);lcsd.gov.hk(康文署 SmartPLAY)(confirmed,出处 WebSearch 2026-12-23:匹克球場 租場 香港 / pickleball court booking hong kong indoor / 24小時 室內匹克球場 香港 冷氣 / 匹克球 公司團建活動 香港)
- competitors.business:212hk.com(黃竹坑,團建強);thebaypickle.com(Bay Pickle 4間,團建/生日);pickle-human.com(荃灣24/7自助,免費借拍);ddclub.com.hk(九龍灣,團建);dinknchic.com(九龍灣24小時,團建);Pickle Ready;Pickle Lab;Pickledise;PickleIsland(confirmed,出处 同上 WebSearch;courts.theground.io 場地列表)
- 答 real_competitors:thebaypickle.com;212hk.com;Pickle Lab(其他係友好球館)
- 答 ignore:所有場地目錄網站(courts.theground.io;hkpicklehub.com;dink.hk;pickle.hk;linkcourt.app 等)
- 答 compliance:對外內容不可點名任何其他公司

## 第 4 环 · 现有资产与限制(confirmed)

- site.page_types:legal:2、other:2、about:1、help:1、pricing:1(confirmed,出处 https://picklevibes.hk/sitemap.xml)
- site.url_count:7(confirmed,出处 https://picklevibes.hk/sitemap.xml)
- tech.framework:spa(confirmed,出处 client/package.json)
- tech.rendering:spa(confirmed,出处 client/package.json)
- measurement.analytics:gtag、ga4、googletagmanager(confirmed,出处 client/public/index.html)
- measurement.analytics:gtag、ga4、googletagmanager(confirmed,出处 https://picklevibes.hk/)
- audit.findings:所有網址回傳同一個 index.html 空殼(同一 title/description,canonical 全部指去首頁,內容約 29 字);不存在嘅網址都回 200(軟 404),llms.txt 都係回 HTML;/about 301 去 http://picklevibes.hk/about/ 再 403(client/public/about 資料夾撞路由);Cloudflare 託管 (confirmed,出处 project.py run triage history/20261223-120748 + curl 2026-12-23)
- answer.capacity:None(unknown,出处 用户不知道)
- 答 history:(已答,存在 context/private/)
- 答 team_budget:(已答,存在 context/private/)
- 答 access:GSC、GA4、CMS、DNS 權限全部喺用戶手;轉化埋點未說
- 答 capacity:(用户不知道)

## 第 5 环 · 市场与关键词版图(confirmed)

- market.languages:zh-HK(corrected,出处 用户纠正)
- market.languages:zh-HK(corrected,出处 用户纠正)
- topic_clusters:1 租場(核心):匹克球場租場 香港 / 荔枝角匹克球場 / 尖沙咀匹克球場 / 24小時匹克球場;2 價錢同器材:匹克球場 價錢 / 有冇借球拍 / 第一次打匹克球要帶咩;3 天氣同季節:室內冷氣匹克球場 / 落雨打波 / 夏天室內運動;4 團建同聚會:公司團建活動 匹克球 / 生日派對 運動場地 / 聚會好去處;5 入門:匹克球規則 / 匹克球入門 / 匹克球課程(confirmed,出处 第2環客戶問題+旺季,第3環搜尋結果(未有GSC數據))
- 答 market_first:zh-HK
- 答 formats:對比頁;工具/計算器;程序化頁面;視頻;文章(人手不足,除非由 agent 起草)
- 答 deny_topics:没有

## 第 6 环 · 策略与路线(confirmed)

- 答 approve_plan:可以
- 答 deadline:没有
- 答 kpi_target:未说

## 变更记录

- v1 2026-12-23T02:56:04Z 开局:从 product_scan 起草 12 条事实(全部未确认)
- v2 2026-12-23T02:56:04Z 阶段初判:刚上线(guess)
- v3 2026-12-23T02:56:04Z 第 1 环发给用户
- v4 2026-12-23T02:56:20Z agent 记:product.lines(第 1 环,未确认)
- v5 2026-12-23T03:00:36Z 第 1 环记答案 3 条
- v6 2026-12-23T03:00:43Z 第 1 环记答案 4 条,确认
- v7 2026-12-23T03:00:47Z 第 2 环发给用户
- v8 2026-12-23T03:00:54Z agent 记:intents.inferred(第 2 环,未确认)
- v9 2026-12-23T03:03:15Z 第 2 环记答案 3 条,确认
- v10 2026-12-23T03:03:15Z 第 3 环发给用户
- v11 2026-12-23T03:03:51Z agent 记:competitors.serp(第 3 环,未确认)
- v12 2026-12-23T03:03:51Z agent 记:competitors.business(第 3 环,未确认)
- v13 2026-12-23T03:07:29Z 第 3 环记答案 3 条,确认
- v14 2026-12-23T03:07:29Z 第 4 环发给用户
- v15 2026-12-23T03:08:55Z agent 记:audit.findings(第 4 环,未确认)
- v16 2026-12-23T03:12:06Z 第 5 环发给用户
- v17 2026-12-23T03:12:18Z 第 4 环记答案 4 条,确认
- v18 2026-12-23T03:12:24Z agent 记:topic_clusters(第 5 环,未确认)
- v19 2026-12-23T03:15:34Z 第 5 环记答案 2 条,纠正 market.languages
- v20 2026-12-23T03:27:16Z 第 6 环发给用户
- v21 2026-12-23T03:27:23Z 第 5 环记答案 1 条,确认
- v22 2026-12-23T03:28:47Z 第 6 环记答案 3 条,确认
