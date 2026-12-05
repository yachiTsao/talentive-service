# Tasks: Application Board

**Input**: `specs/006-application-board/spec.md`、`plan.md`
**逐步實作計畫**：`talentive-web/docs/superpowers/plans/2026-12-05-application-board.md`（測試案例與介面以該文件為準）

**測試要求**：先寫測試、確認失敗，再實作。

## Phase 1：Store、驗證與遷移

- [x] T001 [P] 撰寫 `src/utils/validateBoard.test.ts`、`src/board/store.test.ts`、`src/board/migrate.test.ts`
- [x] T002 搬移寫入鎖與錯誤型別到 `src/utils/writeLock.ts`、`src/utils/appError.ts`
- [x] T003 實作 `src/board/types.ts`、`src/utils/validateBoard.ts`、`src/board/store.ts`、`src/board/migrate.ts`

## Phase 2：API 與收藏移除

- [x] T004 撰寫 `src/board/router.test.ts`
- [x] T005 實作 `src/board/router.ts`；`src/server.ts` 掛上 `/board`、啟動時遷移、清理過期職缺改用 `getBoardCardIds()`、移除 `is_fav`
- [x] T006 刪除 `src/favorites/`；更新 `src/openapi.ts`、`postman_collection.json`、`README.md`、`Dockerfile`
