import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { createAppServer } from '../server/index.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'laosha-strokes-test-'));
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

test('GET /api/strokes/:char returns stroke data for a hanzi', async () => {
  const res = await fetch(`${baseUrl}/api/strokes/${encodeURIComponent('你')}`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /application\/json/);
  assert.match(res.headers.get('cache-control') || '', /max-age=/);
  const data = await res.json();
  assert.equal(data.char, '你');
  assert.equal(data.count, 7);
  assert.equal(data.strokes.length, 7);
  assert.equal(data.medians.length, 7);
});

test('GET /api/strokes/:char rejects non-hanzi and multiple characters', async () => {
  for (const bad of ['abc', '你好', '1', '%20']) {
    const res = await fetch(`${baseUrl}/api/strokes/${bad.includes('%') ? bad : encodeURIComponent(bad)}`);
    assert.equal(res.status, 400, bad);
  }
  const missing = await fetch(`${baseUrl}/api/strokes/${encodeURIComponent('\u{20000}')}`);
  assert.equal(missing.status, 404);
});

test('Hanzi Writer library is served locally', async () => {
  const res = await fetch(`${baseUrl}/vendor/hanzi-writer.min.js`);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /HanziWriter/);
});

test('Word pages include the stroke-by-stroke breakdown', async () => {
  for (const slug of ['nihao', 'xiexie', 'zhongguo']) {
    const res = await fetch(`${baseUrl}/dictionary/${slug}`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /data-stroke-lab/);
    assert.match(html, /Пошаговая раскадровка черт/);
    assert.match(html, /data-stroke-trace/);
    assert.match(html, /data-stroke-tab="1"/);
    assert.match(html, /\/js\/strokes\.js/);
    assert.doesNotMatch(html, /cdn\.jsdelivr|unpkg\.com/);
  }
  const ws = await (await fetch(`${baseUrl}/tools/worksheets/`)).text();
  assert.match(ws, /id="ws-stroke-preview"/);
});
