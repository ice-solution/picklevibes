# PickCourt PRD

## 目標
強化聯盟訂場透明度與球友揪團；本輪新增主頁「附近即將有空」發現流（對齊 Trip.com 搜尋下方近期可訂提示）。

## 已交付（P0／P1）— 待 QA 收斂
- **P0**：搜尋按店聚合（有空場數／價錢起）、距離排序（Store lat/lng）、訪客可先睇位。
- **P1**：球友揪團（origin／程度／審核／候補／repeatWeeks）。

## P2 — 主頁：附近即將有空（本輪主開發）

### 用戶故事
作為球友，喺主頁搜尋區下面，我想一眼睇到**接近我現在位置、未來約 2 小時內有空場**嘅聯盟場館，方便即刻去訂。

### 行為
1. 主頁 `#search`（`PickleCourtCourtSearch` embedded）**正下方**加一 section「附近即將有空」。
2. 瀏覽器允許定位：用 `lat`／`lng` 查附近店；拒絕／失敗：退回全港聯盟店（仍只顯示「即將有空」者），文案標示「全港即將有空」。
3. 「即將」定義：以香港時區，由**下一個可預約整點**起，掃描未來 **2 小時內**、時長 **60 分鐘**嘅空缺；有至少一面有空先上榜。
4. 每卡顯示：店名、地區／距離 km（有座標時）、有空場數、價錢起、下一個可訂時段；點擊進入該店該時段 booking deep link。
5. Loading／Empty／Error 狀態齊全；唔阻主搜尋。

### API
- `GET /api/platform/search/nearby-soon?lat=&lng=&horizonHours=2&duration=60`
- 回傳 `byStore[]`（同搜尋聚合形狀）＋ `meta`（sortedByDistance、scannedSlots 等）。

### 非範圍
互動地圖、即時推送、跨日掃描、強制 App 權限教學彈窗。
