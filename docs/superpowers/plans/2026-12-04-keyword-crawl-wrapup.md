# 收尾後端關鍵字爬取功能 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 為已實作的後端關鍵字爬取補上 `specs/005-keyword-crawl/`，在 `005-keyword-crawl` 分支以單一 commit 收尾並 push。

**Architecture:** 不改 runtime 程式碼。文件內容一律從現有程式碼抄錄事實（`src/server.ts`、`src/jobs/*.ts`、`src/providers/names.ts`、`src/providers/taiwanJobs*.ts`、`src/utils/validateCrawl.ts`、`src/utils/validateKeywordQuery.ts`、`src/utils/chartUtils.ts`、`src/crawler.ts`）。格式沿用 `specs/004-chart-aggregation-api/`。

**Tech Stack:** Markdown、git

**Spec:** `docs/superpowers/specs/2026-12-04-keyword-crawl-wrapup-design.md`

## Global Constraints

- 段落標題沿用 004 的英文標題，內容使用繁體中文。
- `spec.md` 與 `data-model.md` 開頭必須註明「本規格於實作後補寫」與日期 2026-12-04。
- 不建立 plan.md、tasks.md、quickstart.md、research.md、checklists/。
- 不修改 `src/` 下任何檔案。
- 只 push `005-keyword-crawl`，不開 PR、不 merge（PR 等 #4 merge 後再開）。
- 數值以程式碼為準：保留天數 30、紀錄上限 200、keyword 長度 1–100、pages 1–10、delay ≥ 500、provider 逾時 120000ms。

## Review Focus

- 文件與實作不一致（欄位名、錯誤訊息字串、HTTP status、常數值）：Task 1 Step 4 逐項對照。
- `GET /jobs` 無資料回 200 空陣列（不是舊的 404）必須寫進驗收條件。
- 收藏職缺不受 30 天清除影響必須寫進驗收條件。
- `?keyword=` 重複參數（陣列）回 400、空白字串視為不篩選必須寫進驗收條件。
- TaiwanJobs 不支援 `pages` / `delay`、部分郵遞區號失敗時的行為必須照實寫。

---

### Task 1: 撰寫 `specs/005-keyword-crawl/`

**Files:**
- Create: `specs/005-keyword-crawl/spec.md`
- Create: `specs/005-keyword-crawl/data-model.md`
- Create: `specs/005-keyword-crawl/contracts/api.md`

- [x] **Step 1: spec.md**
  - 標頭比照 004：Feature Branch `005-keyword-crawl`、Created 2026-12-04、Status「Implemented（規格補寫）」、Target，加一段補寫說明並註明對應前端 `talentive-web specs/003-keyword-crawl`。
  - User Stories：
    - P1：以關鍵字觸發爬取，結果跨次累積並回報新增數。
    - P1：依關鍵字查詢職缺與圖表（`/jobs`、`/charts`）。
    - P2：列出歷史關鍵字（`/keywords`）。
    - P2：TaiwanJobs 作為第二個來源；104、1111 移除。
    - P3：服務啟動時以預設關鍵字背景爬取；舊版 `jobs.json` 自動補齊。
  - Acceptance Scenarios 用 Given/When/Then，涵蓋設計文件「規格必須涵蓋」全部項目與 Review Focus 第 2～5 點。
  - Edge Cases：爬取中再送 409、`jobs.json` 損毀時拋出不覆寫、`crawls.json` 損毀視為無紀錄、ID 碰撞捨棄後者、單一 provider 失敗不影響其他。
  - Out of Scope：排程爬取、demo 模式。
- [x] **Step 2: data-model.md**：`BaseJob`、`StoredJob`、`CrawlRecord`、`KeywordSummary`、`PROVIDER_NAMES` / `ProviderName`、`PlatformStat`、資料檔位置（`OUTPUT` 預設 `/app/data/jobs.json`、同目錄 `crawls.json`、`FAVORITES_OUTPUT`）、合併與清除規則、舊格式正規化規則。
- [x] **Step 3: contracts/api.md**：`POST /crawl`（body 欄位與驗證錯誤、200 回應含 `keyword`/`count`/`newCount`/`durationMs`/`data`、409、500）、`GET /jobs`、`GET /keywords`、`GET /charts`、`GET /health`；註明 `GET /last` 已移除。
- [x] **Step 4: 驗證一致性**
  - `grep -n "error:\|message:" src/server.ts src/utils/validate*.ts` 的字串與 contracts 一致。
  - `grep -n "RETENTION\|MAX_CRAWL" src/jobs/collection.ts` 的值與 spec 一致。

### Task 2: 驗證、commit、push

**Files:** 上述全部，加上工作區既有改動與 `docs/superpowers/` 下兩份文件

- [x] **Step 1:** `npx tsc --noEmit` 無輸出；`npm test` 預期 `fail 0`。
- [x] **Step 2:** `git status --short` 只應出現 `src/**`、`specs/005-keyword-crawl/**`、`docs/superpowers/**`、`.specify/memory/constitution.md`、`Dockerfile`、`README.md`、`postman_collection.json`；不應出現 `CLAUDE.local.md`、`data/`、`jobs*.json`。
- [x] **Step 3:** `git add -A` 後 commit，訊息：

```
1. Add keyword-scoped crawling with accumulated job store 2. Add TaiwanJobs provider, remove 104 / 1111 3. Add retroactive spec 005

- POST /crawl merges results into jobs.json (keywords, firstSeenAt, lastSeenAt); 30-day retention keeps favorites
- crawls.json keeps last 200 crawl records; GET /keywords summarizes them
- GET /jobs replaces GET /last; /jobs and /charts accept ?keyword=
- providers/names.ts as single source for provider names
- specs/005-keyword-crawl (written after implementation; no plan/tasks)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

- [x] **Step 4:** `git push -u origin 005-keyword-crawl`；`git status` 乾淨。
