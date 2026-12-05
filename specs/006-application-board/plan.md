# Implementation Plan: Application Board

**Branch**: `006-application-board` | **Date**: 2026-12-05 | **Spec**: [spec.md](./spec.md)
**逐步實作計畫**：`talentive-web/docs/superpowers/plans/2026-12-05-application-board.md` 的 Task 2～3

## Summary

新增 `src/board/`（`types.ts`、`store.ts`、`router.ts`、`migrate.ts`）與 `src/utils/validateBoard.ts`。收藏 store 裡的寫入鎖與 `AppError` 搬到 `src/utils/`，供看板使用。`server.ts` 掛上 `/board`、啟動時執行遷移，並把清理過期職缺的保留清單改成看板卡片 id。最後移除 `src/favorites/` 與 `is_fav`。

## Technical Context

**Language**: TypeScript（strict）、Node.js、Express 4
**Storage**: JSON 檔（`BOARD_OUTPUT`），Docker volume `/app/data`
**Testing**: `node --test`（`npm test`）；router 測試以 `express()` 加 `listen(0)` 搭配全域 `fetch`

## Constitution Check

- **核心架構**：看板沿用既有的模組分層（types / store / router），驗證抽成 `utils/validateBoard.ts` 純函式，與 `validateCrawl.ts` 一致。狀態：通過。
- **API 規範與一致性**：回應沿用 `{ ok, data }`；狀態碼 201 / 200 / 400 / 401 / 404 / 409 / 500 語意與既有端點一致；409 額外帶回既有卡片，便於前端採用實際狀態。狀態：通過。
- **爬蟲穩健性**：不影響 provider；清理過期職缺時改以看板卡片 id 保留。狀態：通過。
- **資料品質與輸出格式**：卡片 id 沿用 `generateId(url)`；檔案損壞時回 500 且不覆寫，優於原收藏的自動重設。狀態：通過。
- **測試與驗證**：store、驗證、遷移、router 各有 `node --test` 測試，先寫測試再實作。狀態：通過。
- **效能與資源**：讀寫單一 JSON 檔，資料量為個人應徵紀錄，規模小。狀態：通過。
- **Git 與環境管理**：新增環境變數 `BOARD_OUTPUT`，在 Dockerfile 與 README 記載。狀態：通過。
- **文件語言一致性**：本目錄文件以正體中文撰寫，程式識別符號維持英文。狀態：通過。

## Project Structure

```text
src/
├── board/
│   ├── types.ts
│   ├── store.ts      ← loadCards / saveCards / addCard / updateCard / removeCard / getBoardCardIds
│   ├── migrate.ts    ← migrateFavoritesToBoard
│   └── router.ts     ← GET /board、POST/PATCH/DELETE /board/cards
├── utils/
│   ├── validateBoard.ts
│   ├── writeLock.ts  ← 從 favorites/store.ts 搬出
│   └── appError.ts   ← 從 favorites/store.ts 搬出
└── favorites/        ← 刪除
```
