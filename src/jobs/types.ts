import type { BaseJob } from '../providers/types';

// 累積儲存的職缺：同一職缺（同 id）在多次爬取間合併，記錄是哪些關鍵字找到它、何時首次／最後看到。
export interface StoredJob extends BaseJob {
  keywords: string[];
  firstSeenAt: string; // ISO 8601 UTC
  lastSeenAt: string;  // ISO 8601 UTC
}

// 一次爬取的紀錄
export interface CrawlRecord {
  at: string; // ISO 8601 UTC，爬取完成時間
  keyword: string;
  providers: string[];
  pages: number;
  count: number;    // 本次抓到的職缺數
  newCount: number; // 其中第一次出現的職缺數
}

// 依關鍵字彙總，供前端列出歷史關鍵字
export interface KeywordSummary {
  keyword: string;
  jobCount: number;      // 目前資料中帶有此關鍵字的職缺數
  crawlCount: number;    // 爬過幾次
  lastCrawledAt: string; // 最近一次爬取時間
}
