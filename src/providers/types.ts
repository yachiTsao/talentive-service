import type { Page } from 'playwright';

export interface BaseJob {
  id: string; // SHA-256(url) 前 8 碼十六進位
  title: string;
  company: string;
  location: string;
  salary: string;
  date?: string;
  url: string;
  page: number;
  source: string; // 來源站點標識
}

// Provider 回傳的原始資料，id 由 crawler 層統一注入
export type JobData = Omit<BaseJob, 'id'>;

export interface ProviderOptions {
  keyword: string;
  pages: number;
  delay: number; // 毫秒
  debug?: boolean; // debug 模式
}

// 需要瀏覽器頁面的 provider（模擬使用者瀏覽、解析 DOM）
export interface BrowserJobProvider {
  kind: 'browser';
  name: string;
  fetch(page: Page, options: ProviderOptions): Promise<JobData[]>;
}

// 直接呼叫公開 HTTP API 的 provider，不需要啟動瀏覽器
export interface HttpJobProvider {
  kind: 'http';
  name: string;
  fetch(options: ProviderOptions): Promise<JobData[]>;
}

export type JobProvider = BrowserJobProvider | HttpJobProvider;
