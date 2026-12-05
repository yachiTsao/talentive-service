import type { BaseJob } from '../providers/types';
import type { CrawlRecord, KeywordSummary, StoredJob } from './types';

// 職缺集合與爬取紀錄的純函式；不碰檔案系統，方便單元測試。

export const JOB_RETENTION_DAYS = 30;
export const MAX_CRAWL_RECORDS = 200;

const sameKeyword = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

function withKeyword(keywords: string[], keyword: string): string[] {
  return keywords.some((k) => sameKeyword(k, keyword)) ? keywords : [...keywords, keyword];
}

/**
 * 把本次爬取結果合併進既有集合：
 * - 已存在的職缺更新為最新內容、補上關鍵字、刷新 lastSeenAt，保留 firstSeenAt。
 * - 新職缺以 now 作為 firstSeenAt / lastSeenAt。
 * 回傳順序：本次抓到的在前（依爬取順序），其餘維持原順序。
 */
export function mergeJobs(
  existing: StoredJob[],
  incoming: BaseJob[],
  keyword: string,
  now: string
): { jobs: StoredJob[]; newCount: number } {
  const byId = new Map(existing.map((j) => [j.id, j]));
  const touched = new Set<string>();
  const fresh: StoredJob[] = [];
  let newCount = 0;

  for (const job of incoming) {
    if (touched.has(job.id)) continue;
    touched.add(job.id);
    const prev = byId.get(job.id);
    if (prev) {
      fresh.push({ ...job, keywords: withKeyword(prev.keywords, keyword), firstSeenAt: prev.firstSeenAt, lastSeenAt: now });
    } else {
      newCount++;
      fresh.push({ ...job, keywords: [keyword], firstSeenAt: now, lastSeenAt: now });
    }
  }

  return { jobs: [...fresh, ...existing.filter((j) => !touched.has(j.id))], newCount };
}

/** 移除超過 retentionDays 沒再出現的職缺；keepIds（例如看板上的職缺）一律保留。 */
export function pruneStaleJobs(
  jobs: StoredJob[],
  now: string,
  retentionDays: number,
  keepIds: ReadonlySet<string>
): StoredJob[] {
  const cutoff = Date.parse(now) - retentionDays * 24 * 60 * 60 * 1000;
  return jobs.filter((j) => keepIds.has(j.id) || Date.parse(j.lastSeenAt) >= cutoff);
}

/** keyword 為空時回傳全部；否則回傳帶有該關鍵字的職缺（不分大小寫）。 */
export function filterJobsByKeyword(jobs: StoredJob[], keyword: string | undefined): StoredJob[] {
  const target = keyword?.trim();
  if (!target) return jobs;
  return jobs.filter((j) => j.keywords.some((k) => sameKeyword(k, target)));
}

/** 加入一筆紀錄並只保留最近 max 筆（舊的在前）。 */
export function appendCrawlRecord(history: CrawlRecord[], record: CrawlRecord, max: number): CrawlRecord[] {
  return [...history, record].slice(-max);
}

/**
 * 把一次爬取結果套用到目前狀態：合併職缺、清掉過期職缺（keepIds 保留）、追加爬取紀錄。
 * 純函式；讀寫檔案由呼叫端負責。
 */
export function applyCrawlResult(
  state: { jobs: StoredJob[]; crawls: CrawlRecord[] },
  result: BaseJob[],
  crawl: { keyword: string; providers: string[]; pages: number },
  now: string,
  keepIds: ReadonlySet<string>
): { jobs: StoredJob[]; crawls: CrawlRecord[]; record: CrawlRecord } {
  const merged = mergeJobs(state.jobs, result, crawl.keyword, now);
  const record: CrawlRecord = { at: now, ...crawl, count: result.length, newCount: merged.newCount };
  return {
    jobs: pruneStaleJobs(merged.jobs, now, JOB_RETENTION_DAYS, keepIds),
    crawls: appendCrawlRecord(state.crawls, record, MAX_CRAWL_RECORDS),
    record,
  };
}

/** 依關鍵字彙總爬取紀錄，最近爬過的在前；顯示的拼法取最近一次。 */
export function summarizeKeywords(history: CrawlRecord[], jobs: StoredJob[]): KeywordSummary[] {
  const byKey = new Map<string, { keyword: string; crawlCount: number; lastCrawledAt: string }>();
  for (const record of history) {
    const key = record.keyword.toLowerCase();
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, { keyword: record.keyword, crawlCount: 1, lastCrawledAt: record.at });
    } else {
      prev.crawlCount++;
      if (record.at >= prev.lastCrawledAt) {
        prev.lastCrawledAt = record.at;
        prev.keyword = record.keyword;
      }
    }
  }
  return [...byKey.values()]
    .map((s) => ({ ...s, jobCount: filterJobsByKeyword(jobs, s.keyword).length }))
    .sort((a, b) => b.lastCrawledAt.localeCompare(a.lastCrawledAt));
}
