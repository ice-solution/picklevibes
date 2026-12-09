# PickCourt DESIGN_SPEC — P2 附近即將有空

## 資訊架構
```
PickleCourtHome
 └─ PickleCourtCourtSearch (embedded)  #search
 └─ NearbySoonStores                   ← NEW（搜尋正下方）
 └─ PickCourtAllianceActivities
 └─ …
```

## API

### `GET /api/platform/search/nearby-soon`
| Query | 型別 | 說明 |
|-------|------|------|
| lat, lng | number? | 用戶座標；缺則唔做距離排序 |
| horizonHours | number | 預設 2，上限 4 |
| duration | 60\|120 | 預設 60 |

**Response**
```json
{
  "query": { "date": "YYYY-MM-DD", "horizonHours": 2, "duration": 60, "lat": null, "lng": null },
  "byStore": [
    {
      "store": { "id", "name", "slug", "district", "areaLabel", "logoUrl", "coverImage", "latitude", "longitude" },
      "availableCourtCount": 2,
      "priceFrom": 280,
      "distanceKm": 1.2,
      "nextSlot": { "startTime": "18:00", "endTime": "19:00", "date": "YYYY-MM-DD" },
      "bookingUrl": "/booking/{slug}/{courtSlug}/{date}?startTime=18:00&duration=60"
    }
  ],
  "meta": {
    "storeCount": 12,
    "availableStoreCount": 5,
    "sortedByDistance": true,
    "scannedSlots": ["17:00","18:00"]
  }
}
```

實作：重用 `searchAllianceCourtAvailability`，對未來整點 slot 合併 byStore（取最早空缺為 nextSlot）。

## 組件 `NearbySoonStores`
- 檔案：`client/src/components/PickleCourt/NearbySoonStores.tsx`
- 進場：mount 後請求 geolocation（timeout ~5s）→ 打 API
- **Loading**：標題 + 3 條 pulse 橫卡
- **Empty**：短句「呢兩個鐘暫時無附近空場」+ 連去 `#search`／`/book`
- **Error**：短句 + 再試掣
- **Success**：橫向 scroll（mobile）／最多 6 卡；桌面可 2–3 欄 grid
- 卡內容：店名、`x.x km` 或地區、`N 面有空 · $Y 起`、下一時段 `HH:mm–HH:mm`、CTA「立即訂」
- 視覺：白底、細邊、`pickcourt-navy` 字、`pickcourt-gold` 輕強調；唔用卡片陰影堆疊；唔放 hero overlay badge
- i18n：`pc.nearbySoon.*`（zh-TW／en-US）

## 互動
- 點整卡或 CTA → `bookingUrl`（可帶 startTime／duration）
- 拒絕定位唔彈二次權限；改用全港文案 key `titleAllHk`

## 無障礙
- section `aria-labelledby`
- 橫滑區 `role="list"`；卡可鍵盤 focus
