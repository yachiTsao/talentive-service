import {
  BOARD_NOTES_MAX_LENGTH,
  BOARD_STATUSES,
  type BoardCardPatch,
  type BoardJobSnapshot,
  type BoardStatus,
} from '../board/types';

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

const SNAPSHOT_FIELDS = ['title', 'company', 'location', 'salary', 'url', 'source'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

export function isBoardStatus(value: unknown): value is BoardStatus {
  return BOARD_STATUSES.some((status) => status === value);
}

/** 驗證職缺快照：六個欄位都必須是字串，url 必須是 http(s) 網址，其他欄位允許空字串。 */
export function parseJobSnapshot(body: unknown): ParseResult<BoardJobSnapshot> {
  if (!isRecord(body)) return { ok: false, error: 'body 必須是物件' };
  for (const field of SNAPSHOT_FIELDS) {
    if (typeof body[field] !== 'string') return { ok: false, error: `${field} 必須是字串` };
  }
  const value: BoardJobSnapshot = {
    title: String(body.title),
    company: String(body.company),
    location: String(body.location),
    salary: String(body.salary),
    url: String(body.url),
    source: String(body.source),
  };
  if (!isHttpUrl(value.url)) return { ok: false, error: 'url 必須是合法的 http(s) 網址' };
  return { ok: true, value };
}

/** 驗證卡片更新：至少要有 status 或 notes 其中一個欄位。 */
export function parseCardPatch(body: unknown): ParseResult<BoardCardPatch> {
  if (!isRecord(body)) return { ok: false, error: 'body 必須是物件' };
  const value: BoardCardPatch = {};
  if (body.status !== undefined) {
    if (!isBoardStatus(body.status)) return { ok: false, error: `status 必須是 ${BOARD_STATUSES.join('、')} 其中之一` };
    value.status = body.status;
  }
  if (body.notes !== undefined) {
    if (typeof body.notes !== 'string') return { ok: false, error: 'notes 必須是字串' };
    if (body.notes.length > BOARD_NOTES_MAX_LENGTH) {
      return { ok: false, error: `notes 不可超過 ${BOARD_NOTES_MAX_LENGTH} 字` };
    }
    value.notes = body.notes;
  }
  if (value.status === undefined && value.notes === undefined) {
    return { ok: false, error: '至少要有 status 或 notes 其中一個欄位' };
  }
  return { ok: true, value };
}
