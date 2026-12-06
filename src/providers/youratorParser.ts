import type { JobData } from './types';

export type YouratorCardFields = Pick<JobData, 'title' | 'company' | 'location' | 'salary'>;

// 卡片 innerText 的固定行序：職稱、公司、地點、更新時間、薪資、標籤…、按鈕。
// 依位置取欄位；用關鍵字猜會把含「市」「區」「台中」的職稱誤認成地點。
const TITLE_INDEX = 0;
const COMPANY_INDEX = 1;
const LOCATION_INDEX = 2;
const FIELDS_AFTER_LOCATION = LOCATION_INDEX + 1;
const SALARY_PATTERN = /(NT\$|USD|面議|薪)/;

/** 解析一張卡片已去掉空白行的文字；行數不足以判斷欄位時回傳 null */
export function parseYouratorCard(lines: readonly string[]): YouratorCardFields | null {
  if (lines.length < FIELDS_AFTER_LOCATION) return null;
  return {
    title: lines[TITLE_INDEX],
    company: lines[COMPANY_INDEX],
    location: lines[LOCATION_INDEX],
    salary: lines.slice(FIELDS_AFTER_LOCATION).find((line) => SALARY_PATTERN.test(line)) ?? '',
  };
}
