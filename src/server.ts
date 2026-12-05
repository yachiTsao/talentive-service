import express, { Request, Response } from "express";
import { resolveOptions, runCrawler, type CrawlerOptions } from "./crawler";
import { openApiSpec } from "./openapi";
import { requireApiKey } from "./middleware/auth";
import { validateCrawlInput } from "./utils/validateCrawl";
import { validateKeywordQuery } from "./utils/validateKeywordQuery";
import boardRouter from "./board/router";
import { migrateFavoritesToBoard } from "./board/migrate";
import { getBoardCardIds } from "./board/store";
import { loadCrawls, loadJobs, saveCrawls, saveJobs } from "./jobs/store";
import { applyCrawlResult, filterJobsByKeyword, summarizeKeywords } from "./jobs/collection";
import type { CrawlRecord } from "./jobs/types";
import {
  groupByPlatform,
  extractTechTags,
  groupByLocation,
  type ChartStats,
} from "./utils/chartUtils";
import type { BaseJob } from "./providers/types";

const app = express();
app.use(express.json({ limit: "256kb" }));

// ── /docs — Swagger UI (via CDN, no extra npm packages) ──────
app.get("/docs/openapi.json", (_req: Request, res: Response) => {
  res.json(openApiSpec);
});

app.get("/docs", (_req: Request, res: Response) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.send(`<!DOCTYPE html>
<html lang="zh-TW">
<head>
  <meta charset="utf-8" />
  <title>Talentive Service API Docs</title>
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    SwaggerUIBundle({
      url: "/docs/openapi.json",
      dom_id: "#swagger-ui",
      presets: [SwaggerUIBundle.presets.apis, SwaggerUIBundle.SwaggerUIStandalonePreset],
      layout: "BaseLayout",
      deepLinking: true,
    });
  </script>
</body>
</html>`);
});

let isRunning = false;

/** 執行爬蟲並把結果累積進職缺資料；/crawl 與啟動時爬取共用。呼叫前須確認 isRunning 為 false */
async function crawlAndRecord(partial: Partial<CrawlerOptions>): Promise<{ jobs: BaseJob[]; record: CrawlRecord }> {
  isRunning = true;
  try {
    const opts = resolveOptions(partial);
    const result = await runCrawler(opts);
    const next = applyCrawlResult(
      { jobs: loadJobs(), crawls: loadCrawls() },
      result,
      { keyword: opts.keyword, providers: opts.providers, pages: opts.pages },
      new Date().toISOString(),
      getBoardCardIds()
    );
    saveJobs(next.jobs);
    saveCrawls(next.crawls);
    return { jobs: result, record: next.record };
  } finally {
    isRunning = false;
  }
}

app.post("/crawl", requireApiKey, async (req: Request, res: Response) => {
  if (isRunning) {
    return res.status(409).json({ ok: false, message: "Crawler 正在執行中" });
  }

  const validation = validateCrawlInput(req.body || {});
  if (!validation.ok) {
    return res.status(validation.status).json({ ok: false, error: validation.error });
  }

  const started = Date.now();
  try {
    const { jobs, record } = await crawlAndRecord(validation.opts);
    res.json({
      ok: true,
      durationMs: Date.now() - started,
      keyword: record.keyword,
      count: record.count,
      newCount: record.newCount,
      data: jobs,
    });
  } catch (e: unknown) {
    res.status(500).json({ ok: false, error: e instanceof Error ? e.message : String(e) });
  }
});

app.get("/health", (_req: Request, res: Response) => {
  const crawls = loadCrawls();
  res.json({ ok: true, running: isRunning, last: crawls[crawls.length - 1] ?? null });
});

app.get("/jobs", (req: Request, res: Response) => {
  const query = validateKeywordQuery(req.query.keyword);
  if (!query.ok) {
    return res.status(query.status).json({ ok: false, error: query.error });
  }
  try {
    return res.json(filterJobsByKeyword(loadJobs(), query.keyword));
  } catch (e: unknown) {
    res.status(500).json({ ok: false, error: e instanceof Error ? e.message : String(e) });
  }
});

app.get("/keywords", (_req: Request, res: Response) => {
  try {
    res.json({ ok: true, data: summarizeKeywords(loadCrawls(), loadJobs()) });
  } catch (e: unknown) {
    res.status(500).json({ ok: false, error: e instanceof Error ? e.message : String(e) });
  }
});

app.get("/charts", (req: Request, res: Response) => {
  const query = validateKeywordQuery(req.query.keyword);
  if (!query.ok) {
    return res.status(query.status).json({ ok: false, error: query.error });
  }
  try {
    const jobs = filterJobsByKeyword(loadJobs(), query.keyword);
    const crawls = loadCrawls();
    const stats: ChartStats = {
      platforms: groupByPlatform(jobs),
      tags: extractTechTags(jobs),
      locations: groupByLocation(jobs),
      lastCrawledAt: crawls[crawls.length - 1]?.at ?? null,
    };
    res.json({ ok: true, data: stats });
  } catch (e: unknown) {
    res.status(500).json({ ok: false, error: e instanceof Error ? e.message : String(e) });
  }
});

const port = Number(process.env.PORT || 3000);

// ── Mount routers ────────────────────────────────────────────
app.use('/board', boardRouter);

// 一次性把舊的收藏轉成看板卡片；board.json 已存在時不做任何事
const migratedCount = migrateFavoritesToBoard();
if (migratedCount > 0) {
  console.log(`[STARTUP] 已把 ${migratedCount} 筆收藏遷移到看板`);
}

app.listen(port, () => {
  console.log(`[API] listening on :${port}`);
  // 每次啟動都重新爬取預設關鍵字；背景執行不阻塞 API，期間 /health 回 running: true
  console.log("[STARTUP] 開始啟動時爬取");
  crawlAndRecord({})
    .then(({ record }) => console.log(`[STARTUP] 爬取完成，共 ${record.count} 筆，新增 ${record.newCount} 筆`))
    .catch((e: unknown) => {
      console.error("[STARTUP] 爬取失敗，沿用既有資料:", e instanceof Error ? e.message : e);
    });
});
