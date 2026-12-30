import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server/index.js';

function startTestServer() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'laosha-site-audit-'));
  const dbPath = path.join(dir, 'site.db');
  const { server, db } = createAppServer({ dbPath });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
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

test('Audit #1: /tools/level-test/ HTML contains #lt-step, #lt-category, #lt-progress, #lt-stage matching JS', async () => {
  const srv = await startTestServer();
  try {
    const res = await fetch(`${srv.baseUrl}/tools/level-test/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    for (const id of ['id="lt-progress"', 'id="lt-step"', 'id="lt-category"', 'id="lt-stage"']) {
      assert.ok(html.includes(id), `Missing ${id} on /tools/level-test/`);
    }
    const jsRes = await fetch(`${srv.baseUrl}/js/tools-level-test.js`);
    assert.equal(jsRes.status, 200);
    const js = await jsRes.text();
    assert.ok(js.includes('if (stepEl)'), 'tools-level-test.js guards stepEl');
    assert.ok(js.includes('if (catEl)'), 'tools-level-test.js guards catEl');
  } finally {
    await srv.close();
  }
});

test('Audit #2 & #3: word and deck deep links pass rich word/deck context to web, Telegram, and MAX', async () => {
  const srv = await startTestServer();
  try {
    const wordHtml = await (await fetch(`${srv.baseUrl}/dictionary/nihao`)).text();
    assert.ok(wordHtml.includes('startapp=word_nihao'), 'word page passes word_nihao startapp');
    assert.ok(wordHtml.includes('pinyin='), 'word page passes pinyin');
    assert.ok(wordHtml.includes('ru='), 'word page passes ru');
    assert.ok(!wordHtml.includes('(zh-CN)'), 'audio button does not show (zh-CN)');

    const goWeb = await fetch(
      `${srv.baseUrl}/go/web?startapp=word_nihao&word=${encodeURIComponent('你好')}&pinyin=${encodeURIComponent('nǐ hǎo')}&ru=${encodeURIComponent('привет')}&slug=nihao`,
      { redirect: 'manual' },
    );
    assert.equal(goWeb.status, 302);
    const loc = goWeb.headers.get('location') || '';
    assert.ok(loc.includes('startapp=word_nihao'), 'web redirect preserves startapp');
    assert.ok(loc.includes('pinyin='), 'web redirect preserves pinyin');
    assert.ok(loc.includes('ru='), 'web redirect preserves ru');

    const deckHtml = await (await fetch(`${srv.baseUrl}/decks/chinese-cafe/`)).text();
    assert.ok(deckHtml.includes('startapp=deck_chinese-cafe'), 'deck page passes deck_chinese-cafe');
    assert.ok(deckHtml.includes('买单'), 'cafe deck includes 买单 (bill)');
    assert.ok(deckHtml.includes('面条'), 'cafe deck includes 面条 (noodles)');
    assert.ok(deckHtml.includes('13 слов'), 'cafe deck shows accurate 13 слов');
  } finally {
    await srv.close();
  }
});

test('Audit #4 & #5: worksheets presets selector matches HTML and supports multi-page A4 without slicing to 14', async () => {
  const srv = await startTestServer();
  try {
    const html = await (await fetch(`${srv.baseUrl}/tools/worksheets/`)).text();
    assert.ok(html.includes('data-ws-preset='), 'HTML has data-ws-preset buttons');
    assert.ok(html.includes('id="ws-sheets"'), 'HTML has multi-page ws-sheets container');

    const js = await (await fetch(`${srv.baseUrl}/js/tools-worksheets.js`)).text();
    assert.ok(js.includes('[data-ws-preset]'), 'JS listens to [data-ws-preset]');
    assert.ok(!js.includes('.slice(0, 14)'), 'JS no longer silently truncates at 14 rows');
    assert.ok(js.includes('data-rows-per-page'), 'JS reads rows-per-page from the worksheet app markup');
    assert.ok(html.includes('data-rows-per-page="12"'), 'worksheet page promises 12 rows per A4 sheet');
  } finally {
    await srv.close();
  }
});

test('Audit #6: 猫头鹰 exists in dictionary and empty search passes ?text= to /tools/pinyin/', async () => {
  const srv = await startTestServer();
  try {
    const searchRes = await fetch(`${srv.baseUrl}/search?q=${encodeURIComponent('猫头鹰')}`);
    assert.equal(searchRes.status, 200);
    const searchHtml = await searchRes.text();
    assert.ok(searchHtml.includes('/dictionary/maotouying'), '猫头鹰 is found in search');

    const wordRes = await fetch(`${srv.baseUrl}/dictionary/maotouying`);
    assert.equal(wordRes.status, 200);
    const wordHtml = await wordRes.text();
    assert.ok(wordHtml.includes('сова'), 'maotouying page shows сова');

    const missHtml = await (await fetch(`${srv.baseUrl}/search?q=${encodeURIComponent('麒麟')}`)).text();
    assert.ok(missHtml.includes('/tools/pinyin/?text=%E9%BA%92%E9%BA%9F'), 'empty search forwards query to /tools/pinyin/?text=');

    const pyHtml = await (await fetch(`${srv.baseUrl}/tools/pinyin/?text=${encodeURIComponent('猫头鹰')}`)).text();
    assert.ok(pyHtml.includes('>猫头鹰</textarea>'), '/tools/pinyin/?text= prefills textarea');
    assert.ok(!pyHtml.includes('(zh-CN)'), 'pinyin audio button has no (zh-CN)');
  } finally {
    await srv.close();
  }
});

test('Audit #8 & Minor polish: /llms.txt 200, Слово дня, pluralRu, footer cleanup, Telegram & MAX block, Yandex tags preserved', async () => {
  const srv = await startTestServer();
  try {
    const llms = await fetch(`${srv.baseUrl}/llms.txt`);
    assert.equal(llms.status, 200);

    const homeHtml = await (await fetch(`${srv.baseUrl}/`)).text();
    assert.ok(homeHtml.includes('Слово дня'), 'homepage says Слово дня');
    assert.ok(!homeHtml.includes('Иероглиф дня'), 'homepage no longer says Иероглиф дня');
    assert.ok(homeHtml.includes('https://t.me/laosha_cn'), 'homepage has Telegram channel link');
    assert.ok(homeHtml.includes('https://max.ru/channel_Laosha_cn'), 'homepage has MAX channel link');
    assert.ok(homeHtml.includes('c9902b616c3292c5'), 'first Yandex meta tag preserved');
    assert.ok(homeHtml.includes('1c734cebc350c04d'), 'second Yandex meta tag preserved');
    assert.ok(homeHtml.includes('115994115'), 'Yandex Metrika preserved');

    const footerPart = homeHtml.slice(homeHtml.indexOf('<footer'));
    assert.ok(!footerPart.includes('href="/admin"'), 'footer hides /admin');
    assert.ok(!footerPart.includes('href="/llms.txt"'), 'footer hides /llms.txt');
    assert.ok(!footerPart.includes('href="/robots.txt"'), 'footer hides /robots.txt');
    assert.ok(!footerPart.includes('href="/sitemap.xml"'), 'footer hides /sitemap.xml');

    // Synced deck counts: cdrama-phrases has 12 words, chinese-cafe has 13 words
    const cdramaHtml = await (await fetch(`${srv.baseUrl}/decks/cdrama-phrases/`)).text();
    assert.ok(cdramaHtml.includes('幸福'), 'cdrama deck includes 幸福');
    assert.ok(cdramaHtml.includes('12 слов'), 'cdrama deck has 12 слов');

    // HSK page pluralization (no "1 слов")
    const hskHtml = await (await fetch(`${srv.baseUrl}/hsk/`)).text();
    assert.ok(!/\d*1 слов\b/.test(hskHtml), 'no broken Russian plural like "241 слов"');
  } finally {
    await srv.close();
  }
});
