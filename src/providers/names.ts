// 合法 provider 名稱的唯一真相來源；registry、驗證、圖表統計都由此派生。
export const PROVIDER_NAMES = ["yourator", "taiwanjobs"] as const;

export type ProviderName = (typeof PROVIDER_NAMES)[number];

export const KNOWN_PROVIDERS: ReadonlySet<string> = new Set(PROVIDER_NAMES);
