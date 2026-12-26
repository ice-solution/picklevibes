# 收錄提交清單（起草稿）· picklevibes.hk · 2026-12-23

路線項 #3（第 1 週）。全部由你本人登入後台撳提交；呢份只係清單，冇提交過任何嘢。

## 0. 提交之前要知（建議先處理）

健康檢查（`history/20261223-120748`）見到：

- 每個網址回傳同一個 `index.html` 空殼：title、description 一樣，`canonical` 全部指去 `https://picklevibes.hk`。
  而家交 sitemap，Google 好大機會將 `/pricing`、`/faq`、`/activities` 當首頁副本，唔收錄。
- `/about` → 301 去 `http://picklevibes.hk/about/` → 403（`client/public/about/` 資料夾撞咗路由）。sitemap 有列呢頁。
- 唔存在嘅網址都回 200（軟 404）。

最少要做：sitemap 暫時拎走 `/about`（或者修好），先交。其餘兩項唔修都可以先交，但收錄率會低，兩週後睇數據再決定。

## 1. Google Search Console

1. 加「網域」資源：`picklevibes.hk`（用 DNS TXT 驗證；DNS 喺你手）。
2. Sitemap → 提交 `https://picklevibes.hk/sitemap.xml`。
3. 網址審查 → 逐條「要求建立索引」（每日有上限，先做核心頁）：
   - `https://picklevibes.hk/`
   - `https://picklevibes.hk/activities`
   - `https://picklevibes.hk/pricing`
   - `https://picklevibes.hk/faq`
4. 兩週後睇「網頁」報告：已編入索引 / sitemap 網址數。

## 2. Bing Webmaster Tools

1. 用「從 Google Search Console 匯入」加網站（最快）。
2. Sitemaps → 提交 `https://picklevibes.hk/sitemap.xml`。

## 3. IndexNow（Bing、Yandex 等；Google 唔用）

1. 喺 `client/public/` 加檔案 `ae5afdc4179ad4efbafe20b05482a514.txt`，內容只係：

   ```
   ae5afdc4179ad4efbafe20b05482a514
   ```

2. build + deploy 後確認 `https://picklevibes.hk/ae5afdc4179ad4efbafe20b05482a514.txt` 回傳純文字（唔係首頁 HTML）。
3. 推送（你自己行）：

   ```bash
   curl -X POST https://api.indexnow.org/indexnow \
     -H 'Content-Type: application/json; charset=utf-8' \
     -d '{"host":"picklevibes.hk","key":"ae5afdc4179ad4efbafe20b05482a514","keyLocation":"https://picklevibes.hk/ae5afdc4179ad4efbafe20b05482a514.txt","urlList":["https://picklevibes.hk/","https://picklevibes.hk/activities","https://picklevibes.hk/pricing","https://picklevibes.hk/faq"]}'
   ```

   回 200 或 202 就得。

## 4. sitemap 要補嘅核心頁（場地預約係主產品線）

而家 sitemap 只有 7 條，冇以下頁面。等每頁有獨立 title/description 之後再加：

- `/booking`（場地預約）
- `/shop`（網上商店）
- `/vips`（VIP 會員）
- 每間分店／場地嘅獨立頁（未有，係之後內容路線）

## 怎麼量

- GSC「網頁」報告：已編入索引 / sitemap 網址（兩週後）
- 重跑健康檢查：`python3 ~/.agents/skills/seo-suite/scripts/project.py run triage --dir /Users/leungkeith/projects/picklevibes/seo-ops`
