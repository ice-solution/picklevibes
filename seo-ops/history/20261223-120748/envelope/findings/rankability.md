# findings: rankability

8 项发现;文末 envelope-category-v1 注释行为机器回读数据(--resume 依赖,勿删)

| rule_id | severity | affected | title |
|---|---|---|---|
| content | WARN | 5/5 | 内容词数异常 |
| description | WARN | 5/5 | description 缺失/越限 |
| h1 | WARN | 5/5 | H1 缺失/多个 |
| og | WARN | 5/5 | og 标签缺失 |
| rendering | WARN | 5/5 | 渲染依赖过重 |
| bluf | INFO | 5/5 | BLUF 答案未前置 |
| headings | INFO | 5/5 | 标题层级跳级 |
| semantic-html | INFO | 5/5 | 语义 HTML 比值低 |

## 明细

### content [WARN] 5/5 URL
- description: 命中 5/5 URL(100%);最常见表现: 词数 29 <200(soft-thin)
- recommendation: thin content<100 词:增补实质内容(模板页除外)【本套件口径,参照 SEO 工具常见阈值;非 Google 规定】
- affected_urls(5):
  - https://picklevibes.hk/
  - https://picklevibes.hk/pricing
  - https://picklevibes.hk/faq
  - https://picklevibes.hk/activities
  - https://picklevibes.hk/privacy

### description [WARN] 5/5 URL
- description: 命中 5/5 URL(100%);最常见表现: 74 chars 低于下限 77(本套件口径)
- recommendation: description<77 chars:扩到 77-155 chars(补齐利益点+CTA)(en 市场阈值,本套件口径;Google 对 title/description 无字数要求,按设备宽度截断)
- affected_urls(5):
  - https://picklevibes.hk/
  - https://picklevibes.hk/pricing
  - https://picklevibes.hk/faq
  - https://picklevibes.hk/activities
  - https://picklevibes.hk/privacy

### h1 [WARN] 5/5 URL
- description: 命中 5/5 URL(100%);最常见表现: 无 H1
- recommendation: 补唯一 H1(与 title 呼应但不重复)
- affected_urls(5):
  - https://picklevibes.hk/
  - https://picklevibes.hk/pricing
  - https://picklevibes.hk/faq
  - https://picklevibes.hk/activities
  - https://picklevibes.hk/privacy

### og [WARN] 5/5 URL
- description: 命中 5/5 URL(100%);最常见表现: og:image 非绝对 URL
- recommendation: 补 og:title/og:description/og:image(image 用绝对 URL)
- affected_urls(5):
  - https://picklevibes.hk/
  - https://picklevibes.hk/pricing
  - https://picklevibes.hk/faq
  - https://picklevibes.hk/activities
  - https://picklevibes.hk/privacy

### rendering [WARN] 5/5 URL
- description: 命中 5/5 URL(100%);最常见表现: CSR 疑似:空挂载点 ['root'] 且纯文本 84 字/text-HTML 比 0.0228(阈值:文本<200 字或比值<0.02)——AI 爬虫多不执行 JS
- recommendation: 关键内容服务端渲染或预渲染(检测到 CSR 空挂载点);正文放进 main/article/section 并在服务端输出
- affected_urls(5):
  - https://picklevibes.hk/
  - https://picklevibes.hk/pricing
  - https://picklevibes.hk/faq
  - https://picklevibes.hk/activities
  - https://picklevibes.hk/privacy

### bluf [INFO] 5/5 URL
- description: 命中 5/5 URL(100%);最常见表现: BLUF 密度不足,答案前置可提升 AI 引用
- recommendation: 答案前置(首屏直答短语+要点列表)
- affected_urls(5):
  - https://picklevibes.hk/
  - https://picklevibes.hk/pricing
  - https://picklevibes.hk/faq
  - https://picklevibes.hk/activities
  - https://picklevibes.hk/privacy

### headings [INFO] 5/5 URL
- description: 命中 5/5 URL(100%);最常见表现: H2 仅 0 个(<2)——AI 分块依赖标题层级(H1==1 且 H2>=2)
- recommendation: 消除标题跳级(h1→h2→h3 逐级)
- affected_urls(5):
  - https://picklevibes.hk/
  - https://picklevibes.hk/pricing
  - https://picklevibes.hk/faq
  - https://picklevibes.hk/activities
  - https://picklevibes.hk/privacy

### semantic-html [INFO] 5/5 URL
- description: 命中 5/5 URL(100%);最常见表现: 语义 HTML 比值 0.0% <10%(阈值自定,官方未公开)
- recommendation: 模板改用语义标签(header/main/article/section)
- affected_urls(5):
  - https://picklevibes.hk/
  - https://picklevibes.hk/pricing
  - https://picklevibes.hk/faq
  - https://picklevibes.hk/activities
  - https://picklevibes.hk/privacy

<!-- envelope-category-v1 {"name":"rankability","findings":[{"rule_id":"content","title":"内容词数异常","severity":"WARN","description":"命中 5/5 URL(100%);最常见表现: 词数 29 <200(soft-thin)","recommendation":"thin content<100 词:增补实质内容(模板页除外)【本套件口径,参照 SEO 工具常见阈值;非 Google 规定】","affected_urls":["https://picklevibes.hk/","https://picklevibes.hk/pricing","https://picklevibes.hk/faq","https://picklevibes.hk/activities","https://picklevibes.hk/privacy"],"affected":5},{"rule_id":"description","title":"description 缺失/越限","severity":"WARN","description":"命中 5/5 URL(100%);最常见表现: 74 chars 低于下限 77(本套件口径)","recommendation":"description<77 chars:扩到 77-155 chars(补齐利益点+CTA)(en 市场阈值,本套件口径;Google 对 title/description 无字数要求,按设备宽度截断)","affected_urls":["https://picklevibes.hk/","https://picklevibes.hk/pricing","https://picklevibes.hk/faq","https://picklevibes.hk/activities","https://picklevibes.hk/privacy"],"affected":5},{"rule_id":"h1","title":"H1 缺失/多个","severity":"WARN","description":"命中 5/5 URL(100%);最常见表现: 无 H1","recommendation":"补唯一 H1(与 title 呼应但不重复)","affected_urls":["https://picklevibes.hk/","https://picklevibes.hk/pricing","https://picklevibes.hk/faq","https://picklevibes.hk/activities","https://picklevibes.hk/privacy"],"affected":5},{"rule_id":"og","title":"og 标签缺失","severity":"WARN","description":"命中 5/5 URL(100%);最常见表现: og:image 非绝对 URL","recommendation":"补 og:title/og:description/og:image(image 用绝对 URL)","affected_urls":["https://picklevibes.hk/","https://picklevibes.hk/pricing","https://picklevibes.hk/faq","https://picklevibes.hk/activities","https://picklevibes.hk/privacy"],"affected":5},{"rule_id":"rendering","title":"渲染依赖过重","severity":"WARN","description":"命中 5/5 URL(100%);最常见表现: CSR 疑似:空挂载点 ['root'] 且纯文本 84 字/text-HTML 比 0.0228(阈值:文本<200 字或比值<0.02)——AI 爬虫多不执行 JS","recommendation":"关键内容服务端渲染或预渲染(检测到 CSR 空挂载点);正文放进 main/article/section 并在服务端输出","affected_urls":["https://picklevibes.hk/","https://picklevibes.hk/pricing","https://picklevibes.hk/faq","https://picklevibes.hk/activities","https://picklevibes.hk/privacy"],"affected":5},{"rule_id":"bluf","title":"BLUF 答案未前置","severity":"INFO","description":"命中 5/5 URL(100%);最常见表现: BLUF 密度不足,答案前置可提升 AI 引用","recommendation":"答案前置(首屏直答短语+要点列表)","affected_urls":["https://picklevibes.hk/","https://picklevibes.hk/pricing","https://picklevibes.hk/faq","https://picklevibes.hk/activities","https://picklevibes.hk/privacy"],"affected":5},{"rule_id":"headings","title":"标题层级跳级","severity":"INFO","description":"命中 5/5 URL(100%);最常见表现: H2 仅 0 个(<2)——AI 分块依赖标题层级(H1==1 且 H2>=2)","recommendation":"消除标题跳级(h1→h2→h3 逐级)","affected_urls":["https://picklevibes.hk/","https://picklevibes.hk/pricing","https://picklevibes.hk/faq","https://picklevibes.hk/activities","https://picklevibes.hk/privacy"],"affected":5},{"rule_id":"semantic-html","title":"语义 HTML 比值低","severity":"INFO","description":"命中 5/5 URL(100%);最常见表现: 语义 HTML 比值 0.0% <10%(阈值自定,官方未公开)","recommendation":"模板改用语义标签(header/main/article/section)","affected_urls":["https://picklevibes.hk/","https://picklevibes.hk/pricing","https://picklevibes.hk/faq","https://picklevibes.hk/activities","https://picklevibes.hk/privacy"],"affected":5}]} -->
