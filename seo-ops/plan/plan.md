# SEO / GEO 方案(https://picklevibes.hk,刚上线)

> 生成于 2026-12-23,档案第 21 版;状态 draft。plan.json 的 items 和下面的编号列表是同一份。

## 还没确认的假设(猜测)

- jargon:用户不知道(未确认)
- capacity:用户不知道(未确认)

## 按优先级的建议

1. **建品牌实体档案:sameAs、各平台主页**:在首页 Organization 结构化数据里写全 sameAs,把 Picklevibes 的各平台主页名称和简介统一成品牌事实卡;符合收录条件再考虑 Wikidata
   第 1–2 周;看 sameAs 数量;品牌词搜索结果第一页是自己的页数,怎么量:schema_lint.py;oracle_check.py。Build the brand entity: sameAs and platform profiles
2. **冷启动外链:目录、上架平台、社区、合作页**:列 匹克球愛好者;公司團建活動;聚會 常去的目录、产品上架平台和社区,以及和 Picklevibes 有集成或合作的公司页面,逐个起草提交或外联稿(用户自己发)
   第 2–7 周;看 引用域数量,怎么量:directory_tracker.py;backlink_import.py。Cold-start links: directories, launch platforms, communities, partner pages
3. **起草收录提交:GSC、Bing、IndexNow**:起草 sitemap 提交和 IndexNow 推送(用户自己点提交),先推 場地預約、活動及課程、積分充值、網上商店 的核心页;两周后看收录率
   第 1–2 周;看 已收录页 / sitemap 页,怎么量:GSC 页面报告;sitemap_audit.py。Draft index submissions: GSC, Bing, IndexNow
4. **第一批核心内容:每条产品线 3–5 篇**:按需求验证的问题词,给 場地預約 先写 3–5 篇回答 匹克球愛好者;公司團建活動;聚會 买之前常问的问题的内容,每篇链回产品页、导向「B」
   第 2–7 周;看 这批页的展示和点击,怎么量:GSC 按页过滤,8 周。First core content: 3-5 pieces per product line
5. **让 AI 读得到:llms.txt 和事实一致**:上线 llms.txt,按 場地預約、活動及課程、積分充值、網上商店 列核心页;核对官网、文档、社媒上 Picklevibes 的名称和简介一致
   第 3 周;看 AI 引荐流量开始出现,怎么量:ai_referral_log.py。Be readable by AI: llms.txt and consistent facts
6. **搜 Picklevibes 时第一页都是自己的**:搜品牌名时第一页应是官网、文档、各平台主页;被别的同名东西占了就补主页和事实页
   第 4–5 周;看 品牌词第一页自己的结果数,怎么量:oracle_check.py;人工搜一次。Own page one for the Picklevibes name
7. **接 GSC,存第一份基线**:接上 GSC(服务账号或导出),存第一份 28 天基线:展示、点击、查询词数、品牌词和非品牌词分开;之后每周运营单和它比
   第 1 周;看 有 28 天基线,怎么量:gsc_api.py;monitor.py。Connect GSC and save the first baseline
8. **查没收录的原因**:两周后看 GSC 页面报告里没收录的 場地預約 页,按原因(已发现未编入、已抓取未编入、重复)分组处理
   第 3–4 周;看 已收录页 / sitemap 页,怎么量:GSC 页面报告;sitemap_audit.py。Find why pages are not indexed
9. **开每周运营单**:每周跑一次 Picklevibes 的运营单:硬告警、本周路线项、只做这一件;连续 4 期,每期看 場地預約 的数
   第 2–13 周;看 运营单期数和已读,怎么量:project.py ops weekly。Start the weekly ops sheet
10. **对比页和替代页**:给 場地預約 做「Picklevibes vs thebaypickle.com」和「thebaypickle.com 替代」页,事实只写能核对的,写清适合 匹克球愛好者;公司團建活動;聚會 的哪种情况
   第 3–6 周;看 对比页的非品牌点击和「B」,怎么量:GSC + GA4 按页,8 周。Comparison and alternative pages
