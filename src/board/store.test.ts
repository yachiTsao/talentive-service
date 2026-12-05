import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { loadCards, addCard, updateCard, removeCard, getBoardCardIds } from './store';
import type { BoardJobSnapshot } from './types';
import { AppError } from '../utils/appError';
import { generateId } from '../utils/id';

let tmpDir: string;

function boardFile(): string {
  return path.join(tmpDir, 'board.json');
}

function makeJob(overrides: Partial<BoardJobSnapshot> = {}): BoardJobSnapshot {
  return {
    title: '前端工程師',
    company: '範例公司',
    location: '台北市',
    salary: '',
    url: 'https://www.yourator.co/companies/example/jobs/123',
    source: 'yourator',
    ...overrides,
  };
}

const T0 = '2026-12-01T00:00:00.000Z';
const T1 = '2026-12-02T00:00:00.000Z';

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'board-store-'));
  process.env.BOARD_OUTPUT = boardFile();
});

afterEach(() => {
  delete process.env.BOARD_OUTPUT;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('addCard', () => {
  it('建立感興趣的卡片，id 由網址決定', async () => {
    const job = makeJob();
    const { card, created } = await addCard(job, T0);
    assert.equal(created, true);
    assert.equal(card.id, generateId(job.url));
    assert.equal(card.id, 'a854740a');
    assert.equal(card.status, 'interested');
    assert.deepEqual(card.history, [{ status: 'interested', at: T0 }]);
    assert.equal(card.notes, '');
    assert.equal(card.createdAt, T0);
    assert.equal(card.updatedAt, T0);
    assert.deepEqual(card.job, job);
    assert.deepEqual(loadCards(), [card]);
  });

  it('同一個網址再加一次時回傳既有卡片', async () => {
    const first = await addCard(makeJob(), T0);
    const second = await addCard(makeJob({ title: '改過的標題' }), T1);
    assert.equal(second.created, false);
    assert.deepEqual(second.card, first.card);
    assert.equal(loadCards().length, 1);
  });
});

describe('updateCard', () => {
  it('換狀態時 history 增加一筆並更新 updatedAt', async () => {
    const { card } = await addCard(makeJob(), T0);
    const updated = await updateCard(card.id, { status: 'applied' }, T1);
    assert.equal(updated.status, 'applied');
    assert.deepEqual(updated.history, [
      { status: 'interested', at: T0 },
      { status: 'applied', at: T1 },
    ]);
    assert.equal(updated.updatedAt, T1);
    assert.deepEqual(loadCards(), [updated]);
  });

  it('換成目前的狀態時 history 不增加', async () => {
    const { card } = await addCard(makeJob(), T0);
    const updated = await updateCard(card.id, { status: 'interested' }, T1);
    assert.equal(updated.history.length, 1);
  });

  it('只更新 notes 時 history 不變', async () => {
    const { card } = await addCard(makeJob(), T0);
    const updated = await updateCard(card.id, { notes: '已寄履歷' }, T1);
    assert.equal(updated.notes, '已寄履歷');
    assert.equal(updated.history.length, 1);
    assert.equal(updated.updatedAt, T1);
  });

  it('不存在的 id 丟出 404', async () => {
    await assert.rejects(
      updateCard('00000000', { status: 'applied' }, T1),
      (err: unknown) => err instanceof AppError && err.statusCode === 404,
    );
  });
});

describe('removeCard', () => {
  it('刪除卡片', async () => {
    const { card } = await addCard(makeJob(), T0);
    await removeCard(card.id);
    assert.deepEqual(loadCards(), []);
  });

  it('不存在的 id 不丟錯', async () => {
    await removeCard('00000000');
  });
});

describe('loadCards', () => {
  it('檔案不存在時回傳空陣列', () => {
    assert.deepEqual(loadCards(), []);
  });

  it('檔案損壞時丟出 500，寫入也失敗且不覆寫檔案', async () => {
    fs.writeFileSync(boardFile(), '{broken', 'utf-8');
    assert.throws(() => loadCards(), (err: unknown) => err instanceof AppError && err.statusCode === 500);
    await assert.rejects(addCard(makeJob(), T0), (err: unknown) => err instanceof AppError && err.statusCode === 500);
    await assert.rejects(removeCard('a854740a'), (err: unknown) => err instanceof AppError && err.statusCode === 500);
    assert.equal(fs.readFileSync(boardFile(), 'utf-8'), '{broken');
  });

  it('檔案內容不是陣列時也視為損壞', () => {
    fs.writeFileSync(boardFile(), '{"a":1}', 'utf-8');
    assert.throws(() => loadCards(), (err: unknown) => err instanceof AppError && err.statusCode === 500);
  });
});

describe('getBoardCardIds', () => {
  it('回傳所有卡片 id', async () => {
    await addCard(makeJob(), T0);
    await addCard(makeJob({ url: 'https://www.yourator.co/companies/example/jobs/456' }), T0);
    assert.equal(getBoardCardIds().size, 2);
    assert.ok(getBoardCardIds().has('a854740a'));
  });

  it('檔案損壞時回傳空集合', () => {
    fs.writeFileSync(boardFile(), '{broken', 'utf-8');
    assert.equal(getBoardCardIds().size, 0);
  });
});
