// 驗證 ?keyword= 查詢參數：未提供視為不篩選；只接受單一字串，長度 1–100。
type Success = { ok: true; keyword: string | undefined };
type Failure = { ok: false; status: 400; error: string };
export type KeywordQueryResult = Success | Failure;

export function validateKeywordQuery(raw: unknown): KeywordQueryResult {
  if (raw === undefined) return { ok: true, keyword: undefined };
  if (typeof raw !== 'string') {
    return { ok: false, status: 400, error: 'keyword 只能指定一個' };
  }
  const keyword = raw.trim();
  if (keyword.length === 0) return { ok: true, keyword: undefined };
  if (keyword.length > 100) {
    return { ok: false, status: 400, error: 'keyword 長度須介於 1–100 字元' };
  }
  return { ok: true, keyword };
}
