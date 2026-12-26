# findings: indexability

1 项发现;文末 envelope-category-v1 注释行为机器回读数据(--resume 依赖,勿删)

| rule_id | severity | affected | title |
|---|---|---|---|
| ai-bots | WARN | 5/5 | AI 检索 bot 被禁 |

## 明细

### ai-bots [WARN] 5/5 URL
- description: 命中 5/5 URL(100%);最常见表现: Google-Extended 被禁——robots token 非爬虫(单列),影响 Gemini 训练/落地引用
- recommendation: robots.txt 放行 8 个 AI 检索 bot(Semrush 名单)
- affected_urls(5):
  - https://picklevibes.hk/
  - https://picklevibes.hk/pricing
  - https://picklevibes.hk/faq
  - https://picklevibes.hk/activities
  - https://picklevibes.hk/privacy

<!-- envelope-category-v1 {"name":"indexability","findings":[{"rule_id":"ai-bots","title":"AI 检索 bot 被禁","severity":"WARN","description":"命中 5/5 URL(100%);最常见表现: Google-Extended 被禁——robots token 非爬虫(单列),影响 Gemini 训练/落地引用","recommendation":"robots.txt 放行 8 个 AI 检索 bot(Semrush 名单)","affected_urls":["https://picklevibes.hk/","https://picklevibes.hk/pricing","https://picklevibes.hk/faq","https://picklevibes.hk/activities","https://picklevibes.hk/privacy"],"affected":5}]} -->
