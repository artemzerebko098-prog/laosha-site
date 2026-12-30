import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server/index.js';
import { getSettings, getWordBySlug, updateSettings, upsertWord } from '../server/db.js';

function startTestServer() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'laosha-home-'));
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

function countQueries(db) {
  let queries = 0;
  const orig = db.prepare.bind(db);
  db.prepare = (sql) => {
    const stmt = orig(sql);
    return new Proxy(stmt, {
      get(target, prop) {
        const val = target[prop];
        if (typeof val === 'function' && (prop === 'get' || prop === 'all' || prop === 'run')) {
          return (...args) => {
            queries += 1;
            return val.apply(target, args);
          };
        }
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });
  };
  return () => queries;
}

test('homepage and decks reuse the public cache instead of querying SQLite per slug', async () => {
  const srv = await startTestServer();
  try {
    const homeBefore = await (await fetch(`${srv.baseUrl}/`)).text();
    assert.match(homeBefore, /你好/);
    assert.match(homeBefore, /Первая поездка в Китай/);

    const queries = countQueries(srv.db);
    const home = await fetch(`${srv.baseUrl}/`);
    assert.equal(home.status, 200);
    const html = await home.text();
    assert.match(html, /Часто ищут/);
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.ok(queries() <= 4, `homepage issued ${queries()} SQLite queries`);

    const deckQueriesStart = queries();
    const decks = await fetch(`${srv.baseUrl}/decks/`);
    assert.equal(decks.status, 200);
    await decks.text();
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.ok(queries() - deckQueriesStart <= 4, `decks issued ${queries() - deckQueriesStart} SQLite queries`);
  } finally {
    await srv.close();
  }
});

test('word writes and settings writes invalidate the homepage cache immediately', async () => {
  const srv = await startTestServer();
  try {
    await fetch(`${srv.baseUrl}/`);
    upsertWord(srv.db, {
      hanzi: '缓存词',
      pinyin: 'huǎncún cí',
      ru: 'слово из кэша',
      hsk: 1,
      verified: 1,
      published: 1,
    });
    const found = getWordBySlug(srv.db, 'huancunci') || getWordBySlug(srv.db, 'huancun-ci');
    const search = await (await fetch(`${srv.baseUrl}/search?q=${encodeURIComponent('缓存词')}`)).text();
    assert.match(search, /缓存词/);
    assert.ok(found?.hanzi === '缓存词' || search.includes('слово из кэша'));

    updateSettings(srv.db, { hero_title: 'Новый заголовок для проверки кэша' });
    assert.equal(getSettings(srv.db).hero_title, 'Новый заголовок для проверки кэша');
    const home = await (await fetch(`${srv.baseUrl}/`)).text();
    assert.match(home, /Новый заголовок для проверки кэша/);
  } finally {
    await srv.close();
  }
});
