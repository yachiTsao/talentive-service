import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createTaiwanJobsProvider, districtUrl } from './taiwanJobs';
import { TAIWAN_ZIP_CODES } from './taiwanJobsZipCodes';

const OPTIONS = { keyword: '前端', pages: 1, delay: 700, debug: false };

function xmlFor(titles: string[]): string {
  const rows = titles.map((t, i) =>
    `<Data><OCCU_DESC（職務名稱）><![CDATA[${t}]]></OCCU_DESC（職務名稱）>` +
    `<URL_QUERY（職缺資料URL）><![CDATA[https://job.taiwanjobs.gov.tw/x?HIRE_ID=${t}-${i}]]></URL_QUERY（職缺資料URL）></Data>`
  );
  return `<?xml version='1.0' ?><DataList>${rows.join('')}</DataList>`;
}

const zipOf = (url: string): string => new URL(url).searchParams.get('zipno') ?? '';

describe('districtUrl', () => {
  it('查詢資訊類職缺（jobno=08）並帶入郵遞區號與上限', () => {
    const url = new URL(districtUrl('300'));
    assert.strictEqual(url.searchParams.get('jobno'), '08');
    assert.strictEqual(url.searchParams.get('zipno'), '300');
    assert.strictEqual(url.searchParams.get('count'), '1000');
  });
});

describe('TAIWAN_ZIP_CODES', () => {
  it('皆為 3 碼且不重複', () => {
    assert.ok(TAIWAN_ZIP_CODES.length > 300);
    assert.ok(TAIWAN_ZIP_CODES.every((z) => /^\d{3}$/.test(z)));
    assert.strictEqual(new Set(TAIWAN_ZIP_CODES).size, TAIWAN_ZIP_CODES.length);
  });
});

describe('createTaiwanJobsProvider', () => {
  it('逐區查詢並以關鍵字過濾，來源標記為 taiwanjobs', async () => {
    const pages: Record<string, string[]> = {
      '100': ['前端工程師', '會計'],
      '300': ['資深前端工程師'],
    };
    const queried: string[] = [];
    const provider = createTaiwanJobsProvider({
      zipCodes: ['100', '300'],
      pauseMs: 0,
      fetchText: async (url) => {
        queried.push(zipOf(url));
        return xmlFor(pages[zipOf(url)] ?? []);
      },
    });

    const jobs = await provider.fetch(OPTIONS);

    assert.strictEqual(provider.kind, 'http');
    assert.deepStrictEqual(queried.sort(), ['100', '300']);
    assert.deepStrictEqual(jobs.map((j) => j.title).sort(), ['前端工程師', '資深前端工程師']);
    assert.ok(jobs.every((j) => j.source === 'taiwanjobs'));
  });

  it('單一區暫時失敗會重試', async () => {
    let calls = 0;
    const provider = createTaiwanJobsProvider({
      zipCodes: ['100'],
      pauseMs: 0,
      fetchText: async () => {
        calls++;
        if (calls < 3) throw new Error('ECONNRESET');
        return xmlFor(['前端工程師']);
      },
    });

    const jobs = await provider.fetch(OPTIONS);
    assert.strictEqual(calls, 3);
    assert.strictEqual(jobs.length, 1);
  });

  it('部分區域持續失敗時略過，其餘結果照常回傳', async () => {
    const provider = createTaiwanJobsProvider({
      zipCodes: ['100', '300'],
      pauseMs: 0,
      fetchText: async (url) => {
        if (zipOf(url) === '100') throw new Error('HTTP 503');
        return xmlFor(['前端工程師']);
      },
    });

    const jobs = await provider.fetch(OPTIONS);
    assert.deepStrictEqual(jobs.map((j) => j.title), ['前端工程師']);
  });

  it('所有區域都失敗時拋出錯誤，讓 crawler 記錄 provider 失敗', async () => {
    const provider = createTaiwanJobsProvider({
      zipCodes: ['100', '300'],
      pauseMs: 0,
      fetchText: async () => {
        throw new Error('network down');
      },
    });

    await assert.rejects(() => provider.fetch(OPTIONS), /所有 2 個行政區查詢都失敗/);
  });
});
