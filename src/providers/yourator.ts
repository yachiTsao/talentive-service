import fs from 'fs';
import { Page } from 'playwright';
import { BrowserJobProvider, JobData, ProviderOptions } from './types';
import { sleep } from '../utils/sleep';
import { parseYouratorCard } from './youratorParser';

// Yourator Provider (新版): 不直接呼叫 API。流程: 首頁 -> 搜尋輸入 -> 送出 -> 擷取結果 -> 多頁以 URL 導航。
export const ProviderYourator: BrowserJobProvider = {
  kind: 'browser',
  name: 'yourator',
  async fetch(page: Page, options: ProviderOptions): Promise<JobData[]> {
    const { keyword, pages, delay, debug } = options;
    const results: JobData[] = [];

    async function dump(tag: string) {
      if (!debug) return;
      try {
        const html = await page.content();
        fs.writeFileSync(`debug-yourator-${tag}.html`, html, 'utf-8');
        console.log(`[DEBUG][yourator] 輸出 debug-yourator-${tag}.html`);
      } catch {}
    }

    // 1) 開啟首頁並輸入關鍵字 (只需第一次)。
    try {
      if (debug) console.log('[DEBUG][yourator] 打開首頁 https://www.yourator.co/');
      await page.goto('https://www.yourator.co/', { waitUntil: 'domcontentloaded', timeout: 60_000 });
      // 嘗試尋找首頁搜尋欄位 (觀察常見 selector)。
      // 若無法定位，直接 fallback 導航到 jobs?term=
      const searchSelectorCandidates = [
        'input[name="term"]',
        'input#search-term',
        'form[action="/jobs"] input[type="text"]',
        'form[action="/jobs"] input[name="keyword"]'
      ];
      let foundSelector: string | null = null;
      for (const sel of searchSelectorCandidates) {
        const el = await page.$(sel);
        if (el) { foundSelector = sel; break; }
      }
      if (foundSelector) {
        if (debug) console.log(`[DEBUG][yourator] 使用搜尋框 selector=${foundSelector}`);
        await page.fill(foundSelector, keyword);
        // 嘗試 Enter 或提交 form
        await page.keyboard.press('Enter');
        // 等待導向 jobs 結果頁
        await page.waitForURL(/\/jobs/, { timeout: 15_000 }).catch(()=>{});
      } else {
        if (debug) console.log('[DEBUG][yourator] 未找到搜尋框，直接導向搜尋結果頁');
        await page.goto(`https://www.yourator.co/jobs?sort=most_related&term[]=${encodeURIComponent(keyword)}`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
      }
    } catch (e) {
      if (debug) console.log('[DEBUG][yourator] 首頁搜尋流程失敗，改直接導向結果頁', e);
      await page.goto(`https://www.yourator.co/jobs?sort=most_related&term[]=${encodeURIComponent(keyword)}`, { waitUntil: 'domcontentloaded', timeout: 60_000 }).catch(()=>{});
    }

    // 2) 迭代頁面: 使用 ?term=keyword&page=N，不進行 API request，只靠 HTML/JS 渲染結果。
    for (let p = 1; p <= pages; p++) {
      try {
        if (p > 1) {
          const url = `https://www.yourator.co/jobs?sort=most_related&term[]=${encodeURIComponent(keyword)}&page=${p}`;
          if (debug) console.log(`[DEBUG][yourator] 導航到第 ${p} 頁 -> ${url}`);
          await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
        }

        // 等待 networkidle(若有) + lazy load 滾動
        try { await page.waitForLoadState('networkidle', { timeout: 10_000 }); } catch {}

        let lastCount = 0;
        for (let i = 0; i < 6; i++) {
          const sel = '#normal-jobs a[href^="/companies/"][href*="/jobs/"], #scroll-monitored-jobs a[href^="/companies/"][href*="/jobs/"]';
          const count = await page.$$eval(sel, els => els.length).catch(()=>0);
          if (count > lastCount) {
            lastCount = count;
          } else {
            break; // 沒再增加
          }
          await page.evaluate(() => window.scrollBy(0, document.body.scrollHeight));
          await page.waitForTimeout(800);
        }
        await page.waitForSelector('#normal-jobs a[href^="/companies/"][href*="/jobs/"], #scroll-monitored-jobs a[href^="/companies/"][href*="/jobs/"]', { timeout: 8000 }).catch(()=>{});

        const cards = await page.$$eval(
          '#normal-jobs a[href^="/companies/"][href*="/jobs/"], #scroll-monitored-jobs a[href^="/companies/"][href*="/jobs/"]',
          (anchors) => anchors.map(a => ({
            href: a.getAttribute('href') || '',
            lines: (a as HTMLElement).innerText.split('\n').map(t => t.trim()).filter(Boolean),
          }))
        );
        const pageJobs: JobData[] = [];
        for (const card of cards) {
          const fields = parseYouratorCard(card.lines);
          if (fields === null || !fields.title || !card.href) continue;
          const url = card.href.startsWith('http') ? card.href : 'https://www.yourator.co' + card.href;
          pageJobs.push({ ...fields, date: '', url, page: p, source: 'yourator' });
        }
        if (debug) console.log(`[DEBUG][yourator] 第 ${p} 頁擷取 ${pageJobs.length} 筆`);
        if (pageJobs.length === 0) {
          await dump(`p${p}-empty`);
          break;
        }
        results.push(...pageJobs);
        if (p < pages) await sleep(delay);
      } catch (e: any) {
        if (debug) {
          console.log(`[DEBUG][yourator] 第 ${p} 頁錯誤:`, e?.message || e);
          await dump(`p${p}-error`);
        }
        break;
      }
    }

    return results;
  }
};