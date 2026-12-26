# SEO 审计 envelope 报告(audit-data.json 人读摘要)

- 生成时间: 2026-12-23T03:08:20+00:00
- 样本: 5 URL(source_urls 见 audit-data.json;coverage: 基于样本,不可外推到未爬取页面)
- 主分(health_score): 100.0(Excellent)
- AI Search Health(site_audit 样本均值): 45.0/100
- impact 口径: --priority 输入(未覆盖的规则按 severity×受影响面估算)

## Top findings(前 3)
1. [WARN] AI 检索 bot 被禁 —— 5 URL
2. [WARN] 内容词数异常 —— 5 URL
3. [WARN] description 缺失/越限 —— 5 URL

## Quick wins(高 impact 且易修,至多 3)
1. [WARN] description 缺失/越限 —— impact 2.0(priority 输入): description<77 chars:扩到 77-155 chars(补齐利益点+CTA)(en 市场阈值,本套件口径;Google 对 title/description 无字数要求,按设备宽度截断)
2. [WARN] H1 缺失/多个 —— impact 2.0(priority 输入): 补唯一 H1(与 title 呼应但不重复)
3. [WARN] og 标签缺失 —— impact 2.0(估算): 补 og:title/og:description/og:image(image 用绝对 URL)

## 行动计划

### 立即(本周)(0 项)
- (无)

### 短期(月内)(6 项)
- [WARN] AI 检索 bot 被禁: robots.txt 放行 8 个 AI 检索 bot(Semrush 名单)(impact 2.0)
- [WARN] 内容词数异常: thin content<100 词:增补实质内容(模板页除外)【本套件口径,参照 SEO 工具常见阈值;非 Google 规定】(impact 2.0)
- [WARN] description 缺失/越限: description<77 chars:扩到 77-155 chars(补齐利益点+CTA)(en 市场阈值,本套件口径;Google 对 title/description 无字数要求,按设备宽度截断)(impact 2.0)
- [WARN] H1 缺失/多个: 补唯一 H1(与 title 呼应但不重复)(impact 2.0)
- [WARN] og 标签缺失: 补 og:title/og:description/og:image(image 用绝对 URL)(impact 2.0)
- [WARN] 渲染依赖过重: 关键内容服务端渲染或预渲染(检测到 CSR 空挂载点);正文放进 main/article/section 并在服务端输出(impact 2.0)

### 持续(3 项)
- [INFO] BLUF 答案未前置: 答案前置(首屏直答短语+要点列表)(impact 1.0)
- [INFO] 标题层级跳级: 消除标题跳级(h1→h2→h3 逐级)(impact 1.0)
- [INFO] 语义 HTML 比值低: 模板改用语义标签(header/main/article/section)(impact 1.0)

## 类别明细(人读表格见 findings/<category>.md)
- indexability: 1 项发现
- rankability: 8 项发现
