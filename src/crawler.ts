import { chromium, Browser } from "playwright";
import fs from "fs";
import path from "path";
import { BaseJob, JobData, JobProvider, ProviderOptions } from "./providers/types";
import type { ProviderName } from "./providers/names";
import { generateId } from "./utils/id";
import { ProviderYourator } from "./providers/yourator";
import { ProviderTaiwanJobs } from "./providers/taiwanJobs";

export interface CrawlerOptions extends ProviderOptions {
  providers: string[];
}

// satisfies 在宣告時強制 registry 與 PROVIDER_NAMES 完整對應，缺少或多餘都會編譯失敗。
const registry = {
  yourator: ProviderYourator,
  taiwanjobs: ProviderTaiwanJobs,
} satisfies Record<ProviderName, JobProvider>;

// 執行期以 string 查詢的別名，避免在 lookup 點散落強制轉型
const providerByName: Record<string, JobProvider> = registry;

const PROVIDER_TIMEOUT_MS = 120_000;

// 共用 env 預設值，parseCliArgs 與 resolveOptions 不再各自讀取 process.env
function getEnvDefaults() {
  return {
    keyword:   process.env.KEYWORD   ?? "前端工程師",
    pages:     Number(process.env.PAGES   ?? 1)   || 1,
    delay:     Number(process.env.DELAY   ?? 700)  || 700,
    providers: (process.env.PROVIDERS ?? "yourator,taiwanjobs")
      .split(",").map((s) => s.trim()).filter(Boolean),
    debug:  process.env.DEBUG === "true",
  };
}

/** 以環境變數補齊未指定的選項；server 與 CLI 共用，確保兩邊預設值一致。 */
export function resolveOptions(partial?: Partial<CrawlerOptions>): CrawlerOptions {
  const env = getEnvDefaults();
  return {
    keyword:   partial?.keyword ?? env.keyword,
    pages:     Number(partial?.pages ?? env.pages) || 1,
    delay:     Number(partial?.delay ?? env.delay) || 700,
    providers: partial?.providers?.length ? partial.providers : env.providers,
    debug:     typeof partial?.debug === "boolean" ? partial.debug : env.debug,
  };
}

function dedupeByUrl(jobs: JobData[]): JobData[] {
  const map = new Map<string, JobData>();
  for (const j of jobs) if (!map.has(j.url)) map.set(j.url, j);
  return [...map.values()];
}

export function assignIds(jobs: JobData[]): BaseJob[] {
  const seenIds = new Map<string, string>(); // id → url
  const result: BaseJob[] = [];
  for (const job of jobs) {
    const id = generateId(job.url);
    if (seenIds.has(id)) {
      console.warn(
        `[ID COLLISION] id=${id} url1=${seenIds.get(id)} url2=${job.url} 捨棄後者`
      );
      continue;
    }
    seenIds.set(id, job.url);
    result.push({ ...job, id });
  }
  return result;
}

// 每個 provider 的逾時包裝（FR-008）
export function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  name: string
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`[${name}] 逾時 (${ms}ms)`)),
      ms
    );
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });
}

async function runProvider(
  provider: JobProvider,
  opts: CrawlerOptions,
  getBrowser: () => Promise<Browser>
): Promise<JobData[]> {
  if (provider.kind === "http") return provider.fetch(opts);
  const page = await (await getBrowser()).newPage();
  await page.setExtraHTTPHeaders({ "accept-language": "zh-TW,zh;q=0.9" });
  try {
    return await provider.fetch(page, opts);
  } finally {
    await page.close().catch(() => {});
  }
}

// 只有選到需要瀏覽器的 provider 才啟動 Chromium；多個 provider 共用同一個 browser
function createLazyBrowser(): { get(): Promise<Browser>; close(): Promise<void> } {
  let browserPromise: Promise<Browser> | null = null;
  return {
    get() {
      browserPromise ??= chromium.launch({
        headless: true,
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
      });
      return browserPromise;
    },
    async close() {
      if (browserPromise) await (await browserPromise).close();
    },
  };
}

async function scrapeOnce(opts: CrawlerOptions): Promise<BaseJob[]> {
  const browser = createLazyBrowser();
  const all: JobData[] = [];
  try {
    // 各 provider 並行執行（FR-004）
    const providerTasks = opts.providers.map(async (name) => {
      const provider = providerByName[name];
      if (!provider) {
        console.warn(`[WARN] 未知 provider: ${name} (跳過)`);
        return [] as JobData[];
      }
      const started = Date.now();
      console.log(`\n[PROVIDER] 開始 ${provider.name}`);
      const jobs = await withTimeout(runProvider(provider, opts, () => browser.get()), PROVIDER_TIMEOUT_MS, name);
      console.log(`[PROVIDER] ${provider.name} 回傳 ${jobs.length} 筆 (${Date.now() - started}ms)`);
      return jobs;
    });

    const results = await Promise.allSettled(providerTasks);

    // 彙整結果，記錄失敗 provider（FR-005）
    results.forEach((r, i) => {
      if (r.status === "fulfilled") {
        all.push(...r.value);
      } else {
        const reason: unknown = r.reason;
        console.warn(`[PROVIDER ERROR] name=${opts.providers[i]} error=${reason instanceof Error ? reason.message : String(reason)}`);
      }
    });
  } finally {
    await browser.close();
  }
  const deduped = dedupeByUrl(all);
  const withIds = assignIds(deduped);
  console.log(
    `\n[SUMMARY] 原始=${all.length} 去重後=${deduped.length} id注入後=${withIds.length}`
  );
  return withIds;
}

/** 執行一次爬取並回傳結果；不寫檔，持久化由呼叫端（server 的 job store 或 CLI）負責。 */
export async function runCrawler(opts: CrawlerOptions): Promise<BaseJob[]> {
  console.log(
    `[INFO] keyword="${opts.keyword}" pages=${opts.pages} delay=${opts.delay} providers=${opts.providers.join(",")} debug=${opts.debug}`
  );
  return scrapeOnce(opts);
}

// ── CLI：node dist/crawler.js --keyword=... --output=jobs.json ──
function parseCliArgs(): { options: CrawlerOptions; output: string } {
  const argv = process.argv.slice(2);
  const get = (k: string): string | undefined => {
    const hit = argv.find((a) => a.startsWith(`--${k}=`));
    return hit ? hit.split("=").slice(1).join("=") : undefined;
  };
  const pages = get("pages");
  const delay = get("delay");
  return {
    options: resolveOptions({
      keyword: get("keyword"),
      pages: pages === undefined ? undefined : Number(pages),
      delay: delay === undefined ? undefined : Number(delay),
      providers: get("providers")?.split(",").map((s) => s.trim()).filter(Boolean),
      debug: argv.includes("--debug") ? true : undefined,
    }),
    output: get("output") ?? "jobs.json",
  };
}

if (require.main === module) {
  const { options, output } = parseCliArgs();
  runCrawler(options)
    .then((jobs) => {
      fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true });
      fs.writeFileSync(output, JSON.stringify(jobs, null, 2), "utf-8");
      console.log(`[DONE] 共 ${jobs.length} 筆，已寫入 ${output}`);
    })
    .catch((e: unknown) => {
      console.error("[ERROR] 執行失敗", e);
      process.exit(1);
    });
}
