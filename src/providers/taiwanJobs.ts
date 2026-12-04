import { sleep } from '../utils/sleep';
import { HttpJobProvider, JobData, ProviderOptions } from './types';
import { matchesKeyword, parseTaiwanJobsXml, toJobData } from './taiwanJobsParser';
import { TAIWAN_ZIP_CODES } from './taiwanJobsZipCodes';

// 台灣就業通（勞動部）開放資料 API：https://data.gov.tw/dataset/44062
// - 不支援關鍵字查詢，只能依職務類別（jobno，前綴比對）與 3 碼郵遞區號（zipno）篩選。
// - 未帶 zipno 時只回台北市資料，所以逐區查詢才能涵蓋全台。
// - 只抓「資訊／軟體／系統」大類，再於本地以關鍵字過濾。
// - 不分頁：每區一次取回（上限 1000 筆），因此 options.pages / options.delay 不適用。
const API_URL = 'https://free.taiwanjobs.gov.tw/webservice_taipei/Webservice.ashx';
const IT_CATEGORY = '08';
const MAX_PER_REQUEST = 1000;
const CONCURRENCY = 4;
const PAUSE_MS = 100;
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_ATTEMPTS = 3;

export interface TaiwanJobsDeps {
  fetchText(url: string): Promise<string>;
  zipCodes: readonly string[];
  pauseMs: number;
}

async function fetchTextFromApi(url: string): Promise<string> {
  const res = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

export function districtUrl(zip: string): string {
  const qs = new URLSearchParams({ jobno: IT_CATEGORY, zipno: zip, count: String(MAX_PER_REQUEST) });
  return `${API_URL}?${qs.toString()}`;
}

export function createTaiwanJobsProvider(deps: TaiwanJobsDeps): HttpJobProvider {
  async function fetchDistrict(zip: string): Promise<string> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        return await deps.fetchText(districtUrl(zip));
      } catch (e) {
        lastError = e;
      }
    }
    throw lastError;
  }

  return {
    kind: 'http',
    name: 'taiwanjobs',
    async fetch(options: ProviderOptions): Promise<JobData[]> {
      const { keyword, debug } = options;
      const queue = [...deps.zipCodes];
      const jobs: JobData[] = [];
      const failedZips: string[] = [];

      async function worker(): Promise<void> {
        for (let zip = queue.shift(); zip !== undefined; zip = queue.shift()) {
          try {
            const records = parseTaiwanJobsXml(await fetchDistrict(zip));
            for (const r of records) if (matchesKeyword(r, keyword)) jobs.push(toJobData(r));
          } catch (e) {
            failedZips.push(zip);
            if (debug) console.log(`[DEBUG][taiwanjobs] 郵遞區號 ${zip} 查詢失敗: ${e instanceof Error ? e.message : e}`);
          }
          if (deps.pauseMs > 0) await sleep(deps.pauseMs);
        }
      }

      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, deps.zipCodes.length) }, worker));

      if (deps.zipCodes.length > 0 && failedZips.length === deps.zipCodes.length) {
        throw new Error(`所有 ${failedZips.length} 個行政區查詢都失敗`);
      }
      if (failedZips.length > 0) {
        console.warn(`[WARN][taiwanjobs] ${failedZips.length}/${deps.zipCodes.length} 個行政區查詢失敗，已略過`);
      }
      return jobs;
    },
  };
}

export const ProviderTaiwanJobs = createTaiwanJobsProvider({
  fetchText: fetchTextFromApi,
  zipCodes: TAIWAN_ZIP_CODES,
  pauseMs: PAUSE_MS,
});
