import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { crawlsPath, loadCrawls, loadJobs, saveCrawls, saveJobs } from './store';
import type { CrawlRecord, StoredJob } from './types';

let tmpDir: string;

const job: StoredJob = {
  id: 'a3f9c021',
  title: '前端工程師',
  company: '範例公司',
  location: '台北市',
  salary: '面議',
  url: 'https://www.yourator.co/companies/example/jobs/1',
  page: 1,
  source: 'yourator',
  keywords: ['前端'],
  firstSeenAt: '2026-12-01T00:00:00.000Z',
  lastSeenAt: '2026-12-02T00:00:00.000Z',
};

const record: CrawlRecord = {
  at: '2026-12-02T00:00:00.000Z', keyword: '前端', providers: ['yourator'], pages: 1, count: 1, newCount: 1,
};

describe('jobs store', () => {
  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jobs-store-'));
    process.env.OUTPUT = path.join(tmpDir, 'data', 'jobs.json');
  });

  afterEach(() => {
    delete process.env.OUTPUT;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('crawls.json 與 jobs.json 在同一目錄', () => {
    assert.strictEqual(crawlsPath(), path.join(tmpDir, 'data', 'crawls.json'));
  });

  it('jobs.json 不存在時回傳 []', () => {
    assert.deepStrictEqual(loadJobs(), []);
  });

  it('saveJobs 後可原樣讀回（自動建立目錄、不留暫存檔）', () => {
    saveJobs([job]);
    assert.deepStrictEqual(loadJobs(), [job]);
    assert.ok(!fs.existsSync(`${process.env.OUTPUT}.tmp`));
  });

  it('jobs.json 損毀時拋出例外，避免之後覆寫掉資料', () => {
    fs.mkdirSync(path.dirname(process.env.OUTPUT!), { recursive: true });
    fs.writeFileSync(process.env.OUTPUT!, '{ bad json', 'utf-8');
    assert.throws(() => loadJobs());
  });

  it('crawls.json 不存在或損毀時回傳 []', () => {
    assert.deepStrictEqual(loadCrawls(), []);
    fs.mkdirSync(path.dirname(crawlsPath()), { recursive: true });
    fs.writeFileSync(crawlsPath(), 'not json', 'utf-8');
    assert.deepStrictEqual(loadCrawls(), []);
  });

  it('saveCrawls 後可原樣讀回', () => {
    saveCrawls([record]);
    assert.deepStrictEqual(loadCrawls(), [record]);
  });
});
