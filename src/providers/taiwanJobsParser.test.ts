import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatTaiwanJobsDate,
  formatTaiwanJobsSalary,
  matchesKeyword,
  parseTaiwanJobsXml,
  toJobData,
  type TaiwanJobsRecord,
} from './taiwanJobsParser';

// 與 API 實際回傳相同的欄位格式（標籤含全形括號說明、值包在 CDATA）
function dataBlock(fields: Record<string, string>): string {
  const labels: Record<string, string> = {
    OCCU_DESC: '職務名稱', COMPNAME: '公司名稱', CITYNAME: '工作地點', CJOB_NAME2: '職務小類別名稱',
    JOB_DETAIL: '工作內容', SALARYCD: '核薪方式', NT_L: '薪資範圍下限', NT_U: '薪資範圍上限',
    TRANDATE: '職缺更新日期', URL_QUERY: '職缺資料URL',
  };
  const inner = Object.entries(fields)
    .map(([tag, value]) => `<${tag}（${labels[tag] ?? tag}）><![CDATA[${value}]]></${tag}（${labels[tag] ?? tag}）>`)
    .join('\n');
  return `<Data>\n${inner}\n</Data>`;
}

const FULL = {
  OCCU_DESC: '前端網頁開發工程師',
  COMPNAME: '範例資訊股份有限公司',
  CITYNAME: '台北市內湖區',
  CJOB_NAME2: '網路軟體程式設計師',
  JOB_DETAIL: '使用 Vue 開發後台系統',
  SALARYCD: '月薪',
  NT_L: '45000',
  NT_U: '60000',
  TRANDATE: '20261201',
  URL_QUERY: 'https://job.taiwanjobs.gov.tw/Internet/jobwanted/JobDetail.aspx?EMPLOYER_ID=1&HIRE_ID=2',
};

const record = (overrides: Partial<TaiwanJobsRecord> = {}): TaiwanJobsRecord => ({
  title: '前端網頁開發工程師',
  company: '範例資訊股份有限公司',
  location: '台北市內湖區',
  category: '網路軟體程式設計師',
  detail: '使用 Vue 開發後台系統',
  salaryType: '月薪',
  salaryMin: '45000',
  salaryMax: '60000',
  updatedOn: '20261201',
  url: 'https://job.taiwanjobs.gov.tw/x?HIRE_ID=2',
  ...overrides,
});

describe('parseTaiwanJobsXml', () => {
  it('解析每筆 <Data> 的欄位', () => {
    const xml = `<?xml version='1.0' ?><DataList>\n${dataBlock(FULL)}\n${dataBlock({ ...FULL, OCCU_DESC: '後端工程師' })}\n</DataList>`;
    const rows = parseTaiwanJobsXml(xml);
    assert.strictEqual(rows.length, 2);
    assert.deepStrictEqual(rows[0], {
      title: '前端網頁開發工程師',
      company: '範例資訊股份有限公司',
      location: '台北市內湖區',
      category: '網路軟體程式設計師',
      detail: '使用 Vue 開發後台系統',
      salaryType: '月薪',
      salaryMin: '45000',
      salaryMax: '60000',
      updatedOn: '20261201',
      url: FULL.URL_QUERY,
    });
    assert.strictEqual(rows[1].title, '後端工程師');
  });

  it('非 CDATA 的值會解碼 XML 實體', () => {
    const xml = `<DataList><Data><OCCU_DESC（職務名稱）>R&amp;D 工程師</OCCU_DESC（職務名稱）><URL_QUERY（職缺資料URL）>https://a.tw/?a=1&amp;b=2</URL_QUERY（職缺資料URL）></Data></DataList>`;
    const [row] = parseTaiwanJobsXml(xml);
    assert.strictEqual(row.title, 'R&D 工程師');
    assert.strictEqual(row.url, 'https://a.tw/?a=1&b=2');
  });

  it('略過缺少職稱或連結的資料', () => {
    const xml = `<DataList>${dataBlock({ ...FULL, OCCU_DESC: '' })}${dataBlock({ ...FULL, URL_QUERY: '' })}${dataBlock(FULL)}</DataList>`;
    assert.strictEqual(parseTaiwanJobsXml(xml).length, 1);
  });

  it('空清單或非預期內容回傳空陣列', () => {
    assert.deepStrictEqual(parseTaiwanJobsXml("<?xml version='1.0' ?><DataList>\n</DataList>"), []);
    assert.deepStrictEqual(parseTaiwanJobsXml('<html>error</html>'), []);
  });
});

describe('formatTaiwanJobsSalary', () => {
  it('上下限都有數字：月薪 45,000~60,000', () => {
    assert.strictEqual(formatTaiwanJobsSalary(record()), '月薪 45,000~60,000');
  });

  it('只有下限：月薪 40,000 以上', () => {
    assert.strictEqual(formatTaiwanJobsSalary(record({ salaryMin: '40000', salaryMax: '-' })), '月薪 40,000 以上');
  });

  it('沒有數字時回傳核薪方式本身', () => {
    const type = '依學經歷、證照核薪(每月經常性薪資達4萬元以上)';
    assert.strictEqual(formatTaiwanJobsSalary(record({ salaryType: type, salaryMin: '-', salaryMax: '-' })), type);
  });

  it('下限為 0 視為沒有數字', () => {
    assert.strictEqual(formatTaiwanJobsSalary(record({ salaryMin: '0', salaryMax: '0' })), '月薪');
  });
});

describe('formatTaiwanJobsDate', () => {
  it('YYYYMMDD 轉成 YYYY/MM/DD', () => {
    assert.strictEqual(formatTaiwanJobsDate('20261016'), '2026/10/16');
  });

  it('格式不符回傳空字串', () => {
    assert.strictEqual(formatTaiwanJobsDate(''), '');
    assert.strictEqual(formatTaiwanJobsDate('2026-10-16'), '');
    assert.strictEqual(formatTaiwanJobsDate('額滿為止'), '');
  });
});

describe('matchesKeyword', () => {
  it('比對職稱、職務類別、工作內容，不分大小寫', () => {
    assert.ok(matchesKeyword(record(), '前端'));
    assert.ok(matchesKeyword(record(), 'vue'));
    assert.ok(matchesKeyword(record(), '程式設計師'));
  });

  it('多個詞以空白分隔時須全部符合', () => {
    assert.ok(matchesKeyword(record(), '前端 vue'));
    assert.ok(!matchesKeyword(record(), '前端 react'));
  });

  it('關鍵字不符合時回傳 false', () => {
    assert.ok(!matchesKeyword(record(), '會計'));
  });

  it('空白關鍵字視為不篩選', () => {
    assert.ok(matchesKeyword(record(), '   '));
  });
});

describe('toJobData', () => {
  it('轉成系統共用的 JobData 格式', () => {
    assert.deepStrictEqual(toJobData(record()), {
      title: '前端網頁開發工程師',
      company: '範例資訊股份有限公司',
      location: '台北市內湖區',
      salary: '月薪 45,000~60,000',
      date: '2026/12/01',
      url: 'https://job.taiwanjobs.gov.tw/x?HIRE_ID=2',
      page: 1,
      source: 'taiwanjobs',
    });
  });
});
