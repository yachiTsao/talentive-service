import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseJobSnapshot, parseCardPatch } from './validateBoard';

const snapshot = {
  title: '前端工程師',
  company: '範例公司',
  location: '台北市',
  salary: '60,000–90,000',
  url: 'https://www.yourator.co/companies/example/jobs/123',
  source: 'yourator',
};

describe('parseJobSnapshot', () => {
  it('完整的快照通過', () => {
    const result = parseJobSnapshot(snapshot);
    assert.deepEqual(result, { ok: true, value: snapshot });
  });

  it('url 為空字串時失敗', () => {
    assert.equal(parseJobSnapshot({ ...snapshot, url: '' }).ok, false);
  });

  it('url 不是合法網址時失敗', () => {
    assert.equal(parseJobSnapshot({ ...snapshot, url: 'not a url' }).ok, false);
  });

  it('url 不是 http(s) 時失敗', () => {
    assert.equal(parseJobSnapshot({ ...snapshot, url: 'javascript:alert(1)' }).ok, false);
  });

  it('title 缺少時失敗', () => {
    const { title: _omit, ...rest } = snapshot;
    assert.equal(parseJobSnapshot(rest).ok, false);
  });

  it('title 型別是數字時失敗', () => {
    assert.equal(parseJobSnapshot({ ...snapshot, title: 1 }).ok, false);
  });

  it('salary、location 為空字串時通過', () => {
    assert.equal(parseJobSnapshot({ ...snapshot, salary: '', location: '' }).ok, true);
  });

  it('多餘的欄位不帶進結果', () => {
    const result = parseJobSnapshot({ ...snapshot, extra: 'x' });
    assert.deepEqual(result, { ok: true, value: snapshot });
  });

  it('body 不是物件時失敗', () => {
    for (const body of [null, [], 'str', 1, undefined]) {
      assert.equal(parseJobSnapshot(body).ok, false);
    }
  });
});

describe('parseCardPatch', () => {
  it('帶 status 通過', () => {
    assert.deepEqual(parseCardPatch({ status: 'applied' }), { ok: true, value: { status: 'applied' } });
  });

  it('status 不在五個狀態內時失敗', () => {
    assert.equal(parseCardPatch({ status: 'unknown' }).ok, false);
  });

  it('notes 長度 2000 通過、2001 失敗', () => {
    assert.equal(parseCardPatch({ notes: 'a'.repeat(2000) }).ok, true);
    assert.equal(parseCardPatch({ notes: 'a'.repeat(2001) }).ok, false);
  });

  it('notes 不是字串時失敗', () => {
    assert.equal(parseCardPatch({ notes: 1 }).ok, false);
  });

  it('空物件失敗，錯誤訊息提到至少要有一個欄位', () => {
    const result = parseCardPatch({});
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, /至少/);
  });

  it('body 不是物件時失敗', () => {
    for (const body of [null, [], 'str', undefined]) {
      assert.equal(parseCardPatch(body).ok, false);
    }
  });
});
