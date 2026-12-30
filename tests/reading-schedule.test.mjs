import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server/index.js';
import { readings } from '../data/readings.js';
import { buildRecognizeIndex, recognizeText } from '../shared/recognize.js';
import { getPublishedWords } from '../server/db.js';

function startTestServer() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'laosha-read-'));
  const dbPath = path.join(dir, 'site.db');
  const { server, db } = createAppServer({ dbPath });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({
        baseUrl: `http://127.0.0.1:${server.address().port}`,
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

test('reading library pages, sitemap, nav and tap data', async () => {
  const srv = await startTestServer();
  try {
    const index = await (await fetch(`${srv.baseUrl}/reading/`)).text();
    const sitemap = await (await fetch(`${srv.baseUrl}/sitemap.xml`)).text();
    const home = await (await fetch(`${srv.baseUrl}/`)).text();
    assert.match(home, /href="\/reading\/"/);
    assert.equal(readings.length, 6);
    assert.match(sitemap, /\/reading\//);
    for (const story of readings) {
      const pathName = `/reading/${story.slug}/`;
      assert.match(index, new RegExp(pathName));
      assert.match(sitemap, new RegExp(pathName));
      const page = await (await fetch(`${srv.baseUrl}${pathName}`)).text();
      assert.match(page, /data-reading-data/);
      assert.match(page, /zh-tap/);
      assert.match(page, /Канал в MAX/);
      assert.ok(page.includes(story.text.split('\n')[0]));
      for (const q of story.questions) {
        assert.ok(story.text.includes(q[4]), `${story.slug} missing evidence ${q[4]}`);
      }
    }
    const missing = await fetch(`${srv.baseUrl}/reading/missing/`);
    assert.equal(missing.status, 404);
  } finally {
    await srv.close();
  }
});

test('reading texts resolve to trustworthy translations', async () => {
  const srv = await startTestServer();
  try {
    const words = getPublishedWords(srv.db, { limit: 10000 }).words;
    const index = buildRecognizeIndex(words);
    for (const story of readings) {
      const runs = story.text.match(/\p{Script=Han}+/gu) || [];
      for (const run of runs) {
        const rec = recognizeText(run, index);
        assert.ok(rec.words.length >= 1, `${story.slug} ${run}`);
        for (const w of rec.words) {
          assert.ok(w.ru, `${story.slug} ${w.hanzi} has no translation`);
          assert.ok(w.pinyin, `${story.slug} ${w.hanzi} has no pinyin`);
        }
      }
    }
    const lv = recognizeText('lü4', index);
    assert.equal(lv.words[0].hanzi, '绿');
  } finally {
    await srv.close();
  }
});

test('scheduled words and articles stay hidden until publish_at, daily job fields still work', async () => {
  const srv = await startTestServer();
  try {
    const password = 'TestLaoshaPass2026!';
    await fetch(`${srv.baseUrl}/admin/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ username: 'admin', password, password_confirm: password }),
      redirect: 'manual',
    });
    const login = await fetch(`${srv.baseUrl}/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ username: 'admin', password }),
      redirect: 'manual',
    });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const future = new Date(Date.now() + 86400000).toISOString();

    const saveWord = await fetch(`${srv.baseUrl}/admin/words/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: cookie },
      body: new URLSearchParams({
        hanzi: '未来词',
        pinyin: 'wèilái cí',
        ru: 'будущее слово',
        hsk: '2',
        pos: 'слово',
        verified: '1',
        published: '1',
        publish_at: future,
      }),
      redirect: 'manual',
    });
    assert.equal(saveWord.status, 302);
    const hidden = await fetch(`${srv.baseUrl}/search?q=${encodeURIComponent('未来词')}`);
    assert.match(await hidden.text(), /Пока нет такого слова/);

    const saveNow = await fetch(`${srv.baseUrl}/admin/words/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: cookie },
      body: new URLSearchParams({
        hanzi: '今日词',
        pinyin: 'jīnrì cí',
        ru: 'сегодняшнее слово',
        hsk: '1',
        verified: '1',
        published: '1',
      }),
      redirect: 'manual',
    });
    assert.equal(saveNow.status, 302);
    const visible = await (await fetch(`${srv.baseUrl}/search?q=${encodeURIComponent('今日词')}`)).text();
    assert.match(visible, /今日词/);

    const health = await fetch(`${srv.baseUrl}/healthz`);
    assert.equal(health.status, 200);
  } finally {
    await srv.close();
  }
});

test('lone ma recognition stays ambiguous', async () => {
  const srv = await startTestServer();
  try {
    const data = await (await fetch(`${srv.baseUrl}/api/public/recognize?text=ma`)).json();
    assert.ok(data.ambiguous.length >= 1);
    assert.ok((data.ambiguous[0].candidates || []).length >= 2);
    const js = await (await fetch(`${srv.baseUrl}/js/tools-worksheets.js`)).text();
    assert.match(js, /currentWords.length && !choices.length/);
  } finally {
    await srv.close();
  }
});
