# API Contract: Keyword-Scoped Crawling

**Feature**: `005-keyword-crawl`  
**Endpoints**: `POST /crawl`、`GET /jobs`、`GET /keywords`、`GET /charts`、`GET /health`  
**Date**: 2026-12-04

> `GET /last` 已移除，由 `GET /jobs` 取代。型別定義見 [data-model.md](../data-model.md)。

---

## POST /crawl

設定環境變數 `API_KEY` 時需帶 header `x-api-key`，否則回 `401 { ok: false, error: "未授權" }`。

### Request Body

所有欄位皆可省略；省略時使用環境變數預設值。`{}` 表示以預設關鍵字爬取。

| 欄位 | 型別 | 規則 | 預設（env） |
|------|------|------|-------------|
| `keyword` | `string` | 去除前後空白後 1–100 字 | `KEYWORD`，「前端工程師」 |
| `pages` | `number` | 1–10 的整數 | `PAGES`，1 |
| `delay` | `number` | ≥ 500（毫秒） | `DELAY`，700 |
| `providers` | `string[]` 或逗號分隔字串 | 每項須在 `PROVIDER_NAMES` 中 | `PROVIDERS`，`yourator,taiwanjobs` |
| `debug` | `boolean` | 只有 `true` 會啟用 | `false`（經 API 呼叫時不套用 `DEBUG`；`DEBUG` 只影響啟動時爬取與 CLI） |

### Response — 成功（HTTP 200）

```jsonc
{
  "ok": true,
  "durationMs": 41230,
  "keyword": "Vue",
  "count": 37,      // 本次抓到的職缺數
  "newCount": 12,   // 其中第一次出現的職缺數
  "data": [ /* BaseJob[]，本次結果（不含 keywords / 時間欄位） */ ]
}
```

### Response — 錯誤

| Status | Body | 情境 |
|--------|------|------|
| 400 | `{ ok: false, error: "keyword 長度須介於 1–100 字元" }` | keyword 為空白或超過 100 字 |
| 400 | `{ ok: false, error: "pages 須為 1–10 的整數" }` | |
| 400 | `{ ok: false, error: "delay 最小值為 500ms" }` | |
| 400 | `{ ok: false, error: "未知 provider: <名稱>" }` | 例如 `104`、`1111` |
| 401 | `{ ok: false, error: "未授權" }` | API key 不符 |
| 409 | `{ ok: false, message: "Crawler 正在執行中" }` | 已有爬取在執行（含啟動時爬取） |
| 500 | `{ ok: false, error: "<訊息>" }` | 爬取或寫檔失敗 |

---

## GET /jobs

### Query

| 參數 | 規則 |
|------|------|
| `keyword` | 選填。未提供、空字串或全空白表示不篩選；比對 `StoredJob.keywords`，不分大小寫 |

### Response — 成功（HTTP 200）

```jsonc
[
  {
    "id": "a1b2c3d4",
    "title": "前端工程師",
    "company": "...",
    "location": "台北市大安區",
    "salary": "月薪 45,000~65,000",
    "date": "2026/12/01",
    "url": "https://...",
    "page": 1,
    "source": "taiwanjobs",
    "keywords": ["前端工程師", "Vue"],
    "firstSeenAt": "2026-11-20T02:00:00.000Z",
    "lastSeenAt": "2026-12-04T02:00:00.000Z",
    "is_fav": false
  }
]
```

尚無資料時回 `[]`（HTTP 200）。

### Response — 錯誤

| Status | Body | 情境 |
|--------|------|------|
| 400 | `{ ok: false, error: "keyword 只能指定一個" }` | 重複參數，如 `?keyword=a&keyword=b` |
| 400 | `{ ok: false, error: "keyword 長度須介於 1–100 字元" }` | 去除空白後超過 100 字 |
| 500 | `{ ok: false, error: "<訊息>" }` | `jobs.json` 損毀等 |

---

## GET /keywords

### Response — 成功（HTTP 200）

```jsonc
{
  "ok": true,
  "data": [
    { "keyword": "Vue", "jobCount": 37, "crawlCount": 2, "lastCrawledAt": "2026-12-04T02:00:00.000Z" }
  ]
}
```

依 `lastCrawledAt` 由新到舊排序；同一關鍵字不分大小寫合併，`keyword` 取最近一次的拼法。無紀錄時 `data` 為 `[]`。

### Response — 錯誤

| Status | Body |
|--------|------|
| 500 | `{ ok: false, error: "<訊息>" }` |

---

## GET /charts

與 004-chart-aggregation-api 相同，差異如下：

- 新增 `?keyword=`，驗證規則與錯誤同 `GET /jobs`；`platforms`、`tags`、`locations` 只依篩選後的職缺計算。
- `platforms` 依 `PROVIDER_NAMES` 順序固定為 `yourator`、`taiwanjobs`（計數 0 也保留）。
- `lastCrawledAt` 取 `crawls.json` 最後一筆的 `at`，不受 `keyword` 影響；無紀錄為 `null`。

```jsonc
{
  "ok": true,
  "data": {
    "platforms": [
      { "platform": "yourator", "count": 20 },
      { "platform": "taiwanjobs", "count": 17 }
    ],
    "tags": [ /* TagStat[] */ ],
    "locations": [ /* LocationStat[] */ ],
    "lastCrawledAt": "2026-12-04T02:00:00.000Z"
  }
}
```

---

## GET /health

```jsonc
{
  "ok": true,
  "running": false,
  "last": {            // 最近一筆 CrawlRecord；無紀錄為 null
    "at": "2026-12-04T02:00:00.000Z",
    "keyword": "Vue",
    "providers": ["yourator", "taiwanjobs"],
    "pages": 1,
    "count": 37,
    "newCount": 12
  }
}
```

前端（web 003）只讀 `last.at` 與 `last === null`，新增欄位向下相容。
