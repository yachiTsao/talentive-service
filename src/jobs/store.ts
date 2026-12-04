import fs from 'fs';
import path from 'path';
import { normalizeCrawlRecords, normalizeStoredJobs } from './normalize';
import type { CrawlRecord, StoredJob } from './types';

// 職缺集合與爬取紀錄的檔案存取。路徑由環境變數決定，用戶端無法覆寫。

export function jobsPath(): string {
  return process.env.OUTPUT ?? '/app/data/jobs.json';
}

export function crawlsPath(): string {
  return path.join(path.dirname(jobsPath()), 'crawls.json');
}

function writeAtomic(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmp, filePath);
}

const isMissingFile = (e: unknown): boolean =>
  e instanceof Error && 'code' in e && e.code === 'ENOENT';

/** 讀取職缺集合；檔案不存在回傳 []，JSON 損毀則拋出（避免覆寫掉可救回的資料）。 */
export function loadJobs(): StoredJob[] {
  const p = jobsPath();
  let text: string;
  let mtime: string;
  try {
    text = fs.readFileSync(p, 'utf-8');
    mtime = fs.statSync(p).mtime.toISOString();
  } catch (e) {
    if (isMissingFile(e)) return [];
    throw e;
  }
  return normalizeStoredJobs(JSON.parse(text), mtime);
}

export function saveJobs(jobs: StoredJob[]): void {
  writeAtomic(jobsPath(), jobs);
}

/** 讀取爬取紀錄；檔案不存在或損毀時回傳 []（紀錄遺失不影響職缺資料）。 */
export function loadCrawls(): CrawlRecord[] {
  try {
    return normalizeCrawlRecords(JSON.parse(fs.readFileSync(crawlsPath(), 'utf-8')));
  } catch (e) {
    if (!isMissingFile(e)) console.warn('[crawls] 讀取失敗，視為無紀錄:', e instanceof Error ? e.message : e);
    return [];
  }
}

export function saveCrawls(records: CrawlRecord[]): void {
  writeAtomic(crawlsPath(), records);
}
