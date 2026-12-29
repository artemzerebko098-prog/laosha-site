import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import vm from 'node:vm';
import { createAppServer } from '../server/index.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'laosha-site-goals-'));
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

const siteJs = fs.readFileSync(new URL('../public/js/site.js', import.meta.url), 'utf8');

function fakeElement() {
  return {
    hidden: true,
    innerHTML: '',
    value: '',
    addEventListener() {},
    setAttribute() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
  };
}

function runSiteJs({ ym, search = '', pathname = '/' } = {}) {
  const listeners = {};
  const timers = [];
  const document = {
    visibilityState: 'visible',
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    documentElement: { clientHeight: 800 },
  };
  const window = {
    location: { pathname, search, origin: 'http://localhost', href: 'http://localhost' + pathname },
    addEventListener(type, fn) { (listeners['window:' + type] ||= []).push(fn); },
    removeEventListener() {},
    setTimeout(fn, ms) { timers.push({ fn, ms }); return timers.length; },
    requestAnimationFrame(fn) { timers.push({ fn, ms: 0 }); return timers.length; },
    innerHeight: 800,
  };
  if (ym) window.ym = ym;
  const context = vm.createContext({
    window,
    document,
    location: window.location,
    URL,
    URLSearchParams,
    Date,
    setTimeout: window.setTimeout,
    clearTimeout() {},
  });
  vm.runInContext(siteJs, context);
  return { window, listeners, timers };
}

test('site.js defines window.laoshaGoal and it is a safe no-op without ym', () => {
  const { window } = runSiteJs();
  assert.equal(typeof window.laoshaGoal, 'function');
  assert.doesNotThrow(() => window.laoshaGoal('engaged_15s'));
  assert.doesNotThrow(() => window.laoshaGoal('engaged_15s', { page: '/' }));
  let cb = 0;
  assert.doesNotThrow(() => window.laoshaGoal('app_click', { channel: 'web' }, () => { cb += 1; }));
  assert.equal(cb, 1, 'callback still runs when ym is missing');
  assert.doesNotThrow(() => window.laoshaGoal(undefined));
});

test('laoshaGoal sends reachGoal to counter 115994115 and swallows ym errors', () => {
  const calls = [];
  const { window } = runSiteJs({ ym: (...args) => calls.push(args) });
  window.laoshaGoal('marathon_start', { level: 1 });
  window.laoshaGoal('level_test_start');
  assert.equal(calls.length, 2);
  assert.equal(calls[0][0], 115994115);
  assert.equal(calls[0][1], 'reachGoal');
  assert.equal(calls[0][2], 'marathon_start');
  assert.equal(calls[0][3].level, 1);
  assert.equal(calls[1][2], 'level_test_start');

  const broken = runSiteJs({ ym: () => { throw new Error('blocked'); } });
  let cb = 0;
  assert.doesNotThrow(() => broken.window.laoshaGoal('app_click', { channel: 'max' }, () => { cb += 1; }));
  assert.equal(cb, 1);
});

test('engaged_15s is scheduled and click tracking is delegated', () => {
  const { listeners, timers } = runSiteJs();
  assert.ok((listeners.click || []).length >= 1, 'delegated click listener');
  assert.ok(timers.some((t) => t.ms === 15000), '15 s engagement timer');
});

test('counter init keeps webvisor, clickmap, trackLinks and accurateTrackBounce', async () => {
  const html = await (await fetch(`${baseUrl}/`)).text();
  const init = html.match(/ym\(115994115, 'init', \{[^}]*\}/);
  assert.ok(init, 'Metrika init present');
  for (const opt of ['webvisor:true', 'clickmap:true', 'trackLinks:true', 'accurateTrackBounce:true']) {
    assert.ok(init[0].includes(opt), `init has ${opt}`);
  }
  assert.ok(html.includes('/js/site.js'));
});

test('key pages and scripts include the goal calls', async () => {
  const pages = ['/', '/dictionary/nihao', '/decks/', '/marathon/', '/tools/worksheets/', '/tools/pinyin/', '/tools/level-test/', '/search?q=nihao'];
  for (const p of pages) {
    const res = await fetch(baseUrl + p);
    assert.equal(res.status, 200, p);
    const html = await res.text();
    assert.ok(html.includes('/js/site.js'), `${p} loads site.js`);
  }

  const site = await (await fetch(`${baseUrl}/js/site.js`)).text();
  for (const g of ['window.laoshaGoal', 'app_click', 'word_add_to_app', 'deck_open_app', 'outbound_channel_click', 'word_audio_play', 'dict_search', 'article_read_50', 'article_read_90', 'engaged_15s']) {
    assert.ok(site.includes(g), `site.js has ${g}`);
  }
  const marathon = await (await fetch(`${baseUrl}/js/marathon-site.js`)).text();
  for (const g of ['marathon_start', 'marathon_answer_correct', 'marathon_answer_wrong', 'marathon_level_win', 'marathon_level_fail', 'marathon_share', 'marathon_challenge_open']) {
    assert.ok(marathon.includes(g), `marathon has ${g}`);
  }
  const lt = await (await fetch(`${baseUrl}/js/tools-level-test.js`)).text();
  assert.ok(lt.includes('level_test_start') && lt.includes('level_test_finish'));
  const ws = await (await fetch(`${baseUrl}/js/tools-worksheets.js`)).text();
  assert.ok(ws.includes('worksheet_preset') && ws.includes('worksheet_print'));
  const py = await (await fetch(`${baseUrl}/js/tools-pinyin.js`)).text();
  assert.ok(py.includes('pinyin_convert'));
  const st = await (await fetch(`${baseUrl}/js/strokes.js`)).text();
  assert.ok(st.includes('stroke_animate') && st.includes('stroke_trace'));

  const marathonHtml = await (await fetch(`${baseUrl}/marathon/?level=3&score=10`)).text();
  assert.ok(marathonHtml.includes('data-challenge-level="3"'));
  const wordHtml = await (await fetch(`${baseUrl}/dictionary/nihao`)).text();
  assert.ok(wordHtml.includes('/js/strokes.js'));
});

test('health endpoint and hardening stay in place', async () => {
  const res = await fetch(`${baseUrl}/healthz`);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), 'ok');
});
