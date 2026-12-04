# Data Model: Keyword-Scoped Crawling

**Feature**: `005-keyword-crawl`  
**Date**: 2026-12-04

> 本規格於實作後補寫（2026-12-04），型別照抄自實作檔。

---

## BaseJob

位置：`src/providers/types.ts`。provider 回傳 `JobData`（`Omit<BaseJob, 'id'>`），`id` 由 crawler 層統一注入。

| 欄位 | 型別 | 說明 |
|------|------|------|
| `id` | `string` | SHA-256(url) 前 8 碼十六進位 |
| `title` | `string` | 職稱 |
| `company` | `string` | 公司 |
| `location` | `string` | 地點 |
| `salary` | `string` | 薪資字串 |
| `date` | `string?` | 更新日期（TaiwanJobs 為 `YYYY/MM/DD`） |
| `url` | `string` | 職缺連結，也是 id 的來源 |
| `page` | `number` | 爬到的頁數（TaiwanJobs 固定 1） |
| `source` | `string` | 來源，現行值見 `PROVIDER_NAMES` |

## StoredJob

位置：`src/jobs/types.ts`。累積儲存於 `jobs.json`。

```ts
interface StoredJob extends BaseJob {
  keywords: string[];  // 找到此職缺的關鍵字，保留第一次出現的拼法
  firstSeenAt: string; // ISO 8601 UTC
  lastSeenAt: string;  // ISO 8601 UTC
}
```

`GET /jobs` 回傳時另附 `is_fav: boolean`（不寫入檔案）。

## CrawlRecord

位置：`src/jobs/types.ts`。儲存於 `crawls.json`。

```ts
interface CrawlRecord {
  at: string;          // ISO 8601 UTC，爬取完成時間
  keyword: string;
  providers: string[];
  pages: number;
  count: number;       // 本次抓到的職缺數
  newCount: number;    // 其中第一次出現的職缺數
}
```

## KeywordSummary

位置：`src/jobs/types.ts`。由 `summarizeKeywords(crawls, jobs)` 即時計算，不落地。

```ts
interface KeywordSummary {
  keyword: string;       // 最近一次爬取的拼法
  jobCount: number;      // 目前資料中帶有此關鍵字的職缺數
  crawlCount: number;    // 爬過幾次（不分大小寫合併）
  lastCrawledAt: string; // 最近一次爬取時間
}
```

## Provider 名稱

位置：`src/providers/names.ts`，唯一真相來源。

```ts
const PROVIDER_NAMES = ["yourator", "taiwanjobs"] as const;
type ProviderName = (typeof PROVIDER_NAMES)[number];
const KNOWN_PROVIDERS: ReadonlySet<string>;
```

- `crawler.ts` 的 registry 以 `satisfies Record<ProviderName, JobProvider>` 強制與名稱清單一一對應。
- `validateCrawlInput` 以 `KNOWN_PROVIDERS` 驗證 `providers`。
- `groupByPlatform` 依 `PROVIDER_NAMES` 順序輸出 `PlatformStat { platform: ProviderName; count: number }`，不在清單中的 `source`（如舊資料的 `104`、`1111`）不計入。

Provider 分兩種（`JobProvider = BrowserJobProvider | HttpJobProvider`）：

| 名稱 | kind | 說明 |
|------|------|------|
| `yourator` | `browser` | Playwright 模擬搜尋與翻頁 |
| `taiwanjobs` | `http` | 勞動部開放資料 API，不啟動瀏覽器；`pages`、`delay` 不適用 |

## 資料檔

| 檔案 | 路徑 | 損毀時 |
|------|------|--------|
| 職缺集合 | `OUTPUT`，預設 `/app/data/jobs.json` | 拋出錯誤，不覆寫 |
| 爬取紀錄 | 與 `jobs.json` 同目錄的 `crawls.json` | 視為無紀錄 |
| 收藏 | `FAVORITES_OUTPUT`，預設 `/app/data/favorites.json` | 見 003-favorite-api |

寫入一律先寫 `<檔名>.tmp` 再 rename。路徑只由環境變數決定，用戶端無法覆寫。

## 合併與清除規則

由 `applyCrawlResult(state, result, crawl, now, keepIds)`（`src/jobs/collection.ts`，純函式）執行：

1. `mergeJobs`：本次結果依 `id` 去重；已存在者更新內容、補關鍵字（不分大小寫）、刷新 `lastSeenAt`、保留 `firstSeenAt`；新職缺 `firstSeenAt = lastSeenAt = now`。輸出順序為本次抓到的在前，其餘維持原順序。
2. `pruneStaleJobs`：移除 `lastSeenAt < now − 30 天` 的職缺，`keepIds`（收藏 id）一律保留。
3. `appendCrawlRecord`：追加紀錄並只保留最近 200 筆。

| 常數 | 值 | 位置 |
|------|----|------|
| `JOB_RETENTION_DAYS` | 30 | `src/jobs/collection.ts` |
| `MAX_CRAWL_RECORDS` | 200 | `src/jobs/collection.ts` |

## 舊格式正規化

`normalizeStoredJobs(raw, fallbackAt)`（`src/jobs/normalize.ts`）：

- 根節點不是陣列：拋出 `jobs.json 格式錯誤：預期為陣列`。
- 缺 `url` 的項目：略過並警告。
- 缺 `id`：以 `generateId(url)` 產生。
- 缺 `keywords`：`[]`；缺 `firstSeenAt` / `lastSeenAt`：以檔案修改時間（`fallbackAt`）補齊。
- 非字串欄位轉為空字串；`page` 非數字時為 1。

`normalizeCrawlRecords(raw)`：非陣列回傳 `[]`；缺 `at` 或 `keyword` 的紀錄略過；數字欄位缺漏時 `pages` 為 1、`count` / `newCount` 為 0。
