import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { migrateFavoritesToBoard } from './migrate';
import type { BoardCard } from './types';

let tmpDir: string;
const favoritesFile = (): string => path.join(tmpDir, 'favorites.json');
const boardFile = (): string => path.join(tmpDir, 'board.json');

const favorites = [
  {
    id: 'a854740a',
    title: '前端工程師',
    company: '範例公司',
    location: '台北市',
    salary: '60,000–90,000',
    url: 'https://www.yourator.co/companies/example/jobs/123',
    source: 'yourator',
    savedAt: '2026-04-06T10:00:00.000Z',
  },
  {
    id: 'b1c2d3e4',
    title: '後端工程師',
    company: '另一間公司',
    location: '',
    salary: '',
    url: 'https://example.com/jobs/2',
    source: 'taiwanjobs',
    savedAt: '2026-05-01T00:00:00.000Z',
  },
];

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'board-migrate-'));
  process.env.BOARD_OUTPUT = boardFile();
  process.env.FAVORITES_OUTPUT = favoritesFile();
});

afterEach(() => {
  delete process.env.BOARD_OUTPUT;
  delete process.env.FAVORITES_OUTPUT;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('migrateFavoritesToBoard', () => {
  it('把收藏轉成感興趣的卡片，保留收藏檔', () => {
    fs.writeFileSync(favoritesFile(), JSON.stringify(favorites), 'utf-8');
    assert.equal(migrateFavoritesToBoard(), 2);
    const cards: unknown = JSON.parse(fs.readFileSync(boardFile(), 'utf-8'));
    assert.ok(Array.isArray(cards));
    assert.equal(cards.length, 2);
    const expected: BoardCard = {
      id: 'a854740a',
      job: {
        title: '前端工程師',
        company: '範例公司',
        location: '台北市',
        salary: '60,000–90,000',
        url: 'https://www.yourator.co/companies/example/jobs/123',
        source: 'yourator',
      },
      status: 'interested',
      notes: '',
      history: [{ status: 'interested', at: '2026-04-06T10:00:00.000Z' }],
      createdAt: '2026-04-06T10:00:00.000Z',
      updatedAt: '2026-04-06T10:00:00.000Z',
    };
    assert.deepEqual(cards[0], expected);
    assert.ok(fs.existsSync(favoritesFile()));
  });

  it('board.json 已存在時不做任何事', () => {
    fs.writeFileSync(favoritesFile(), JSON.stringify(favorites), 'utf-8');
    fs.writeFileSync(boardFile(), '[]', 'utf-8');
    assert.equal(migrateFavoritesToBoard(), 0);
    assert.equal(fs.readFileSync(boardFile(), 'utf-8'), '[]');
  });

  it('兩個檔案都不存在時不建立 board.json', () => {
    assert.equal(migrateFavoritesToBoard(), 0);
    assert.equal(fs.existsSync(boardFile()), false);
  });

  it('favorites.json 損壞時不建立 board.json', () => {
    fs.writeFileSync(favoritesFile(), '{broken', 'utf-8');
    assert.equal(migrateFavoritesToBoard(), 0);
    assert.equal(fs.existsSync(boardFile()), false);
  });
});
