import fs from 'fs';
import { generateId } from '../utils/id';
import { parseJobSnapshot } from '../utils/validateBoard';
import { boardPath, saveCards } from './store';
import type { BoardCard } from './types';

function favoritesPath(): string {
  return process.env.FAVORITES_OUTPUT ?? '/app/data/favorites.json';
}

function readFavorites(): unknown[] | null {
  const p = favoritesPath();
  if (!fs.existsSync(p)) return null;
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(p, 'utf-8'));
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function toCard(entry: unknown): BoardCard | null {
  if (typeof entry !== 'object' || entry === null) return null;
  const job = parseJobSnapshot(entry);
  const savedAt = 'savedAt' in entry ? entry.savedAt : undefined;
  if (!job.ok || typeof savedAt !== 'string') return null;
  return {
    id: generateId(job.value.url),
    job: job.value,
    status: 'interested',
    notes: '',
    history: [{ status: 'interested', at: savedAt }],
    createdAt: savedAt,
    updatedAt: savedAt,
  };
}

/**
 * 一次性遷移：board.json 不存在而 favorites.json 存在時，把每筆收藏轉成「感興趣」卡片。
 * favorites.json 保留不刪，作為備份。回傳遷移的筆數。
 */
export function migrateFavoritesToBoard(): number {
  if (fs.existsSync(boardPath())) return 0;
  const favorites = readFavorites();
  if (favorites === null) return 0;
  const cards = favorites.map(toCard).filter((card): card is BoardCard => card !== null);
  saveCards(cards);
  return cards.length;
}
