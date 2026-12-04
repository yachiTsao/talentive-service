# 收尾後端關鍵字爬取功能（短版設計）

> 日期：2026-12-04
> 對應前端：talentive-web `specs/003-keyword-crawl/`

## 目的

後端的關鍵字爬取已實作完成但未 commit，也沒有規格文件。補寫 `specs/005-keyword-crawl/`，在 `005-keyword-crawl` 分支以單一 commit 收尾並 push，讓後端與前端 003 的規格對得起來。

## 目標 / 非目標

- 目標：spec、data-model、contracts 三份文件，內容與實作逐項一致。
- 非目標：plan.md、tasks.md、quickstart.md、research.md、checklists/。
- 反目標：文件寫出實作沒有的行為；為了配合文件而改程式碼。

## 限制

- 不修改 `src/` 與其他程式碼；文件一律從程式碼抄錄事實。
- 格式沿用 `specs/004-chart-aggregation-api/`：英文段落標題、繁體中文內容；contracts 用 `contracts/api.md`。
- `spec.md` 與 `data-model.md` 開頭註明「本規格於實作後補寫」與日期 2026-12-04。
- 工作區既有改動全數進同一個 commit，包含 `.specify/memory/constitution.md`（已確認為符合現況的事實更新）。

## 做法

只有一個合理做法：比照前端 003 的補寫方式。另寫完整 speckit 流程（plan/tasks）對已完成的實作沒有意義。

## 規格必須涵蓋

- `POST /crawl`：關鍵字觸發、同時只允許一次（409）、回應含 `keyword`、`count`、`newCount`。
- 職缺跨次累積：依 id 合併，記錄 `keywords`、`firstSeenAt`、`lastSeenAt`；關鍵字比對不分大小寫。
- 超過 30 天（`JOB_RETENTION_DAYS`）未再出現的職缺清除，已收藏者一律保留。
- 爬取紀錄保留最近 200 筆（`MAX_CRAWL_RECORDS`），存於 `crawls.json`。
- `GET /jobs?keyword=` 取代 `GET /last`；無資料回 200 與空陣列。
- `GET /charts?keyword=`、`GET /keywords`；`?keyword=` 驗證規則（重複參數 400、空白視為不篩選、超過 100 字 400）。
- `GET /health` 的 `last` 改為最近一筆 `CrawlRecord`。
- 啟動時以預設關鍵字背景爬取。
- TaiwanJobs provider（勞動部開放資料 API，逐郵遞區號查詢、本地關鍵字過濾、`pages`/`delay` 不適用）；104、1111 移除；`PROVIDER_NAMES` 為唯一真相來源。
- 舊版 `jobs.json`（缺 id / keywords / 時間欄位）讀取時自動補齊；缺 url 的職缺略過。

## 交付

- commit 前跑 `npx tsc --noEmit` 與 `npm test`。
- push `005-keyword-crawl`；PR #4（repo 清理）merge 進 main 後，再開 005 → main 的 PR，避免 diff 混入清理改動。
