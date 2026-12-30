#!/usr/bin/env node
/**
 * Optional browser smoke suite. Not installed or run in production.
 * Usage: node scripts/browser-smoke.mjs [baseUrl]
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server/index.js';

const chrome = process.env.CHROME || '/usr/local/bin/google-chrome';
const outDir = process.env.SMOKE_OUT || '/tmp/laosha-smoke';
fs.mkdirSync(outDir, { recursive: true });

function runChrome(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(chrome, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    child.stderr.on('data', (d) => { err += d; });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(err || `chrome ${code}`))));
  });
}

async function shot(url, file, width, height) {
  await runChrome([
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    `--window-size=${width},${height}`,
    `--screenshot=${file}`,
    url,
  ]);
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'laosha-smoke-db-'));
const { server, db } = createAppServer({ dbPath: path.join(dir, 'site.db') });
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const pages = [
  ['home', `${base}/`],
  ['search', `${base}/search?q=${encodeURIComponent('mǎ')}`],
  ['worksheets', `${base}/tools/worksheets/?words=${encodeURIComponent('чай nihao 水')}`],
  ['word', `${base}/dictionary/xuesheng`],
  ['article', `${base}/journal/chinese-tones-5-traps`],
  ['level', `${base}/tools/level-test/`],
  ['marathon', `${base}/marathon/`],
  ['pinyin', `${base}/tools/pinyin/?text=${encodeURIComponent('банк')}`],
];

try {
  for (const [name, url] of pages) {
    await shot(url, path.join(outDir, `${name}-390.png`), 390, 844);
    await shot(url, path.join(outDir, `${name}-1280.png`), 1280, 800);
  }
  console.log('smoke screenshots in', outDir);
} finally {
  server.close();
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
}
