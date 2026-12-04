import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateKeywordQuery } from './validateKeywordQuery';

describe('validateKeywordQuery', () => {
  it('未提供時不篩選', () => {
    assert.deepStrictEqual(validateKeywordQuery(undefined), { ok: true, keyword: undefined });
  });

  it('空字串或只有空白時不篩選', () => {
    assert.deepStrictEqual(validateKeywordQuery('   '), { ok: true, keyword: undefined });
  });

  it('前後空白會被去除', () => {
    assert.deepStrictEqual(validateKeywordQuery('  Vue  '), { ok: true, keyword: 'Vue' });
  });

  it('長度剛好 100 字元通過', () => {
    assert.deepStrictEqual(validateKeywordQuery('a'.repeat(100)), { ok: true, keyword: 'a'.repeat(100) });
  });

  it('超過 100 字元回傳 400', () => {
    const r = validateKeywordQuery('a'.repeat(101));
    assert.ok(!r.ok);
    if (!r.ok) assert.strictEqual(r.status, 400);
  });

  it('重複指定（?keyword=a&keyword=b 解析成陣列）回傳 400', () => {
    const r = validateKeywordQuery(['a', 'b']);
    assert.ok(!r.ok);
    if (!r.ok) assert.strictEqual(r.status, 400);
  });
});
