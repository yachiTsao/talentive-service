# Feature Specification: Keyword-Scoped Crawling

**Feature Branch**: `005-keyword-crawl`  
**Created**: 2026-12-04  
**Status**: Implemented（規格補寫）  
**Target**: `src/server.ts`、`src/jobs/`、`src/providers/`、`src/utils/validateKeywordQuery.ts`  
**Frontend**: `talentive-web` `specs/003-keyword-crawl/`

> 本規格於實作後補寫（2026-12-04），內容依現有程式碼整理，作為前後端對照與後續維護依據。未建立 plan、tasks、quickstart、research、checklists。

## Summary

原本每次爬取都覆寫 `jobs.json`，只保留「最近一次」結果，也無法區分職缺是哪個關鍵字找到的。本功能改為：

- 職缺跨次爬取累積，並記錄是哪些關鍵字找到、首次與最後看到的時間。
- 每次爬取留下紀錄，可依關鍵字查詢職缺、圖表與歷史關鍵字。
- 新增 TaiwanJobs（勞動部開放資料）為第二個來源；104、1111 因反爬限制移除。

## User Scenarios & Testing _(mandatory)_

### User Story 1 - 以關鍵字觸發爬取並累積結果 (Priority: P1)

使用者指定關鍵字（與頁數、來源）觸發爬取。結果合併進既有職缺，而非覆寫；回應告知本次抓到幾筆、其中幾筆是新的。

**Why this priority**: 累積式儲存是其他查詢功能的資料基礎。

**Independent Test**: 以同一批職缺先後用兩個關鍵字呼叫 `applyCrawlResult`，檢查 `keywords`、`firstSeenAt`、`lastSeenAt` 與 `newCount`。

**Acceptance Scenarios**:

1. **Given** 尚無任何職缺，**When** 以 `keyword=Vue` 爬到 10 筆，**Then** 回應 `count=10`、`newCount=10`，每筆 `keywords=["Vue"]`，`firstSeenAt` 與 `lastSeenAt` 皆為本次完成時間。
2. **Given** 已有職缺 A（`keywords=["Vue"]`），**When** 以 `keyword=React` 再次爬到 A，**Then** A 的內容更新為最新、`keywords=["Vue","React"]`、`firstSeenAt` 不變、`lastSeenAt` 更新，且 A 不計入 `newCount`。
3. **Given** 已有職缺 A（`keywords=["Vue"]`），**When** 以 `keyword=vue` 爬到 A，**Then** `keywords` 仍為 `["Vue"]`（關鍵字比對不分大小寫，不重複加入）。
4. **Given** 職缺 B 的 `lastSeenAt` 早於本次爬取 30 天以上且未被收藏，**When** 任一次爬取完成，**Then** B 被移除。
5. **Given** 職缺 C 的 `lastSeenAt` 早於 30 天以上但已被收藏，**When** 任一次爬取完成，**Then** C 保留。
6. **Given** 已有 200 筆爬取紀錄，**When** 再完成一次爬取，**Then** 只保留最近 200 筆，最舊的一筆被移除。
7. **Given** 爬取正在執行，**When** 再次呼叫 `POST /crawl`，**Then** 回應 HTTP 409，不啟動第二次爬取。
8. **Given** request body 為 `{}`，**When** 呼叫 `POST /crawl`，**Then** 以環境變數預設值爬取（`KEYWORD` 預設「前端工程師」、`PROVIDERS` 預設 `yourator,taiwanjobs`）。

---

### User Story 2 - 依關鍵字查詢職缺與圖表 (Priority: P1)

前端可只看某個關鍵字找到的職缺與統計圖表。

**Why this priority**: 前端的關鍵字範圍切換（web 003）直接依賴此查詢。

**Independent Test**: 呼叫 `filterJobsByKeyword` 與 `validateKeywordQuery`，涵蓋未提供、空白、大小寫、陣列、超長等輸入。

**Acceptance Scenarios**:

1. **Given** 職缺資料為空，**When** 呼叫 `GET /jobs`，**Then** 回應 HTTP 200 與空陣列（不再是舊 `GET /last` 的 404）。
2. **Given** 有帶 `Vue` 與帶 `React` 的職缺，**When** 呼叫 `GET /jobs?keyword=vue`，**Then** 只回傳 `keywords` 含 `Vue`（不分大小寫）的職缺，每筆附 `is_fav`。
3. **Given** 任意資料，**When** `?keyword=` 為空字串或全空白，**Then** 視為不篩選，回傳全部。
4. **Given** 任意資料，**When** 帶重複參數 `?keyword=a&keyword=b`，**Then** 回應 HTTP 400，`error: "keyword 只能指定一個"`。
5. **Given** 任意資料，**When** `?keyword=` 去除前後空白後超過 100 字，**Then** 回應 HTTP 400，`error: "keyword 長度須介於 1–100 字元"`。
6. **Given** 有多個關鍵字的職缺，**When** 呼叫 `GET /charts?keyword=Vue`，**Then** `platforms`、`tags`、`locations` 只依該關鍵字的職缺計算；`lastCrawledAt` 為最近一筆爬取紀錄的時間（不受篩選影響），無紀錄時為 `null`。
7. **Given** 舊資料中有 `source` 為 `104` 或 `1111` 的職缺，**When** 呼叫 `GET /charts`，**Then** `platforms` 只依 `PROVIDER_NAMES` 順序列出 `yourator`、`taiwanjobs`（計數 0 也保留），舊來源不計入。

---

### User Story 3 - 列出歷史關鍵字 (Priority: P2)

前端以 chips 列出爬過的關鍵字，並顯示各自的職缺數。

**Independent Test**: 呼叫 `summarizeKeywords`，檢查合併、排序與拼法。

**Acceptance Scenarios**:

1. **Given** 紀錄中有 `Vue`（2 次）與 `React`（1 次），且 `React` 較晚，**When** 呼叫 `GET /keywords`，**Then** 回應 `{ ok: true, data: [...] }`，`React` 在前；`Vue` 的 `crawlCount=2`。
2. **Given** 先爬 `vue` 再爬 `Vue`，**When** 呼叫 `GET /keywords`，**Then** 合併為一筆，`keyword` 顯示最近一次的拼法 `Vue`。
3. **Given** 某關鍵字的職缺都已被清除，**When** 呼叫 `GET /keywords`，**Then** 該關鍵字仍列出，`jobCount=0`。

---

### User Story 4 - TaiwanJobs 來源；移除 104 / 1111 (Priority: P2)

104、1111 有反爬機制，改用勞動部台灣就業通開放資料 API（https://data.gov.tw/dataset/44062）。

**Independent Test**: 以注入的 `fetchText` 呼叫 `createTaiwanJobsProvider`，測試部分失敗與全部失敗。

**Acceptance Scenarios**:

1. **Given** 選到 `taiwanjobs`，**When** 爬取，**Then** 依 368 個郵遞區號逐區查詢「資訊／軟體／系統」類（`jobno=08`），每區上限 1000 筆、並行 4 個、每次間隔 100ms，不啟動瀏覽器。
2. **Given** API 不支援關鍵字，**When** 取得資料，**Then** 在本地比對：關鍵字以空白切詞，每個詞都要出現在職稱、職務類別或工作內容之一（不分大小寫）。
3. **Given** 選到 `taiwanjobs`，**When** 指定 `pages` 或 `delay`，**Then** 這兩個參數不影響 TaiwanJobs（API 不分頁）。
4. **Given** 部分郵遞區號查詢失敗（每區最多重試 3 次、單次逾時 15 秒），**When** 爬取，**Then** 略過失敗的區並記錄警告，回傳其餘結果。
5. **Given** 所有郵遞區號都失敗，**When** 爬取，**Then** TaiwanJobs 拋出錯誤；由爬蟲層記錄並忽略，不影響其他 provider。
6. **Given** `POST /crawl` 指定 `providers` 含 `104`，**When** 驗證，**Then** 回應 HTTP 400，`error: "未知 provider: 104"`。

---

### User Story 5 - 啟動時爬取與舊資料相容 (Priority: P3)

**Acceptance Scenarios**:

1. **Given** 服務啟動，**When** 開始監聽，**Then** 以預設關鍵字在背景爬取一次，期間 `GET /health` 回 `running: true`；失敗時沿用既有資料。
2. **Given** 舊版 `jobs.json`（缺 `id`、`keywords`、`firstSeenAt`、`lastSeenAt`），**When** 讀取，**Then** `id` 由 url 產生、`keywords` 補為 `[]`、時間欄位以檔案修改時間補齊。
3. **Given** 舊資料中有缺 `url` 的職缺，**When** 讀取，**Then** 略過該筆並記錄警告。

### Edge Cases

- `jobs.json` 不是合法 JSON 或不是陣列：讀取拋出錯誤，不覆寫檔案，避免毀掉可救回的資料。
- `crawls.json` 不存在或損毀：視為沒有紀錄（`GET /health` 的 `last` 為 `null`），不影響職缺資料。
- 同一次爬取內 url 重複：去重保留第一筆；不同 url 產生相同 id 時捨棄後者並記錄 `[ID COLLISION]`。
- 單一 provider 失敗或逾時（120 秒）：記錄 `[PROVIDER ERROR]`，其餘 provider 的結果照常合併。
- 寫檔採暫存檔加 rename，避免寫到一半中斷造成檔案損毀。

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: `POST /crawl` MUST 將結果合併進職缺集合，依 `id` 去重，維護 `keywords`、`firstSeenAt`、`lastSeenAt`。
- **FR-002**: 每次爬取完成 MUST 移除 `lastSeenAt` 早於 30 天（`JOB_RETENTION_DAYS`）且未收藏的職缺。
- **FR-003**: 爬取紀錄 MUST 存於 `jobs.json` 同目錄的 `crawls.json`，只保留最近 200 筆（`MAX_CRAWL_RECORDS`）。
- **FR-004**: 同時只允許一次爬取；執行中再呼叫 `POST /crawl` MUST 回 409。
- **FR-005**: `GET /jobs` 取代 `GET /last`；無資料 MUST 回 200 空陣列。
- **FR-006**: `GET /jobs`、`GET /charts` MUST 支援 `?keyword=`，比對不分大小寫，驗證規則見 User Story 2。
- **FR-007**: `GET /keywords` MUST 依關鍵字（不分大小寫）彙總爬取紀錄，最近爬過的在前。
- **FR-008**: `GET /health` 的 `last` MUST 為最近一筆 `CrawlRecord`，無紀錄為 `null`。
- **FR-009**: 合法 provider 名稱 MUST 只定義於 `src/providers/names.ts`（`PROVIDER_NAMES`）；registry、輸入驗證、圖表統計皆由此派生。
- **FR-010**: 服務啟動時 MUST 以預設選項背景爬取一次，不阻塞 API。

### Key Entities

見 [data-model.md](./data-model.md)。

## Success Criteria _(mandatory)_

- **SC-001**: 以兩個不同關鍵字爬取後，`GET /keywords` 列出兩筆，`GET /jobs?keyword=` 各自只回傳對應職缺。
- **SC-002**: 重新啟動服務後，既有職缺與爬取紀錄仍在（持久化於 volume）。
- **SC-003**: `npm test` 全數通過，`npx tsc --noEmit` 無錯誤。

## Out of Scope

- 排程爬取。
- demo 模式（前端靜態快照，見 talentive-web roadmap）。
- 104、1111 等有反爬機制的平台。
