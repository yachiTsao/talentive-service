import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseYouratorCard } from './youratorParser';

// Yourator 搜尋結果卡片的 innerText 行序：職稱、公司、地點、更新時間、薪資、標籤…、按鈕
const card = (title: string, company: string, location: string, salary: string, tags: string[] = []): string[] =>
  [title, company, location, '一週內更新', salary, ...tags, '立即應徵', '收藏職缺'];

describe('parseYouratorCard', () => {
  it('依卡片位置取出職稱、公司、地點與薪資', () => {
    assert.deepStrictEqual(
      parseYouratorCard(card('前端工程師', '想核股份有限公司', '臺北市', 'NT$ 60,000 - 90,000 (月薪)')),
      { title: '前端工程師', company: '想核股份有限公司', location: '臺北市', salary: 'NT$ 60,000 - 90,000 (月薪)' },
    );
  });

  it('職稱含縣市或「區」字時，地點仍取地點那一行', () => {
    for (const title of [
      '高雄市＿軟體工程師',
      '前端系統區塊鏈應用工程師(Frontend) Blockchain Application Engineer (RD) (數數發中心, DDT)',
      '【Gopher 潛力星募集】Golang 工程師 (新鮮人 / 轉職可) (台中)',
    ]) {
      const parsed = parseYouratorCard(card(title, '國泰金控 Cathay Financial Holdings', '高雄市', '面議（經常性薪資達4萬元）'));
      assert.strictEqual(parsed?.title, title);
      assert.strictEqual(parsed?.location, '高雄市');
    }
  });

  it('公司名稱短且不含「公司」時不會被薪資取代', () => {
    const parsed = parseYouratorCard(card('資深前端工程師', 'familypet', '臺北市', '面議（經常性薪資達4萬元）'));
    assert.strictEqual(parsed?.company, 'familypet');
    assert.strictEqual(parsed?.salary, '面議（經常性薪資達4萬元）');
  });

  it('標籤與職稱相同時，欄位位置不會跑掉', () => {
    const parsed = parseYouratorCard(card('前端工程師', '天下雜誌股份有限公司', '臺北市', '面議（經常性薪資達4萬元）', ['前端工程師', '網頁設計']));
    assert.deepStrictEqual(parsed, { title: '前端工程師', company: '天下雜誌股份有限公司', location: '臺北市', salary: '面議（經常性薪資達4萬元）' });
  });

  it('沒有薪資那一行時薪資為空字串', () => {
    assert.strictEqual(parseYouratorCard(['前端工程師', 'familypet', '臺北市', '一週內更新', '立即應徵', '收藏職缺'])?.salary, '');
  });

  it('行數不足以判斷欄位時回傳 null', () => {
    assert.strictEqual(parseYouratorCard(['前端工程師', 'familypet']), null);
    assert.strictEqual(parseYouratorCard([]), null);
  });
});
