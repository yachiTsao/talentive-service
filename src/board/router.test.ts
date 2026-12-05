import { describe, it, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { Server } from 'http';
import express from 'express';
import boardRouter from './router';

let server: Server;
let baseUrl: string;
let tmpDir: string;

const job = {
  title: '前端工程師',
  company: '範例公司',
  location: '台北市',
  salary: '',
  url: 'https://www.yourator.co/companies/example/jobs/123',
  source: 'yourator',
};

interface JsonResponse {
  status: number;
  body: { ok: boolean; data?: unknown; error?: string };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function call(method: string, urlPath: string, body?: unknown, headers: Record<string, string> = {}): Promise<JsonResponse> {
  const res = await fetch(baseUrl + urlPath, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json: unknown = await res.json();
  if (!isRecord(json) || typeof json.ok !== 'boolean') throw new Error('回應不是 { ok } 格式');
  return {
    status: res.status,
    body: { ok: json.ok, data: json.data, error: typeof json.error === 'string' ? json.error : undefined },
  };
}

function cardField(data: unknown, field: string): unknown {
  return isRecord(data) ? data[field] : undefined;
}

before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/board', boardRouter);
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('server 沒有取得 port');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(() => {
  server.close();
});

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'board-router-'));
  process.env.BOARD_OUTPUT = path.join(tmpDir, 'board.json');
  delete process.env.API_KEY;
});

afterEach(() => {
  delete process.env.BOARD_OUTPUT;
  delete process.env.API_KEY;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('/board', () => {
  it('POST 新建回 201，GET 取得這張卡片', async () => {
    const created = await call('POST', '/board/cards', job);
    assert.equal(created.status, 201);
    assert.equal(cardField(created.body.data, 'id'), 'a854740a');
    const list = await call('GET', '/board');
    assert.equal(list.status, 200);
    assert.ok(Array.isArray(list.body.data));
    assert.equal(list.body.data.length, 1);
  });

  it('同一個網址再 POST 回 409 並帶回既有卡片', async () => {
    await call('POST', '/board/cards', job);
    const again = await call('POST', '/board/cards', job);
    assert.equal(again.status, 409);
    assert.equal(again.body.ok, false);
    assert.equal(cardField(again.body.data, 'id'), 'a854740a');
  });

  it('POST 的 url 不合法回 400', async () => {
    const res = await call('POST', '/board/cards', { ...job, url: 'not a url' });
    assert.equal(res.status, 400);
  });

  it('PATCH 換狀態回 200，history 長度為 2', async () => {
    await call('POST', '/board/cards', job);
    const res = await call('PATCH', '/board/cards/a854740a', { status: 'interviewing' });
    assert.equal(res.status, 200);
    const history = cardField(res.body.data, 'history');
    assert.ok(Array.isArray(history));
    assert.equal(history.length, 2);
  });

  it('PATCH 的 body 不合法回 400', async () => {
    await call('POST', '/board/cards', job);
    const res = await call('PATCH', '/board/cards/a854740a', { status: 'unknown' });
    assert.equal(res.status, 400);
  });

  it('PATCH 路徑 id 格式不合法回 400', async () => {
    const res = await call('PATCH', '/board/cards/XYZ', { status: 'applied' });
    assert.equal(res.status, 400);
  });

  it('PATCH 不存在的 id 回 404', async () => {
    const res = await call('PATCH', '/board/cards/00000000', { status: 'applied' });
    assert.equal(res.status, 404);
  });

  it('DELETE 之後 GET 為空陣列，再 DELETE 一次仍回 200', async () => {
    await call('POST', '/board/cards', job);
    assert.equal((await call('DELETE', '/board/cards/a854740a')).status, 200);
    assert.deepEqual((await call('GET', '/board')).body.data, []);
    assert.equal((await call('DELETE', '/board/cards/a854740a')).status, 200);
  });

  it('DELETE 路徑 id 格式不合法回 400', async () => {
    assert.equal((await call('DELETE', '/board/cards/XYZ')).status, 400);
  });

  it('board.json 損壞時 GET 回 500', async () => {
    fs.writeFileSync(path.join(tmpDir, 'board.json'), '{broken', 'utf-8');
    const res = await call('GET', '/board');
    assert.equal(res.status, 500);
    assert.equal(res.body.ok, false);
  });

  it('設定 API_KEY 時，未帶 header 的寫入回 401，帶正確 header 回 201', async () => {
    process.env.API_KEY = 'k';
    assert.equal((await call('POST', '/board/cards', job)).status, 401);
    assert.equal((await call('POST', '/board/cards', job, { 'x-api-key': 'k' })).status, 201);
  });
});
