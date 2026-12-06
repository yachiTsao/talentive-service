import fs from 'fs';
import path from 'path';
import { AppError } from '../utils/appError';
import { generateId } from '../utils/id';
import { isBoardStatus, parseJobSnapshot } from '../utils/validateBoard';
import { withWriteLock } from '../utils/writeLock';
import type { BoardCard, BoardCardPatch, BoardJobSnapshot, BoardStatusChange } from './types';

export function boardPath(): string {
  return process.env.BOARD_OUTPUT ?? '/app/data/board.json';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStatusChange(value: unknown): value is BoardStatusChange {
  return isRecord(value) && isBoardStatus(value.status) && typeof value.at === 'string';
}

function toBoardCard(value: unknown): BoardCard | null {
  if (!isRecord(value)) return null;
  const job = parseJobSnapshot(value.job);
  const { id, status, notes, history, createdAt, updatedAt } = value;
  if (
    !job.ok ||
    typeof id !== 'string' ||
    !isBoardStatus(status) ||
    typeof notes !== 'string' ||
    !Array.isArray(history) ||
    !history.every(isStatusChange) ||
    typeof createdAt !== 'string' ||
    typeof updatedAt !== 'string'
  ) {
    return null;
  }
  return { id, job: job.value, status, notes, history, createdAt, updatedAt };
}

/**
 * 讀取看板。檔案不存在時回傳空陣列；檔案損壞時丟出 500，
 * 不自動重設，避免應徵紀錄被默默清空。
 */
export function loadCards(): BoardCard[] {
  const p = boardPath();
  if (!fs.existsSync(p)) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(p, 'utf-8'));
  } catch {
    throw new AppError(500, 'board.json 解析失敗');
  }
  if (!Array.isArray(parsed)) throw new AppError(500, 'board.json 格式錯誤');
  const cards = parsed.map(toBoardCard);
  if (cards.some((card) => card === null)) throw new AppError(500, 'board.json 格式錯誤');
  return cards.filter((card): card is BoardCard => card !== null);
}

/** 先寫 tmp 檔再 rename，寫到一半當機也不會留下半份檔案。 */
export function saveCards(cards: BoardCard[]): void {
  const p = boardPath();
  const tmp = p + '.tmp';
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(cards, null, 2), 'utf-8');
  fs.renameSync(tmp, p);
}

/** 爬取清理過期職缺時要保留的 id。看板損壞時回傳空集合，不讓爬取失敗。 */
export function getBoardCardIds(): Set<string> {
  try {
    return new Set(loadCards().map((card) => card.id));
  } catch {
    return new Set();
  }
}

export async function addCard(job: BoardJobSnapshot, now: string): Promise<{ card: BoardCard; created: boolean }> {
  return withWriteLock(async () => {
    const cards = loadCards();
    const id = generateId(job.url);
    const existing = cards.find((card) => card.id === id);
    if (existing) return { card: existing, created: false };
    const card: BoardCard = {
      id,
      job,
      status: 'interested',
      notes: '',
      history: [{ status: 'interested', at: now }],
      createdAt: now,
      updatedAt: now,
    };
    saveCards([...cards, card]);
    return { card, created: true };
  });
}

export async function updateCard(id: string, patch: BoardCardPatch, now: string): Promise<BoardCard> {
  return withWriteLock(async () => {
    const cards = loadCards();
    const current = cards.find((card) => card.id === id);
    if (!current) throw new AppError(404, '看板上沒有這張卡片');
    const statusChanged = patch.status !== undefined && patch.status !== current.status;
    const updated: BoardCard = {
      ...current,
      status: patch.status ?? current.status,
      notes: patch.notes ?? current.notes,
      history: statusChanged && patch.status !== undefined
        ? [...current.history, { status: patch.status, at: now }]
        : current.history,
      updatedAt: now,
    };
    saveCards(cards.map((card) => (card.id === id ? updated : card)));
    return updated;
  });
}

export async function removeCard(id: string): Promise<void> {
  return withWriteLock(async () => {
    const cards = loadCards();
    if (!cards.some((card) => card.id === id)) return;
    saveCards(cards.filter((card) => card.id !== id));
  });
}
