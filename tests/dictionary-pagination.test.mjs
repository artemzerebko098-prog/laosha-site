import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server/index.js';
import { getPublicStats } from '../server/db.js';

const decode = (s) => s.replace(/&amp;/g, '&');
const links = (html) => [...html.matchAll(/<a class="word-card" href="\/dictionary\/([^"]+)"/g)].map((m) => decodeURIComponent(m[1]));
const canonical = (html) => decode((html.match(/<link rel="canonical" href="([^"]+)"/) || [])[1] || '');
const filterCount = (html, href) => {
  const re = new RegExp('<a class="pill[^"]*" href="' + href.replace(/[.*+?^$()|[\]\\]/g, '\\$&') + '">[^<]*\\((\\d+)\\)</a>');
  const m = html.match(re);
  return m ? Number(m[1]) : null;
};

test('dictionary pagination and filters expose every published word', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'laosha-pages-'));
  const { server, db } = createAppServer({ dbPath: path.join(dir, 'site.db') });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    db.exec('DELETE FROM words');
    const insert = db.prepare("INSERT INTO words (slug, hanzi, pinyin, plain_pinyin, ru, hsk, published, publish_at, updated_at) VALUES (?, ?, 'cè', 'ce', ?, ?, ?, ?, '2026-12-30T00:00:00.000Z')");
    let n = 0;
    const add = (count, hsk, published = 1, publishAt = null, prefix = 'word') => {
      for (let i = 0; i < count; i++) {
        n++;
        insert.run(prefix + n, '测试' + n, 'проверочное слово', hsk, published, publishAt);
      }
    };
    add(320, 1);
    add(260, 2);
    add(12, 3);
    add(110, 4);
    add(3, 5);
    add(1, 6);
    add(2, 2, 1, '2099-01-01T00:00:00.000Z', 'scheduled');
    add(2, 5, 1, '2099-01-01T00:00:00.000Z', 'scheduled');
    add(1, 4, 0, null, 'hidden');
    add(1, 3, 1, '2020-01-01T00:00:00.000Z', 'released');

    const sitemap = await (await fetch(base + '/sitemap.xml')).text();
    const sitemapUrls = new Set([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => decode(m[1])));
    const stats = getPublicStats(db);
    const first = await (await fetch(base + '/dictionary/')).text();

    const filters = [
      { start: '/dictionary/', total: 707, hsk: null },
      { start: '/dictionary/?hsk=1', total: 320, hsk: 1 },
      { start: '/dictionary/?hsk=2', total: 260, hsk: 2 },
      { start: '/dictionary/?hsk=3', total: 13, hsk: 3 },
      { start: '/dictionary/?extra=1', total: 114, hsk: 4 },
    ];

    for (const filter of filters) {
      const seen = [];
      let url = filter.start;
      let page = 1;
      while (url) {
        const res = await fetch(base + url);
        assert.equal(res.status, 200, url);
        const html = await res.text();
        const words = links(html);
        assert.ok(words.length > 0 && words.length <= 100);
        for (const w of words) {
          assert.ok(!w.startsWith('scheduled') && !w.startsWith('hidden'), w);
          if (filter.hsk) {
            const row = db.prepare('SELECT hsk FROM words WHERE slug = ?').get(w);
            if (filter.hsk === 4) assert.ok(row.hsk >= 4);
            else assert.equal(row.hsk, filter.hsk);
          }
        }
        seen.push(...words);
        assert.equal(canonical(html), base + url);
        assert.ok(sitemapUrls.has(base + url), 'sitemap contains ' + url);
        const nav = (html.match(/<nav class="dictionary-pagination"[\s\S]*?<\/nav>/) || [''])[0];
        assert.equal(nav.includes('aria-current="page"'), filter.total > 100);
        if (page > 1) assert.match(nav, /rel="prev"/);
        const next = nav.match(/<a [^>]*href="([^"]+)" rel="next"/);
        url = next ? decode(next[1]) : null;
        if (url) {
          const parsed = new URL(url, base);
          if (filter.hsk === 4) assert.equal(parsed.searchParams.get('extra'), '1');
          else if (filter.hsk) assert.equal(parsed.searchParams.get('hsk'), String(filter.hsk));
          assert.equal(Number(parsed.searchParams.get('page')), page + 1);
        }
        page++;
        assert.ok(page < 20);
      }
      assert.equal(seen.length, filter.total, filter.start);
      assert.equal(new Set(seen).size, filter.total, filter.start);
      assert.equal(filterCount(first, filter.start), filter.total, filter.start);
    }
    assert.equal(stats.words, 707);

    for (const hsk of [4, 5, 6]) {
      const res = await fetch(base + '/dictionary/?hsk=' + hsk, { redirect: 'manual' });
      assert.equal(res.status, 301);
      assert.equal(res.headers.get('location'), '/dictionary/?extra=1');
      const followed = await fetch(base + '/dictionary/?hsk=' + hsk + '&page=2');
      assert.equal(followed.status, 200);
      const html = await followed.text();
      assert.equal(links(html).length, 14);
      assert.match(html, /<a class="pill is-active" href="\/dictionary\/\?extra=1">Полезные \(114\)<\/a>/);
      assert.equal(canonical(html), base + '/dictionary/?extra=1&page=2');
    }

    const searchUrl = '/dictionary/?hsk=2&q=' + encodeURIComponent('проверочное слово');
    const search = await (await fetch(base + searchUrl)).text();
    assert.equal(links(search).length, 100);
    assert.match(search, /rel="next"/);
    const nextSearch = decode(search.match(/<a [^>]*href="([^"]+)" rel="next"/)[1]);
    assert.equal(new URL(nextSearch, base).searchParams.get('q'), 'проверочное слово');
    assert.equal(new URL(nextSearch, base).searchParams.get('hsk'), '2');

    const extraSearch = await (await fetch(base + '/dictionary/?extra=1&q=' + encodeURIComponent('проверочное слово'))).text();
    assert.equal(links(extraSearch).length, 100);
    for (const w of links(extraSearch)) assert.ok(db.prepare('SELECT hsk FROM words WHERE slug = ?').get(w).hsk >= 4);

    assert.equal(canonical(await (await fetch(base + '/dictionary/?hsk=2&page=1')).text()), base + '/dictionary/?hsk=2');
    for (const bad of ['0', '-1', 'abc', '1.5', '999', '99999999999999999999']) {
      assert.equal((await fetch(base + '/dictionary/?page=' + bad)).status, 404, bad);
    }
    assert.ok(!sitemap.includes('/dictionary/scheduled'));

    db.prepare("UPDATE words SET publish_at = '2020-01-01T00:00:00.000Z' WHERE slug LIKE 'scheduled%'").run();
    const later = await (await fetch(base + '/dictionary/?extra=1&page=2')).text();
    assert.equal(links(later).length, 16);
    assert.equal(filterCount(later, '/dictionary/?extra=1'), 116);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
