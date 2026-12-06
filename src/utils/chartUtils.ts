import type { BaseJob } from "../providers/types";
import { KNOWN_PROVIDERS, PROVIDER_NAMES, type ProviderName } from "../providers/names";

// ── 技術標籤關鍵字清單 ──────────────────────────────────────
const TECH_KEYWORDS = [
  "Vue",
  "React",
  "Angular",
  "TypeScript",
  "JavaScript",
  "Next.js",
  "Nuxt",
  "Svelte",
  "Node.js",
  "Vite",
];

// ── 型別定義 ─────────────────────────────────────────────────
export interface PlatformStat {
  platform: ProviderName;
  count: number;
}

export interface TagStat {
  tag: string;
  count: number;
}

export interface LocationStat {
  location: string;
  count: number;
}

export interface ChartStats {
  platforms: PlatformStat[];
  tags: TagStat[];
  locations: LocationStat[];
  lastCrawledAt: string | null;
}

// ── 圖表一：來源平台比例 ──────────────────────────────────────
// 依 PROVIDER_NAMES 順序列出每個平台（計數 0 也保留）；已下架平台的舊資料不計入。
export function groupByPlatform(jobs: BaseJob[]): PlatformStat[] {
  const counts = new Map<string, number>();
  for (const job of jobs) {
    if (KNOWN_PROVIDERS.has(job.source)) counts.set(job.source, (counts.get(job.source) ?? 0) + 1);
  }
  return PROVIDER_NAMES.map((platform) => ({ platform, count: counts.get(platform) ?? 0 }));
}

// ── 圖表二：前端技術標籤比例 ─────────────────────────────────
// 計算標籤熱度而非職缺數：同一職缺若同時符合多個關鍵字（如「Vue / React 工程師」），
// 會分別計入各自的計數，因此各標籤總和可能超過職缺總數。
export function extractTechTags(jobs: BaseJob[]): TagStat[] {
  const counts = new Map<string, number>();
  let others = 0;

  for (const job of jobs) {
    const lower = job.title.toLowerCase();
    let matched = false;
    for (const kw of TECH_KEYWORDS) {
      if (lower.includes(kw.toLowerCase())) {
        counts.set(kw, (counts.get(kw) ?? 0) + 1);
        matched = true;
      }
    }
    if (!matched) others++;
  }

  // 依計數遞減排序（並列時依 TECH_KEYWORDS 順序穩定排序）
  const sorted = [...counts.entries()].sort(
    (a, b) =>
      b[1] - a[1] || TECH_KEYWORDS.indexOf(a[0]) - TECH_KEYWORDS.indexOf(b[0])
  );

  const top3 = sorted.slice(0, 3).map(([tag, count]) => ({ tag, count }));
  const restCount =
    sorted.slice(3).reduce((sum, [, c]) => sum + c, 0) + others;

  if (restCount > 0) top3.push({ tag: "其他", count: restCount });
  return top3;
}

// ── 台灣縣市對照表（統一用「台」，查詢前先用 normalizeTai 轉換）──
const TAIWAN_CITIES = new Set([
  "台北市",
  "新北市",
  "桃園市",
  "台中市",
  "台南市",
  "高雄市",
  "基隆市",
  "新竹市",
  "嘉義市",
  "新竹縣",
  "苗栗縣",
  "彰化縣",
  "南投縣",
  "雲林縣",
  "嘉義縣",
  "屏東縣",
  "宜蘭縣",
  "花蓮縣",
  "台東縣",
  "澎湖縣",
  "金門縣",
  "連江縣",
]);

/** 2 字元縣市縮寫 → 標準名稱（用於 location 啟頭為两字時） */
const CITY_SHORT_MAP: Record<string, string> = {
  "台北": "台北市",
  "新北": "新北市",
  "桃園": "桃園市",
  "台中": "台中市",
  "台南": "台南市",
  "高雄": "高雄市",
  "基隆": "基隆市",
  "新竹": "新竹市",
  "嘉義": "嘉義市",
  "苗栗": "苗栗縣",
  "彰化": "彰化縣",
  "南投": "南投縣",
  "雲林": "雲林縣",
  "屏東": "屏東縣",
  "宜蘭": "宜蘭縣",
  "花蓮": "花蓮縣",
  "台東": "台東縣",
  "澎湖": "澎湖縣",
  "金門": "金門縣",
  "連江": "連江縣",
};

/** 各平台混用「臺」與「台」；統一成「台」，同一個縣市才不會算成兩個地點 */
function normalizeTai(location: string): string {
  return location.replace(/臺/g, "台");
}

// ── 圖表三：工作地點分佈 ───────────────────────────────────────
export function groupByLocation(jobs: BaseJob[]): LocationStat[] {
  const counts = new Map<string, number>();

  for (const job of jobs) {
    const raw = normalizeTai(job.location);
    let key: string;
    if (raw === "") {
      key = "其他";
    } else if (raw.length < 3) {
      key = CITY_SHORT_MAP[raw] ?? "其他";
    } else {
      const prefix = raw.slice(0, 3);
      key = TAIWAN_CITIES.has(prefix) ? prefix : "其他";
    }
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const unknown = counts.get("其他") ?? 0;
  counts.delete("其他");

  const sorted = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([location, count]) => ({ location, count }));

  if (unknown > 0) sorted.push({ location: "其他", count: unknown });
  return sorted;
}
