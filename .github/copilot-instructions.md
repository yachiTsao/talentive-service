# talentive-service 開發指引

依目前 feature plans 整理。最後更新：2026-12-04

## 啟用中的技術

- TypeScript 5.5（strict）/ Node.js 18+
- Express 4.19：HTTP API
- Playwright 1.55：瀏覽器型 provider（Yourator）
- Node.js 內建 `fetch`、`crypto`、`fs`；無資料庫，資料存於 JSON 檔（`OUTPUT`、`BOARD_OUTPUT`）
- 測試：Node.js 內建 test runner（`node --test`）+ ts-node

## 專案結構

```text
src/
├── server.ts          # Express 路由與爬取流程協調
├── crawler.ts         # provider 並行執行、去重、id 注入；也可當 CLI 使用
├── openapi.ts         # /docs 使用的 OpenAPI 規格
├── providers/         # 各來源 provider 與名稱清單（names.ts 為唯一真相來源）
├── jobs/              # 職缺累積規則（collection.ts）與檔案存取（store.ts）
├── board/             # 應徵看板：路由、檔案存取、收藏遷移
├── middleware/        # API key 驗證
└── utils/             # 輸入驗證、圖表聚合等純函式
specs/                 # 各功能規格
docs/system-design.md  # 架構概覽
```

## 常用指令

```bash
npm run dev            # ts-node 啟動 API（:3000）
npm test               # 單元測試
npx tsc --noEmit       # 型別檢查
npm run build          # 編譯到 dist/
```

## 程式風格

- 所有 Markdown 文件使用繁體中文
- 不用 `any`，不用 `as` 繞過型別錯誤；不明確的輸入用 `unknown` 再收斂
- 驗證與資料轉換寫成純函式並附單元測試；檔案 I/O 集中在 `*/store.ts`
- 合法 provider 名稱只定義在 `providers/names.ts`，其他地方由此派生

## 最近變更

- 006-application-board：應徵進度看板 `/board`，取代收藏 API 與 `is_fav`
- 005-keyword-crawl：職缺跨次累積、`GET /jobs`、`GET /keywords`、`?keyword=` 篩選；新增 TaiwanJobs，移除 104 / 1111
- 004-chart-aggregation-api：`GET /charts`
- 003-favorite-api：收藏 API

<!-- MANUAL ADDITIONS START -->
<!-- MANUAL ADDITIONS END -->
