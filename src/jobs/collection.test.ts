import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { BaseJob } from '../providers/types';
import type { CrawlRecord, StoredJob } from './types';
import {
  JOB_RETENTION_DAYS,
  MAX_CRAWL_RECORDS,
  appendCrawlRecord,
  applyCrawlResult,
  filterJobsByKeyword,
  mergeJobs,
  pruneStaleJobs,
  summarizeKeywords,
} from './collection';

const T0 = '2026-12-01T00:00:00.000Z';
const T1 = '2026-12-02T00:00:00.000Z';
const NONE: ReadonlySet<string> = new Set();

const base = (id: string, overrides: Partial<BaseJob> = {}): BaseJob => ({
  id,
  title: `職缺 ${id}`,
  company: 'Co',
  location: '台北市',
  salary: '',
  url: `https://example.com/${id}`,
  page: 1,
  source: 'yourator',
  ...overrides,
});

const stored = (id: string, overrides: Partial<StoredJob> = {}): StoredJob => ({
  ...base(id),
  keywords: ['前端'],
  firstSeenAt: T0,
  lastSeenAt: T0,
  ...overrides,
});

const crawl = (keyword: string, at: string, overrides: Partial<CrawlRecord> = {}): CrawlRecord => ({
  at, keyword, providers: ['yourator'], pages: 1, count: 1, newCount: 1, ...overrides,
});

const daysBefore = (iso: string, days: number): string =>
  new Date(Date.parse(iso) - days * 24 * 60 * 60 * 1000).toISOString();

describe('mergeJobs', () => {
  it('新職缺帶上關鍵字與首次／最後出現時間', () => {
    const { jobs, newCount } = mergeJobs([], [base('aaaa0001')], '前端', T1);
    assert.strictEqual(newCount, 1);
    assert.deepStrictEqual(jobs[0], { ...base('aaaa0001'), keywords: ['前端'], firstSeenAt: T1, lastSeenAt: T1 });
  });

  it('既有職缺更新內容與 lastSeenAt，保留 firstSeenAt，追加新關鍵字', () => {
    const { jobs, newCount } = mergeJobs([stored('aaaa0001')], [base('aaaa0001', { salary: '月薪 50,000' })], 'Vue', T1);
    assert.strictEqual(newCount, 0);
    assert.strictEqual(jobs[0].salary, '月薪 50,000');
    assert.strictEqual(jobs[0].firstSeenAt, T0);
    assert.strictEqual(jobs[0].lastSeenAt, T1);
    assert.deepStrictEqual(jobs[0].keywords, ['前端', 'Vue']);
  });

  it('相同關鍵字（不分大小寫）不重複加入', () => {
    const { jobs } = mergeJobs([stored('aaaa0001', { keywords: ['Vue'] })], [base('aaaa0001')], 'vue', T1);
    assert.deepStrictEqual(jobs[0].keywords, ['Vue']);
  });

  it('本次沒抓到的既有職缺保留不動，排在本次結果之後', () => {
    const { jobs } = mergeJobs([stored('old00001'), stored('aaaa0001')], [base('aaaa0001'), base('new00001')], '前端', T1);
    assert.deepStrictEqual(jobs.map((j) => j.id), ['aaaa0001', 'new00001', 'old00001']);
    assert.strictEqual(jobs[2].lastSeenAt, T0);
  });

  it('本次結果內重複的 id 只計一次', () => {
    const { jobs, newCount } = mergeJobs([], [base('aaaa0001'), base('aaaa0001')], '前端', T1);
    assert.strictEqual(jobs.length, 1);
    assert.strictEqual(newCount, 1);
  });
});

describe('pruneStaleJobs', () => {
  it('移除超過保留天數沒出現的職缺', () => {
    const fresh = stored('fresh001', { lastSeenAt: daysBefore(T1, JOB_RETENTION_DAYS - 1) });
    const stale = stored('stale001', { lastSeenAt: daysBefore(T1, JOB_RETENTION_DAYS + 1) });
    assert.deepStrictEqual(pruneStaleJobs([fresh, stale], T1, JOB_RETENTION_DAYS, NONE).map((j) => j.id), ['fresh001']);
  });

  it('剛好在保留期限邊界的職缺保留', () => {
    const edge = stored('edge0001', { lastSeenAt: daysBefore(T1, JOB_RETENTION_DAYS) });
    assert.strictEqual(pruneStaleJobs([edge], T1, JOB_RETENTION_DAYS, NONE).length, 1);
  });

  it('keepIds 內的職缺（看板上的職缺）即使過期也保留', () => {
    const stale = stored('fav00001', { lastSeenAt: daysBefore(T1, 365) });
    assert.strictEqual(pruneStaleJobs([stale], T1, JOB_RETENTION_DAYS, new Set(['fav00001'])).length, 1);
  });
});

describe('filterJobsByKeyword', () => {
  const jobs = [stored('a0000001', { keywords: ['前端', 'Vue'] }), stored('b0000001', { keywords: ['後端'] })];

  it('未指定或空白關鍵字回傳全部', () => {
    assert.strictEqual(filterJobsByKeyword(jobs, undefined).length, 2);
    assert.strictEqual(filterJobsByKeyword(jobs, '  ').length, 2);
  });

  it('只回傳帶有該關鍵字的職缺，不分大小寫', () => {
    assert.deepStrictEqual(filterJobsByKeyword(jobs, 'vue').map((j) => j.id), ['a0000001']);
  });

  it('沒有符合的關鍵字回傳空陣列', () => {
    assert.deepStrictEqual(filterJobsByKeyword(jobs, 'Java'), []);
  });
});

describe('appendCrawlRecord', () => {
  it('超過上限時只保留最近的紀錄', () => {
    const history = Array.from({ length: MAX_CRAWL_RECORDS }, (_, i) => crawl(`k${i}`, T0));
    const next = appendCrawlRecord(history, crawl('latest', T1), MAX_CRAWL_RECORDS);
    assert.strictEqual(next.length, MAX_CRAWL_RECORDS);
    assert.strictEqual(next[0].keyword, 'k1');
    assert.strictEqual(next[next.length - 1].keyword, 'latest');
  });
});

describe('summarizeKeywords', () => {
  it('依關鍵字彙總爬取次數、最近時間與目前職缺數，最近的在前', () => {
    const history = [crawl('前端', T0), crawl('Vue', '2026-12-01T12:00:00.000Z'), crawl('前端', T1)];
    const jobs = [stored('a0000001', { keywords: ['前端'] }), stored('b0000001', { keywords: ['前端', 'Vue'] })];
    assert.deepStrictEqual(summarizeKeywords(history, jobs), [
      { keyword: '前端', crawlCount: 2, lastCrawledAt: T1, jobCount: 2 },
      { keyword: 'Vue', crawlCount: 1, lastCrawledAt: '2026-12-01T12:00:00.000Z', jobCount: 1 },
    ]);
  });

  it('大小寫不同視為同一關鍵字，顯示最近一次的拼法', () => {
    const summary = summarizeKeywords([crawl('react', T0), crawl('React', T1)], []);
    assert.strictEqual(summary.length, 1);
    assert.strictEqual(summary[0].keyword, 'React');
    assert.strictEqual(summary[0].crawlCount, 2);
  });

  it('沒有紀錄回傳空陣列', () => {
    assert.deepStrictEqual(summarizeKeywords([], [stored('a0000001')]), []);
  });
});

describe('applyCrawlResult', () => {
  it('合併職缺、清掉過期資料並追加爬取紀錄', () => {
    const stale = stored('stale001', { lastSeenAt: daysBefore(T1, JOB_RETENTION_DAYS + 5) });
    const next = applyCrawlResult(
      { jobs: [stale, stored('aaaa0001')], crawls: [crawl('前端', T0)] },
      [base('aaaa0001'), base('new00001')],
      { keyword: 'Vue', providers: ['yourator', 'taiwanjobs'], pages: 2 },
      T1,
      NONE
    );
    assert.deepStrictEqual(next.jobs.map((j) => j.id), ['aaaa0001', 'new00001']);
    assert.deepStrictEqual(next.record, {
      at: T1, keyword: 'Vue', providers: ['yourator', 'taiwanjobs'], pages: 2, count: 2, newCount: 1,
    });
    assert.strictEqual(next.crawls.length, 2);
    assert.deepStrictEqual(next.crawls[1], next.record);
  });

  it('爬取結果為空時仍記錄一次（count = 0）', () => {
    const next = applyCrawlResult({ jobs: [], crawls: [] }, [], { keyword: '前端', providers: ['yourator'], pages: 1 }, T1, NONE);
    assert.strictEqual(next.record.count, 0);
    assert.strictEqual(next.crawls.length, 1);
  });
});
