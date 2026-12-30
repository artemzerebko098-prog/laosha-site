import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server/index.js';
import { buildRecognizeIndex, recognizeText } from '../shared/recognize.js';
import { dictionary } from '../data/seed-dictionary.js';
import { WORKSHEET_LAYOUT, worksheetFitsOnPage, worksheetPageCountFromRows } from '../shared/worksheet-layout.js';
import { paginateWorksheetWords } from '../shared/recognize.js';
import { applyQuizAnswer, isLearnedWord, selectSpacedQuizWords } from '../shared/quiz.js';
import { STATIC_CONTENT_DATE } from '../server/seo.js';

function startTestServer() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'laosha-round2-'));
  const dbPath = path.join(dir, 'site.db');
  const { server, db } = createAppServer({ dbPath });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        db,
        close: () => new Promise((done) => {
          server.close(() => {
            db.close();
            fs.rmSync(dir, { recursive: true, force: true });
            done();
          });
        }),
      });
    });
  });
}

const index = buildRecognizeIndex(dictionary);

test('header markup and site.js mobile-menu selectors match', async () => {
  const srv = await startTestServer();
  try {
    const pages = ['/', '/dictionary/', '/dictionary/nihao', '/journal/', '/journal/chinese-tones-5-traps', '/reading/', '/reading/tea/', '/tools/worksheets/', '/tools/pinyin/', '/tools/level-test/', '/marathon/', '/decks/', '/saved/', '/no-such-page-laosha'];
    const js = await (await fetch(`${srv.baseUrl}/js/site.js`)).text();
    assert.match(js, /#main-nav/);
    assert.match(js, /is-open/);
    assert.match(js, /aria-expanded/);
    assert.match(js, /Escape/);
    assert.doesNotMatch(js, /data-mobile-nav/);
    for (const route of pages) {
      const res = await fetch(`${srv.baseUrl}${route}`);
      assert.ok(res.status === 200 || res.status === 404, route);
      const html = await res.text();
      assert.match(html, /id="main-nav"/, route);
      assert.match(html, /data-menu-toggle/, route);
      assert.match(html, /aria-controls="main-nav"/, route);
      assert.match(html, /data-saved-link/, route);
      assert.match(html, /Мои слова/, route);
    }
    const css = await (await fetch(`${srv.baseUrl}/css/site.css`)).text();
    assert.match(css, /\.main-nav\.is-open/);
  } finally {
    await srv.close();
  }
});

test('worksheet layout constants fit 12 rows on A4 and drive page math', () => {
  assert.equal(WORKSHEET_LAYOUT.rowsPerPage, 12);
  assert.equal(worksheetFitsOnPage(12), true);
  assert.equal(worksheetPageCountFromRows(0), 0);
  assert.equal(worksheetPageCountFromRows(1), 1);
  assert.equal(worksheetPageCountFromRows(10), 1);
  assert.equal(worksheetPageCountFromRows(12), 1);
  assert.equal(worksheetPageCountFromRows(13), 2);
  assert.equal(worksheetPageCountFromRows(24), 2);
  const chars = (n) => Array.from({ length: n }, () => ({ hanzi: '一', pinyin: 'yī', ru: 'один' }));
  assert.equal(paginateWorksheetWords(chars(1)).length, 1);
  assert.equal(paginateWorksheetWords(chars(10)).length, 1);
  assert.equal(paginateWorksheetWords(chars(12)).length, 1);
  assert.equal(paginateWorksheetWords(chars(13)).length, 2);
  assert.equal(paginateWorksheetWords(chars(24)).length, 2);
});

test('mixed recognition handles worksheets and converter examples', async () => {
  const mixedA = recognizeText('чай, ni3 hao3, 谢谢', index);
  assert.deepEqual(mixedA.words.map((w) => w.hanzi), ['茶', '你好', '谢谢']);
  const mixedB = recognizeText('банк, nihao, ma3', index);
  assert.deepEqual(mixedB.words.map((w) => w.hanzi), ['银行', '你好', '马']);

  const srv = await startTestServer();
  try {
    for (const q of ['чай, ni3 hao3, 谢谢', 'банк, nihao, ma3']) {
      const rec = await (await fetch(`${srv.baseUrl}/api/public/recognize?text=${encodeURIComponent(q)}`)).json();
      assert.ok(rec.words.length >= 3, q);
      const py = await (await fetch(`${srv.baseUrl}/api/public/pinyin?text=${encodeURIComponent(q)}`)).json();
      assert.notEqual(py.kind, 'unknown', q);
      assert.ok((py.recognition.words || []).length >= 3, q);
      const search = await (await fetch(`${srv.baseUrl}/api/public/search?q=${encodeURIComponent(q)}&limit=12`)).json();
      assert.ok(search.results.length >= 3, q);
    }
    const html = await (await fetch(`${srv.baseUrl}/saved/`)).text();
    assert.match(html, /data-saved-add/);
  } finally {
    await srv.close();
  }
});

test('sitemap lastmod uses content dates and never defaults to today', async () => {
  const srv = await startTestServer();
  try {
    const sitemap = await (await fetch(`${srv.baseUrl}/sitemap.xml`)).text();
    const today = new Date().toISOString().slice(0, 10);
    const lastmods = [...sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1]);
    assert.ok(lastmods.length > 10);
    assert.ok(lastmods.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)));
    const home = sitemap.match(/<loc>[^<]*\/<\/loc><lastmod>([^<]+)<\/lastmod>/);
    assert.ok(home);
    const staticTools = sitemap.match(/\/tools\/worksheets\/<\/loc><lastmod>([^<]+)<\/lastmod>/);
    assert.equal(staticTools[1], STATIC_CONTENT_DATE);
    if (today !== STATIC_CONTENT_DATE) {
      const todayCount = lastmods.filter((d) => d === today).length;
      assert.ok(todayCount < lastmods.length, 'sitemap should not stamp every URL with today');
    }
    const again = await (await fetch(`${srv.baseUrl}/sitemap.xml`)).text();
    assert.equal(again, sitemap);
  } finally {
    await srv.close();
  }
});

test('spaced quiz selection prefers mistakes, skips learned words, and avoids repeating the same set', () => {
  const words = [
    { hanzi: '你', ru: 'ты', pinyin: 'nǐ' },
    { hanzi: '好', ru: 'хорошо', pinyin: 'hǎo' },
    { hanzi: '我', ru: 'я', pinyin: 'wǒ' },
    { hanzi: '他', ru: 'он', pinyin: 'tā' },
    { hanzi: '她', ru: 'она', pinyin: 'tā' },
    { hanzi: '茶', ru: 'чай', pinyin: 'chá' },
    { hanzi: '水', ru: 'вода', pinyin: 'shuǐ' },
  ];
  const now = Date.now();
  const progress = {
    你: { mistakes: 4, lastReviewed: now - 3600e3, streak: 0 },
    好: { mistakes: 0, lastReviewed: now - 1000, streak: 3 },
    我: { mistakes: 0, lastReviewed: now - 1000, streak: 3 },
  };
  assert.equal(isLearnedWord(progress.好, now), true);
  const picked = selectSpacedQuizWords(words, progress, { size: 5, now, rng: () => 0.2, previousSet: [] });
  assert.equal(picked.length, 5);
  assert.ok(picked.some((w) => w.hanzi === '你'));
  assert.ok(!picked.some((w) => w.hanzi === '好'));
  assert.ok(!picked.some((w) => w.hanzi === '我'));

  const first = selectSpacedQuizWords(words, {}, { size: 5, now, rng: () => 0.1, previousSet: [] });
  const second = selectSpacedQuizWords(words, {}, { size: 5, now, rng: () => 0.1, previousSet: first });
  const key = (list) => list.map((w) => w.hanzi).slice().sort().join('|');
  assert.notEqual(key(first), key(second));

  let next = applyQuizAnswer({}, '茶', false, now);
  assert.equal(next.茶.mistakes, 1);
  assert.equal(next.茶.streak, 0);
  next = applyQuizAnswer(next, '茶', true, now + 10);
  assert.equal(next.茶.streak, 1);
});
