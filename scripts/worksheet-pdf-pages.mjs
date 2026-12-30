#!/usr/bin/env node
/**
 * Print worksheet pages in headless Chrome and compare PDF page counts
 * with the promised sheet count.
 *
 * Usage:
 *   node scripts/worksheet-pdf-pages.mjs
 *
 * Requires Google Chrome / Chromium. CHROME can override the binary path.
 * Headless Chrome in this environment writes the PDF and then stays alive,
 * so the script waits for a stable file and then stops the browser.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server/index.js';
import { paginateWorksheetWords } from '../shared/recognize.js';

const chrome = process.env.CHROME || '/usr/local/bin/google-chrome';
const counts = [1, 10, 12, 13, 24];

function countPdfPages(file) {
  const buf = fs.readFileSync(file);
  const text = buf.toString('latin1');
  const matches = text.match(/\/Type\s*\/Page(?!s)/g);
  return matches ? matches.length : 0;
}

function charsFor(n) {
  return Array.from({ length: n }, () => '一').join(' ');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function printPdf(url, pdfPath) {
  if (fs.existsSync(pdfPath)) fs.unlinkSync(pdfPath);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'laosha-chrome-'));
  const child = spawn(chrome, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--no-pdf-header-footer',
    '--virtual-time-budget=10000',
    `--user-data-dir=${profile}`,
    `--print-to-pdf=${pdfPath}`,
    url,
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  let lastSize = 0;
  let stable = 0;
  const started = Date.now();
  try {
    while (Date.now() - started < 20000) {
      if (fs.existsSync(pdfPath)) {
        const size = fs.statSync(pdfPath).size;
        if (size > 1000 && size === lastSize) {
          stable += 1;
          if (stable >= 3) break;
        } else {
          stable = 0;
          lastSize = size;
        }
      }
      await sleep(250);
    }
  } finally {
    try { child.kill('SIGKILL'); } catch {}
    await sleep(200);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
  }
  if (!fs.existsSync(pdfPath) || fs.statSync(pdfPath).size < 1000) {
    throw new Error('Chrome did not write ' + pdfPath);
  }
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'laosha-ws-pdf-'));
const { server, db } = createAppServer({ dbPath: path.join(dir, 'site.db') });
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const outDir = process.env.PDF_OUT || path.join(dir, 'pdf');
fs.mkdirSync(outDir, { recursive: true });

let failed = false;
try {
  if (!fs.existsSync(chrome)) {
    throw new Error('Chrome not found at ' + chrome);
  }
  for (const n of counts) {
    const words = Array.from({ length: n }, () => ({ hanzi: '一', pinyin: 'yī', ru: 'один' }));
    const promised = paginateWorksheetWords(words).length;
    const pdfPath = path.join(outDir, `worksheet-${n}.pdf`);
    const url = `${base}/tools/worksheets/?words=${encodeURIComponent(charsFor(n))}`;
    await printPdf(url, pdfPath);
    const pages = countPdfPages(pdfPath);
    const ok = pages === promised;
    console.log(`${n} знаков: обещано ${promised}, PDF ${pages} ${ok ? 'OK' : 'MISMATCH'}`);
    if (!ok) failed = true;
  }
} finally {
  server.close();
  db.close();
  if (!process.env.PDF_OUT) {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
}

if (failed) process.exit(1);
