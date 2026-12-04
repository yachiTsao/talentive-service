import type { JobData } from './types';

// 台灣就業通開放資料（https://data.gov.tw/dataset/44062）回傳 XML，
// 每筆 <Data> 內的欄位標籤形如 <OCCU_DESC（職務名稱）><![CDATA[...]]></OCCU_DESC（職務名稱）>。
// 只取本系統用得到的欄位。
export interface TaiwanJobsRecord {
  title: string;       // OCCU_DESC 職務名稱
  company: string;     // COMPNAME 公司名稱
  location: string;    // CITYNAME 工作地點
  category: string;    // CJOB_NAME2 職務小類別名稱
  detail: string;      // JOB_DETAIL 工作內容
  salaryType: string;  // SALARYCD 核薪方式（月薪 / 時薪 / 依學經歷…）
  salaryMin: string;   // NT_L 薪資範圍下限（非數字時為 "-"）
  salaryMax: string;   // NT_U 薪資範圍上限
  updatedOn: string;   // TRANDATE 職缺更新日期 YYYYMMDD
  url: string;         // URL_QUERY 職缺資料 URL
}

const FIELD_PATTERN = /<([A-Z0-9_]+)（[^）]*）>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([^<]*))<\/\1（[^）]*）>/g;
const RECORD_PATTERN = /<Data>([\s\S]*?)<\/Data>/g;

function decodeEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

/** 解析 API 回傳的 XML；缺少職稱或連結的資料視為無效並略過。 */
export function parseTaiwanJobsXml(xml: string): TaiwanJobsRecord[] {
  const records: TaiwanJobsRecord[] = [];
  for (const block of xml.matchAll(RECORD_PATTERN)) {
    const fields = new Map<string, string>();
    for (const f of block[1].matchAll(FIELD_PATTERN)) {
      const raw = f[2] !== undefined ? f[2] : decodeEntities(f[3] ?? '');
      fields.set(f[1], raw.trim());
    }
    const get = (tag: string): string => fields.get(tag) ?? '';
    const record: TaiwanJobsRecord = {
      title: get('OCCU_DESC'),
      company: get('COMPNAME'),
      location: get('CITYNAME'),
      category: get('CJOB_NAME2'),
      detail: get('JOB_DETAIL'),
      salaryType: get('SALARYCD'),
      salaryMin: get('NT_L'),
      salaryMax: get('NT_U'),
      updatedOn: get('TRANDATE'),
      url: get('URL_QUERY'),
    };
    if (record.title && record.url) records.push(record);
  }
  return records;
}

const formatAmount = (value: string): string => Number(value).toLocaleString('en-US');
const isAmount = (value: string): boolean => /^\d+$/.test(value) && Number(value) > 0;

/** 組合薪資字串：「月薪 35,000~48,000」、「月薪 40,000 以上」，沒有數字時回傳核薪方式本身。 */
export function formatTaiwanJobsSalary(record: Pick<TaiwanJobsRecord, 'salaryType' | 'salaryMin' | 'salaryMax'>): string {
  const { salaryType, salaryMin, salaryMax } = record;
  if (isAmount(salaryMin) && isAmount(salaryMax)) {
    return `${salaryType} ${formatAmount(salaryMin)}~${formatAmount(salaryMax)}`.trim();
  }
  if (isAmount(salaryMin)) return `${salaryType} ${formatAmount(salaryMin)} 以上`.trim();
  return salaryType;
}

/** YYYYMMDD → YYYY/MM/DD；格式不符時回傳空字串。 */
export function formatTaiwanJobsDate(yyyymmdd: string): string {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(yyyymmdd);
  return m ? `${m[1]}/${m[2]}/${m[3]}` : '';
}

/**
 * API 不支援關鍵字查詢，改在本地比對：關鍵字以空白切成多個詞，
 * 每個詞都要出現在職稱、職務類別或工作內容之一（不分大小寫）。
 */
export function matchesKeyword(record: Pick<TaiwanJobsRecord, 'title' | 'category' | 'detail'>, keyword: string): boolean {
  const terms = keyword.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const haystack = `${record.title}\n${record.category}\n${record.detail}`.toLowerCase();
  return terms.every((term) => haystack.includes(term));
}

export function toJobData(record: TaiwanJobsRecord): JobData {
  return {
    title: record.title,
    company: record.company,
    location: record.location,
    salary: formatTaiwanJobsSalary(record),
    date: formatTaiwanJobsDate(record.updatedOn),
    url: record.url,
    page: 1,
    source: 'taiwanjobs',
  };
}
