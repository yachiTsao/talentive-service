# Talentive (Job Crawler)

以 TypeScript + Playwright 實作的「抓取多平台職缺」小型服務，蒐集 Yourator 與台灣就業通的職缺並累積保存。專案聚焦於：簡潔 CLI / HTTP API、可擴充 Provider 介面、低侵入抓取策略與基礎去重邏輯。

## ✨ 功能特色

- 來源：支援 `yourator`、`taiwanjobs`（台灣就業通開放資料，僅資訊類職缺），可透過 `--providers` 指定 (逗號分隔)；Provider 介面可擴充其他平台。
- 非侵入式 Yourator 抓取：模擬使用者瀏覽與滾動，不直呼內部 API，降低被偵測風險。
- 台灣就業通：呼叫政府公開 Web Service（XML），不需啟動瀏覽器。
- 統一輸出格式 (`BaseJob`) 並以 URL 去重。
- 累積保存（HTTP 服務）：每次爬取合併進既有職缺並記錄關鍵字與時間，可依關鍵字查詢與統計；超過 30 天未再出現、且不在應徵看板上的職缺自動清除。
- 參數化：關鍵字 / 頁數 / 延遲 / 除錯模式 / 指定輸出檔名。
- Debug 輸出：在 `--debug` 模式下保存 HTML 快照以利問題分析。

## 📦 環境需求

- Node.js 18+ (建議 LTS)
- 會自動於 `postinstall` 安裝 Playwright Chromium 瀏覽器
- `npx playwright install-deps` 安裝個瀏覽器所需要的系統層原生依賴套件

## 🚀 安裝

```bash
npm install
```

安裝腳本會自動執行：`playwright install chromium`

## ▶️ 快速開始

最常見的抓取：

```bash
npx ts-node src/crawler.ts --keyword=資料工程師 --pages=2 --providers=yourator --delay=700 --output=jobs.json
```

顯示詳細除錯並輸出 HTML：

```bash
npx ts-node src/crawler.ts --keyword=資料工程師 --pages=1 --providers=yourator --debug
```

## 🔧 CLI 參數說明

| 參數          | 型態       | 預設           | 說明                                                  |
| ------------- | ---------- | -------------- | ----------------------------------------------------- |
| `--keyword`   | string     | `前端工程師`   | 搜尋關鍵字                                            |
| `--pages`     | number     | `1`            | 要抓取的頁數 (各 provider 會自行停止在實際可用最大頁) |
| `--providers` | string     | `yourator,taiwanjobs` | 逗號分隔來源清單 (可用: `yourator`、`taiwanjobs`) |
| `--delay`     | number(ms) | `700`          | 各頁之間延遲，避免過快觸發風控                        |
| `--output`    | string     | `jobs.json`    | 輸出檔案路徑 (JSON)                                   |
| `--debug`     | flag       | (false)        | 額外輸出 debug HTML（如空頁或錯誤頁）                 |

## 📁 專案結構

```
src/
  server.ts               # HTTP API（/crawl、/jobs、/keywords、/charts、/health、/board、/docs）
  crawler.ts              # 爬蟲核心 + CLI：載入選擇的 providers，整合去重並輸出
  board/
    store.ts              # 應徵看板 board.json 讀寫（損壞時不覆寫）
    router.ts             # /board 端點
    migrate.ts            # 啟動時把舊的 favorites.json 遷移成看板卡片
  jobs/
    collection.ts         # 累積保存的純函式：合併、清除過期職缺、爬取紀錄、關鍵字摘要
    normalize.ts          # 讀檔資料驗證與舊版格式遷移
    store.ts              # jobs.json / crawls.json 讀寫（原子寫入）
  providers/
    names.ts              # 平台名稱單一來源（PROVIDER_NAMES）
    types.ts              # 型別定義：BaseJob / BrowserJobProvider / HttpJobProvider
    yourator.ts           # Yourator 實作：模擬瀏覽 + 滾動載入 + DOM 擷取
    taiwanJobs.ts         # 台灣就業通實作：逐行政區查詢公開 Web Service
    taiwanJobsParser.ts   # 台灣就業通 XML 解析與欄位轉換
    taiwanJobsZipCodes.ts # 全台 368 個郵遞區號
```

## 🧠 抓取流程概述

1. 解析 CLI 參數 (關鍵字、頁數、來源、延遲、debug、輸出檔名)。
2. 只有需要瀏覽器的 provider 才會啟動 Chromium 並建立 Playwright Page。
3. Provider 執行 `fetch` 回傳職缺陣列：
   - Yourator：進入首頁（嘗試輸入關鍵字）或直接導向 `jobs?term=...` -> 滾動觸發 lazy load -> 以 anchor DOM 解析文字。
   - 台灣就業通：API 不支援關鍵字搜尋且不帶郵遞區號時只回傳台北市資料，因此以職類 `08`（資訊／軟體／系統類）逐一查詢全台 368 個行政區（併發 4、失敗重試 3 次，約 20–30 秒），再於本地以關鍵字比對職稱、職類與工作內容（所有以空白分隔的詞都要出現）。
4. 聚合所有來源資料 -> 以 URL 去重 -> 輸出 JSON。
5. Debug 模式下將異常或空結果頁寫入 `debug-*.html`。

## 🗃️ 資料格式 (BaseJob)

```ts
interface BaseJob {
  id: string; // 優先識別碼：SHA-256(url) 前 8 碼十六進位字元  title: string;      // 職稱
  company: string; // 公司名稱 (簡單抽取，可能需再清洗)
  location: string; // 地點 (關鍵字匹配估測)
  salary: string; // 薪資 (原字串，未進行數值正規化)
  date?: string; // 日期 (Yourator 目前空)
  url: string; // 原始職缺連結
  page: number; // 來源頁碼
  source: string; // provider 名稱
}
```

範例輸出：

```jsonc
[
  {
    "id": "a3f9c021",
    "title": "資料工程師",
    "company": "範例公司",
    "location": "台北市",
    "salary": "面議",
    "date": "2025/09/18",
    "url": "https://www.yourator.co/companies/example/jobs/12345",
    "page": 1,
    "source": "yourator",
  },
]
```

## 🌐 HTTP API（`npm run dev`）

| 端點 | 說明 |
| ---- | ---- |
| `POST /crawl` | 以 `{ keyword, pages, providers }` 爬取並累積保存；回傳 `count`（本次筆數）與 `newCount`（第一次出現的筆數）。執行中回 409 |
| `GET /jobs?keyword=` | 累積的職缺（附 `keywords`、`firstSeenAt`、`lastSeenAt`）；省略 keyword 回傳全部 |
| `GET /keywords` | 爬過的關鍵字、目前職缺數、爬取次數、最近爬取時間 |
| `GET /charts?keyword=` | 平台比例、技術標籤、地點分佈 |
| `GET /health` | `running` 與最近一次爬取紀錄 |
| `GET /board`、`POST /board/cards`、`PATCH` / `DELETE /board/cards/:id` | 應徵進度看板：卡片保存職缺快照、狀態（interested → applied → interviewing → offered → closed）、備註與換狀態時間 |
| `GET /docs` | Swagger UI |

資料檔：`OUTPUT`（預設 `/app/data/jobs.json`）保存累積的職缺；同目錄的 `crawls.json` 保存最近 200 筆爬取紀錄。
`BOARD_OUTPUT`（預設 `/app/data/board.json`）保存應徵看板；第一次啟動時若只有舊的 `favorites.json`，會把收藏轉成「interested」卡片，原檔保留作為備份。
舊版 `jobs.json`（每次覆寫的格式）會在讀取時自動遷移。

## 🧩 擴充新 Provider

1. 建立檔案：`src/providers/foo.ts`
2. 匯入型別：`import type { BrowserJobProvider, HttpJobProvider, JobData } from './types';`
3. 實作（需要瀏覽器用 `kind: 'browser'`，直接呼叫 API 用 `kind: 'http'`）：
   ```ts
   export const ProviderFoo: HttpJobProvider = {
     kind: "http",
     name: "foo",
     async fetch(opts): Promise<JobData[]> {
       // 1. 呼叫 API
       // 2. 解析 -> 組成 JobData 陣列（id 由 crawler 統一注入）
       return [];
     },
   };
   ```
4. 在 `providers/names.ts` 的 `PROVIDER_NAMES` 加入 `"foo"`，並於 `crawler.ts` 的 `registry` 加入：`foo: ProviderFoo`（缺一會編譯失敗）
5. 執行：`npx ts-node src/crawler.ts --providers=foo --keyword=...`

### 現有 providers 策略摘要

| 名稱     | 抓取方式          | 備註                                           |
| -------- | ----------------- | ---------------------------------------------- |
| yourator | 瀏覽器 DOM + 滾動 | 避免直接打私有 API，使用 anchor 解析           |
| taiwanjobs | 政府公開 Web Service | 僅資訊類職缺；關鍵字為本地字面比對，不分頁 |

建議：

- 盡量使用站點提供的公開 API；若無，採 Page DOM 擷取並保持節奏。
- 避免同時大量開分頁；目前策略為一 provider 一個 page（較保守）。

## 🔍 Yourator 抓取策略重要改動 (2025-09)

新版改為「不直接呼叫內部 `/api/v4/jobs`」，改以：

1. 進入首頁嘗試搜尋；失敗則直接導向結果頁。
2. 使用 `?term=關鍵字&page=N` 逐頁。
3. 監測 `#normal-jobs`、`#scroll-monitored-jobs` 中的 anchor。
4. 模擬滾動以觸發 lazy load，直到職缺數不再增加或達內部迴圈上限。
5. 文字解析策略以關鍵字 heuristics 抽取 title/company/location/salary。

## 🛠️ NPM Scripts

| 指令            | 說明                                   |
| --------------- | -------------------------------------- |
| `npm run dev`   | 使用 ts-node 啟動 HTTP 服務 `src/server.ts`（啟動時會爬一次預設關鍵字） |
| `npm run build` | 編譯 TypeScript -> `dist/`             |
| `npm start`     | 以編譯後 JS 啟動 HTTP 服務 (需先 build) |
| `npm test`      | 執行單元測試                           |
| `npx ts-node src/crawler.ts --keyword=...` | 單次 CLI 爬取並輸出 JSON |

## 🐳 使用 Docker

本專案已提供多階段 `Dockerfile`，基於官方 `mcr.microsoft.com/playwright` 映像。

### 建置映像

```bash
docker build -t talentive:latest .
```

### 執行 (輸出 jobs.json 到本機 ./data)

```bash
mkdir -p data
 docker run --rm -v "$(pwd)/data:/app/data" \
  -e KEYWORD=資料工程師 \
  -e PAGES=2 \
  -e PROVIDERS=yourator,taiwanjobs \
  -e DELAY=700 \
  -e OUTPUT=/app/data/jobs.json \
  talentive:latest
```

結果會出現在 `./data/jobs.json`。

### 除錯模式

```bash
docker run --rm -e KEYWORD=前端工程師 -e DEBUG=true talentive:latest
```

會額外輸出 `debug-*.html` (存在容器工作目錄，可再掛載 volume 取得)。

### 直接覆寫 CLI 參數

`ENTRYPOINT` 會先把環境變數轉成參數，你也可追加參數：

```bash
docker run --rm talentive:latest --pages=1 --providers=yourator
```

## ☁️ 在 Zeabur 部署

### 1. 建立專案並連接 Repo

- 登入 Zeabur -> New Project -> 連接 GitHub 選擇此倉庫。
- Zeabur 若偵測到 Dockerfile 會自動使用 Docker 部署。

### 2. Build 設定

若使用 Dockerfile：保持預設即可 (Zeabur 會執行 `docker build`).

### 3. 環境變數設定

| 變數        | 說明         | 範例                  |
| ----------- | ------------ | --------------------- |
| `KEYWORD`   | 搜尋關鍵字   | `資料工程師`          |
| `PAGES`     | 抓取頁數     | `2`                   |
| `PROVIDERS` | 來源列表     | `yourator,taiwanjobs` |
| `DELAY`     | 每頁延遲(ms) | `700`                 |
| `OUTPUT`    | 輸出檔案路徑 | `/app/data/jobs.json` |
| `BOARD_OUTPUT` | 應徵看板檔案路徑 | `/app/data/board.json` |
| `DEBUG`     | 是否除錯     | `false`               |

### 4. 持久化輸出 (可選)

目前映像內設定的 `VOLUME /app/data` 會是 ephemeral。若要長期保存：

- Zeabur Volume (若方案支援) 掛載到 `/app/data`
- 或改成將結果上傳到 S3 / GCS / GitHub (需自行加程式)

### 5. 排程 (Cron)

此服務是一次性抓取腳本，適合以 Zeabur 的 Cron Job 執行：

1. 新增一個 Job (非長駐 Web Service) / 或使用 Zeabur 的 Scheduled Task。
2. Cron 表達式範例：
   - 每天 09:10：`10 9 * * *`
   - 每小時：`0 * * * *`
3. Job 指向同一映像 (Zeabur 會重複啟動容器執行後結束)。

### 6. 日誌

- 透過 Zeabur Log 介面可看到 `[INFO]` / `[PROVIDER]` / `[SUMMARY]` 等輸出。
- 錯誤時 exit code != 0，Zeabur 會標示失敗。

### 7. 最佳化建議

- 調整 `PAGES` 與 `DELAY` 避免目標站封鎖
- 若需多組不同關鍵字：建立多個 Cron Job，各自覆寫 `KEYWORD` 與 `OUTPUT`
- 若輸出需要集中：後續可新增將 JSON 上傳物件儲存的程式碼

## ⚠️ 法律與使用注意

- 僅供學術 / 技術研究示範，請遵守各網站服務條款與 robots 規範。
- 不建議高頻或大規模併發抓取。
- 如需商業使用，請評估風險並取得授權。

## 🧪 待改進 / Roadmap

- [ ] 公司 / 地點 / 薪資文字正規化與欄位清洗 (正則 + NLP)
- [ ] 加入重試 / 失敗自動跳頁策略
- [ ] Proxy / Header Pool 支援
- [ ] 更完整的日誌與結構化輸出 (e.g. NDJSON)
- [ ] 測試框架 (unit + provider mock) 與 CI
- [x] Docker 化
- [x] 台灣就業通（公開資料）
- [ ] 增加更多平台（104、1111、Cake 有 CAPTCHA / Cloudflare 防護，不採用繞過方式）
- [ ] 結果自動上傳外部儲存 (S3 / GCS)

## 🤝 貢獻

歡迎 PR：

1. Fork & 建立分支
2. 依照上述 Provider 介面新增或優化
3. 描述變更與測試方式

## 📄 授權

未標示授權，視為保留所有權利。若需引用或再發佈，請先洽詢作者。

---

若你覺得這份 README 有幫助，歡迎 Star ⭐️ 支持！
