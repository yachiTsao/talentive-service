# Talentive Service — 架構概覽

> 最後更新：2026-12-05
> 本文件只描述不常變動的架構與取捨。端點的 request / response 以 OpenAPI（啟動後的 `/docs`）、`postman_collection.json` 與 `specs/*/contracts/api.md` 為準。

## 1. 系統定位

Express + Playwright 的職缺爬蟲服務，依關鍵字從多個來源抓取職缺、跨次累積儲存，並提供查詢、圖表統計與應徵看板 API 給 [talentive-web](https://gitlab.com/yc4691740/talentive-web)。

| 端點 | 用途 | 規格 |
|------|------|------|
| `POST /crawl` | 以關鍵字觸發爬取，結果合併進職缺集合 | 005 |
| `GET /jobs?keyword=` | 查詢職缺 | 005 |
| `GET /keywords` | 歷史關鍵字彙總 | 005 |
| `GET /charts?keyword=` | 平台、技術標籤、地點統計 | 004、005 |
| `GET /health` | 是否爬取中、最近一次爬取紀錄 | 005 |
| `GET /board`、`POST` / `PATCH` / `DELETE /board/cards` | 應徵進度看板（取代 003 的收藏） | 006 |
| `GET /docs` | Swagger UI | — |

## 2. 模組

```text
server.ts ──> utils/validate*        輸入驗證（純函式，回傳 Result）
    │
    ├──> crawler.ts ──> providers/   爬取：yourator（Playwright）、taiwanjobs（HTTP API）
    │
    ├──> jobs/collection.ts          合併、清除、篩選、彙總（純函式）
    ├──> jobs/store.ts               jobs.json / crawls.json 讀寫
    ├──> utils/chartUtils.ts         圖表聚合（純函式）
    └──> board/                      看板路由、board.json 讀寫、收藏遷移
```

| 模組 | 責任 |
|------|------|
| `providers/names.ts` | 合法來源名稱的唯一真相來源；crawler registry 以 `satisfies` 強制一一對應 |
| `crawler.ts` | 並行執行 provider、逾時保護、去重與 id 注入；不寫檔 |
| `jobs/collection.ts` | 所有累積規則；不碰檔案系統，方便單元測試 |
| `jobs/store.ts`、`board/store.ts` | 唯一碰檔案系統的地方；路徑只由環境變數決定 |

## 3. 爬取流程

1. `POST /crawl` 驗證輸入；若已有爬取在執行則回 409（`isRunning` 旗標，含啟動時爬取）。
2. `resolveOptions` 以環境變數補齊未指定的選項（server 與 CLI 共用同一套預設）。
3. 各 provider 以 `Promise.allSettled` 並行執行，每個最多 120 秒；單一 provider 失敗只記錄，不影響其他。只有選到需要瀏覽器的 provider 才啟動 Chromium，且共用同一個 browser。
4. 依 url 去重，再以 `SHA-256(url)` 前 8 碼產生 id；碰撞時捨棄後者並記錄。
5. `applyCrawlResult` 合併進既有職缺（更新 `keywords`、`lastSeenAt`）、清除 30 天未再出現且不在看板上的職缺、追加爬取紀錄（保留 200 筆）。
6. 寫回 `jobs.json` 與 `crawls.json`。

服務啟動時以預設關鍵字在背景跑一次相同流程。

## 4. 資料持久化

| 檔案 | 內容 | 讀取失敗時 |
|------|------|-----------|
| `jobs.json` | 累積的職缺 | 拋出錯誤，不覆寫（避免毀掉可救回的資料） |
| `crawls.json` | 最近 200 筆爬取紀錄 | 視為無紀錄 |
| `board.json` | 應徵看板 | 拋出錯誤，不覆寫（應徵紀錄無法從別處重建） |
| `favorites.json` | 舊版收藏，只在遷移時讀取 | 不遷移 |

- 寫檔一律先寫 `.tmp` 再 `rename`，中斷時不會留下寫一半的檔案。
- `board.json` 的寫入以 Promise chain 序列化（`utils/writeLock.ts`），避免並行的新增 / 刪除互相覆蓋。
- `board.json` 不存在而 `favorites.json` 存在時，啟動時把收藏轉成「interested」卡片；`favorites.json` 保留作為備份。
- 讀到舊版 `jobs.json`（缺 id 或時間欄位）時在記憶體中補齊，下次爬取寫回時才落地。
- Docker 以 volume 掛載 `/app/data`；資料檔不進版控。

## 5. 設計取捨

- **JSON 檔而非資料庫**：資料量小（數百到數千筆）、單一程序寫入，JSON 加原子寫入已足夠，部署也不需額外服務。
- **累積而非覆寫**：使用者會用不同關鍵字多次爬取，覆寫會丟掉先前結果；以 id 合併並記錄關鍵字，前端才能做關鍵字範圍切換。
- **TaiwanJobs 用開放資料 API**：104、1111 有反爬機制，不採繞過方式。開放資料 API 不支援關鍵字，因此只抓資訊類職缺，再於本地用關鍵字過濾。
- **純函式與 I/O 分離**：驗證、合併、聚合都是純函式，測試不需要 mock 檔案系統或網路。
- **API key 為選用**：設定 `API_KEY` 時，會改變資料的端點（`POST /crawl`、看板的新增 / 更新 / 刪除）需帶 `x-api-key`；未設定時不驗證，方便本機開發。

## 6. 已知限制

- 爬取在 request 內同步執行，期間 HTTP 連線保持開啟（可能數十秒）。
- 單一程序的 `isRunning` 旗標；多實例部署時無法互斥。
- Yourator 依賴 DOM 結構，改版時需要更新選擇器。
