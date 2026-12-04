import { generateId } from '../utils/id';
import type { CrawlRecord, StoredJob } from './types';

// 把磁碟上讀到的 JSON（型別未知，可能是舊版格式）整理成 StoredJob / CrawlRecord。
// 舊版 jobs.json 沒有 id / keywords / firstSeenAt / lastSeenAt，這裡補齊。

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const strArray = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

export function normalizeStoredJobs(raw: unknown, fallbackAt: string): StoredJob[] {
  if (!Array.isArray(raw)) throw new Error('jobs.json 格式錯誤：預期為陣列');
  const jobs: StoredJob[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const url = str(item.url);
    if (!url) {
      console.warn(`[jobs] 略過缺少 url 的職缺: ${JSON.stringify(item).slice(0, 120)}`);
      continue;
    }
    const date = str(item.date);
    jobs.push({
      id: str(item.id) || generateId(url),
      title: str(item.title),
      company: str(item.company),
      location: str(item.location),
      salary: str(item.salary),
      ...(date ? { date } : {}),
      url,
      page: typeof item.page === 'number' ? item.page : 1,
      source: str(item.source),
      keywords: strArray(item.keywords),
      firstSeenAt: str(item.firstSeenAt) || fallbackAt,
      lastSeenAt: str(item.lastSeenAt) || fallbackAt,
    });
  }
  return jobs;
}

export function normalizeCrawlRecords(raw: unknown): CrawlRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isRecord).flatMap((r): CrawlRecord[] => {
    const at = str(r.at);
    const keyword = str(r.keyword);
    if (!at || !keyword) return [];
    return [{
      at,
      keyword,
      providers: strArray(r.providers),
      pages: typeof r.pages === 'number' ? r.pages : 1,
      count: typeof r.count === 'number' ? r.count : 0,
      newCount: typeof r.newCount === 'number' ? r.newCount : 0,
    }];
  });
}
