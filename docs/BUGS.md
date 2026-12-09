# BUGS

（本輪 orchestrator QA 無未解 bug）

## 已驗證
- Playwright `tests/home/nearby-soon.spec.ts`（chromium）：2 passed  
  - section `#nearby-soon` 可見  
  - `GET /api/platform/search/nearby-soon` 回傳 `byStore`／`meta.scannedSlots`
