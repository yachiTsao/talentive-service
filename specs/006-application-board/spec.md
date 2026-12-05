# Feature Specification: Application Board

**Feature Branch**: `006-application-board`
**Created**: 2026-12-05
**Status**: In Progress
**Target**: `src/board/`、`src/utils/validateBoard.ts`、`src/server.ts`
**Frontend**: `talentive-web` `specs/005-application-board/`
**Design**: `talentive-web/docs/superpowers/specs/2026-12-05-application-board-design.md`（本規格以該設計為準）

## Summary

以「應徵進度看板」取代收藏。每張卡片保存一份職缺快照，並記錄應徵狀態、備註與每次換狀態的時間。收藏 API（`/favorites`）與 `/jobs` 的 `is_fav` 欄位移除；既有收藏在啟動時一次性遷移成「感興趣」狀態的卡片。

狀態依序為 `interested` → `applied` → `interviewing` → `offered` → `closed`。

## User Scenarios & Testing _(mandatory)_

### User Story 1 - 把職缺加入看板 (Priority: P1)

**Independent Test**: 以 `POST /board/cards` 新增後 `GET /board` 取回。

**Acceptance Scenarios**:

1. **Given** 看板為空，**When** 以完整職缺快照呼叫 `POST /board/cards`，**Then** 回應 201；卡片 `id` 為 `generateId(url)`、`status=interested`、`history` 只有一筆 `interested`、`notes` 為空字串。
2. **Given** 已有同一網址的卡片，**When** 再次 `POST`，**Then** 回應 409，body 的 `data` 為既有卡片，`history` 不變。
3. **Given** `url` 為空或不是合法網址、或任一欄位缺少或不是字串，**When** `POST`，**Then** 回應 400。`url` 以外的欄位允許空字串。
4. **Given** 設定了 `API_KEY`，**When** 未帶正確的 API key 呼叫寫入端點，**Then** 回應 401。

### User Story 2 - 更新應徵狀態與備註 (Priority: P1)

**Acceptance Scenarios**:

1. **Given** 卡片狀態為 `interested`，**When** `PATCH /board/cards/:id` 帶 `{ "status": "applied" }`，**Then** 回應 200，`history` 多一筆 `applied`，`updatedAt` 更新。
2. **Given** 卡片狀態為 `applied`，**When** 再 `PATCH` 為 `applied`，**Then** `history` 不增加。
3. **Given** 任一卡片，**When** 只 `PATCH` `notes`，**Then** `history` 不變。
4. **Given** `notes` 超過 2000 字、`status` 不在五個狀態內、或 body 沒有任何欄位，**When** `PATCH`，**Then** 回應 400。
5. **Given** id 不是 8 碼十六進位，**When** `PATCH` 或 `DELETE`，**Then** 回應 400；id 合法但卡片不存在時 `PATCH` 回應 404。

### User Story 3 - 從看板移除 (Priority: P2)

**Acceptance Scenarios**:

1. **Given** 卡片存在，**When** `DELETE /board/cards/:id`，**Then** 回應 200，`GET /board` 不再包含它。
2. **Given** 卡片不存在，**When** `DELETE`，**Then** 仍回應 200（冪等）。

### User Story 4 - 收藏遷移 (Priority: P1)

**Acceptance Scenarios**:

1. **Given** `board.json` 不存在、`favorites.json` 有 N 筆，**When** 服務啟動，**Then** 產生 N 張 `interested` 卡片，`createdAt` 與 `history[0].at` 為收藏的 `savedAt`；`favorites.json` 保留不刪。
2. **Given** `board.json` 已存在，**When** 服務啟動，**Then** 不做任何事。
3. **Given** `favorites.json` 不存在或損壞，**When** 服務啟動，**Then** 不建立 `board.json`。

## Edge Cases

- **`board.json` 損壞**：`GET /board` 回應 500，寫入端點也失敗，**檔案不會被覆寫成空清單**（與過去收藏「損壞就重設」不同，避免應徵紀錄被默默清空）。
- **爬取清理過期職缺**：看板上的職缺一律保留（取代原本「已收藏保留」的規則）。

## Requirements

- 儲存路徑取 `BOARD_OUTPUT`，預設 `/app/data/board.json`；寫入沿用 Promise chain 寫入鎖與 tmp 檔 rename。
- 回應格式沿用 `{ ok, data }` / `{ ok: false, error }`。
- 移除 `/favorites` 路由、`src/favorites/` 與 `/jobs` 的 `is_fav`；OpenAPI、Postman collection 與 README 同步更新。
