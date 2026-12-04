import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateId } from '../utils/id';
import { normalizeCrawlRecords, normalizeStoredJobs } from './normalize';

const FALLBACK = '2026-11-30T00:00:00.000Z';

describe('normalizeStoredJobs', () => {
  it('舊版格式（無 id / keywords / 時間）補齊欄位', () => {
    const url = 'https://www.yourator.co/companies/a/jobs/1';
    const [job] = normalizeStoredJobs(
      [{ title: '前端', company: 'A', location: '台北市', salary: '', url, page: 2, source: 'yourator' }],
      FALLBACK
    );
    assert.deepStrictEqual(job, {
      id: generateId(url),
      title: '前端',
      company: 'A',
      location: '台北市',
      salary: '',
      url,
      page: 2,
      source: 'yourator',
      keywords: [],
      firstSeenAt: FALLBACK,
      lastSeenAt: FALLBACK,
    });
  });

  it('新版格式原樣保留', () => {
    const job = {
      id: 'a3f9c021', title: 'T', company: 'C', location: 'L', salary: 'S', date: '2026/12/01',
      url: 'https://x.tw/1', page: 1, source: 'taiwanjobs', keywords: ['前端', 'Vue'],
      firstSeenAt: '2026-12-01T00:00:00.000Z', lastSeenAt: '2026-12-02T00:00:00.000Z',
    };
    assert.deepStrictEqual(normalizeStoredJobs([job], FALLBACK), [job]);
  });

  it('略過缺少 url 或不是物件的項目', () => {
    assert.deepStrictEqual(normalizeStoredJobs([{ title: 'no url' }, null, 'text', 42], FALLBACK), []);
  });

  it('keywords 內非字串的值被濾掉', () => {
    const [job] = normalizeStoredJobs([{ url: 'https://x.tw/1', keywords: ['前端', 1, null] }], FALLBACK);
    assert.deepStrictEqual(job.keywords, ['前端']);
  });

  it('最外層不是陣列時拋出例外', () => {
    assert.throws(() => normalizeStoredJobs({ jobs: [] }, FALLBACK), /預期為陣列/);
  });
});

describe('normalizeCrawlRecords', () => {
  it('保留完整紀錄並補齊缺少的數值欄位', () => {
    assert.deepStrictEqual(normalizeCrawlRecords([{ at: '2026-12-01T00:00:00.000Z', keyword: '前端' }]), [
      { at: '2026-12-01T00:00:00.000Z', keyword: '前端', providers: [], pages: 1, count: 0, newCount: 0 },
    ]);
  });

  it('略過缺少 at 或 keyword 的紀錄', () => {
    assert.deepStrictEqual(normalizeCrawlRecords([{ keyword: '前端' }, { at: '2026-12-01T00:00:00.000Z' }]), []);
  });

  it('不是陣列時回傳 []', () => {
    assert.deepStrictEqual(normalizeCrawlRecords({ at: 'x' }), []);
  });
});
