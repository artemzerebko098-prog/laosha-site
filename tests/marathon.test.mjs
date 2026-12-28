import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { createAppServer } from '../server/index.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'laosha-marathon-'));
const { server, db } = createAppServer({ dbPath: path.join(tmpDir, 'test.db') });
let baseUrl = '';

test.before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('GET / includes both Yandex verification meta tags', async () => {
  const res = await fetch(`${baseUrl}/`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('<meta name="yandex-verification" content="c9902b616c3292c5" />'));
  assert.ok(html.includes('<meta name="yandex-verification" content="1c734cebc350c04d" />'));
});

test('GET /marathon/ renders game, dynamic OG challenge banner, art WebP assets, and sitemap entry', async () => {
  const page = await fetch(`${baseUrl}/marathon/`);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /Марафон китайского воина/);
  assert.match(html, /marathon-words-data/);
  assert.ok(html.includes(`og:image" content="${baseUrl}/img/warrior-10.webp"`));

  const chal = await fetch(`${baseUrl}/marathon/?level=7&score=17&total=18`);
  assert.equal(chal.status, 200);
  const chalHtml = await chal.text();
  assert.match(chalHtml, /Алый воин/);
  assert.match(chalHtml, /Друг прокачал Лаошу до 7 уровня/);
  assert.ok(chalHtml.includes(`og:image" content="${baseUrl}/img/warrior-7.webp"`));

  const shared = await fetch(`${baseUrl}/shared/marathon.js`);
  assert.equal(shared.status, 200);
  assert.match(await shared.text(), /MARATHON_LEVELS/);

  for (let i = 1; i <= 10; i += 1) {
    const img = await fetch(`${baseUrl}/img/warrior-${i}.webp`);
    assert.equal(img.status, 200);
    assert.equal(img.headers.get('content-type'), 'image/webp');
    const buf = Buffer.from(await img.arrayBuffer());
    assert.ok(buf.length > 5000);
  }

  const sitemap = await fetch(`${baseUrl}/sitemap.xml`);
  assert.equal(sitemap.status, 200);
  assert.ok((await sitemap.text()).includes('/marathon/'));
});

test('site marathon share copies the link when native share is missing or rejected', () => {
  const src = fs.readFileSync(new URL('../public/js/marathon-site.js', import.meta.url), 'utf8');
  assert.match(src, /data-ms-action="start-level"/);
  assert.match(src, /data-ms-action="share"/);
  assert.match(src, /copyPayload/);
  assert.match(src, /execCommand\('copy'\)/);
  assert.doesNotMatch(src, /AbortError'\) \{\s*session\.shareNotice = ''/);
});
