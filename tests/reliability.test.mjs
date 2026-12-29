import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { createAppServer } from '../server/index.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'laosha-site-rel-'));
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

test('GET /healthz is a fast 200 and does not record a pageview', async () => {
  const before = db.prepare('SELECT COUNT(*) AS c FROM pageviews').get().c;
  const t0 = Date.now();
  const res = await fetch(`${baseUrl}/healthz`);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), 'ok');
  assert.ok(Date.now() - t0 < 1000);
  await new Promise((r) => setImmediate(r));
  const after = db.prepare('SELECT COUNT(*) AS c FROM pageviews').get().c;
  assert.equal(after, before);
});

test('pageviews are still stored after the response', async () => {
  const before = db.prepare('SELECT COUNT(*) AS c FROM pageviews').get().c;
  const res = await fetch(`${baseUrl}/`);
  assert.equal(res.status, 200);
  await new Promise((r) => setTimeout(r, 30));
  const after = db.prepare('SELECT COUNT(*) AS c FROM pageviews').get().c;
  assert.equal(after, before + 1);
});

test('start script does not run npm install at runtime', () => {
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.doesNotMatch(pkg.scripts.start, /npm install/);
  assert.match(pkg.scripts.start, /node .*server\/index\.js/);
});
