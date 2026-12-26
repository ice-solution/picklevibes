# 90 天路线(https://picklevibes.hk,刚上线)

按开始周排;# 是优先级(1 最先)。

| # | 周 | 做什么 | 动哪类页面 | 预期动哪个数 | 怎么量 | 用到的产品事实 |
|---|---|---|---|---|---|---|
| 1 | 第 1–2 周 | **建品牌实体档案:sameAs、各平台主页**:在首页 Organization 结构化数据里写全 sameAs,把 Picklevibes 的各平台主页名称和简介统一成品牌事实卡;符合收录条件再考虑 Wikidata | 首页结构化数据、社媒主页 | sameAs 数量;品牌词搜索结果第一页是自己的页数 | schema_lint.py;oracle_check.py | product=Picklevibes |
| 3 | 第 1–2 周 | **起草收录提交:GSC、Bing、IndexNow**:起草 sitemap 提交和 IndexNow 推送(用户自己点提交),先推 場地預約、活動及課程、積分充值、網上商店 的核心页;两周后看收录率 | sitemap.xml、核心页 | 已收录页 / sitemap 页 | GSC 页面报告;sitemap_audit.py | lines=場地預約、活動及課程、積分充值、網上商店 |
| 7 | 第 1 周 | **接 GSC,存第一份基线**:接上 GSC(服务账号或导出),存第一份 28 天基线:展示、点击、查询词数、品牌词和非品牌词分开;之后每周运营单和它比 | 测量 | 有 28 天基线 | gsc_api.py;monitor.py | — |
| 2 | 第 2–7 周 | **冷启动外链:目录、上架平台、社区、合作页**:列 匹克球愛好者;公司團建活動;聚會 常去的目录、产品上架平台和社区,以及和 Picklevibes 有集成或合作的公司页面,逐个起草提交或外联稿(用户自己发) | 站外:目录、上架平台、合作页 | 引用域数量 | directory_tracker.py;backlink_import.py | customers=匹克球愛好者;公司團建活動;聚會、product=Picklevibes |
| 4 | 第 2–7 周 | **第一批核心内容:每条产品线 3–5 篇**:按需求验证的问题词,给 場地預約 先写 3–5 篇回答 匹克球愛好者;公司團建活動;聚會 买之前常问的问题的内容,每篇链回产品页、导向「B」 | 博客 / 指南 | 这批页的展示和点击 | GSC 按页过滤,8 周 | main_line=場地預約、customers=匹克球愛好者;公司團建活動;聚會、conversion=B |
| 9 | 第 2–13 周 | **开每周运营单**:每周跑一次 Picklevibes 的运营单:硬告警、本周路线项、只做这一件;连续 4 期,每期看 場地預約 的数 | 测量 | 运营单期数和已读 | project.py ops weekly | product=Picklevibes、main_line=場地預約 |
| 5 | 第 3 周 | **让 AI 读得到:llms.txt 和事实一致**:上线 llms.txt,按 場地預約、活動及課程、積分充值、網上商店 列核心页;核对官网、文档、社媒上 Picklevibes 的名称和简介一致 | llms.txt、品牌事实页 | AI 引荐流量开始出现 | ai_referral_log.py | lines=場地預約、活動及課程、積分充值、網上商店、product=Picklevibes |
| 8 | 第 3–4 周 | **查没收录的原因**:两周后看 GSC 页面报告里没收录的 場地預約 页,按原因(已发现未编入、已抓取未编入、重复)分组处理 | 没收录的页 | 已收录页 / sitemap 页 | GSC 页面报告;sitemap_audit.py | main_line=場地預約 |
| 10 | 第 3–6 周 | **对比页和替代页**:给 場地預約 做「Picklevibes vs thebaypickle.com」和「thebaypickle.com 替代」页,事实只写能核对的,写清适合 匹克球愛好者;公司團建活動;聚會 的哪种情况 | 对比页、替代页 | 对比页的非品牌点击和「B」 | GSC + GA4 按页,8 周 | main_line=場地預約、product=Picklevibes、competitor=thebaypickle.com、customers=匹克球愛好者;公司團建活動;聚會、conversion=B |
| 6 | 第 4–5 周 | **搜 Picklevibes 时第一页都是自己的**:搜品牌名时第一页应是官网、文档、各平台主页;被别的同名东西占了就补主页和事实页 | 首页、社媒主页 | 品牌词第一页自己的结果数 | oracle_check.py;人工搜一次 | product=Picklevibes |
