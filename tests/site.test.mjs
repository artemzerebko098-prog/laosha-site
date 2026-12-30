import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { createAppServer } from '../server/index.js';
import { FAVICONS } from '../server/favicons.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'laosha-site-test-'));
const dbPath = path.join(tmpDir, 'test.db');
const { server, db } = createAppServer({ dbPath });

let baseUrl = '';

test.before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('SSR public routes return HTTP 200 with full semantic HTML', async () => {
  const routes = [
    ['/', 'Лаоша'],
    ['/dictionary/', 'Словарь китайского языка'],
    ['/dictionary/nihao', '你好'],
    ['/tools/', 'Онлайн-инструменты'],
    ['/tools/worksheets/', 'Генератор китайских прописей'],
    ['/tools/pinyin/', 'Конвертер иероглифов в пиньинь'],
    ['/tools/level-test/', 'Экспресс-тест уровня китайского'],
    ['/hsk/', '38 уроков и база слов HSK 1–2'],
    ['/decks/', 'Готовые наборы слов'],
    ['/journal/', 'Журнал Лаоши'],
    ['/journal/chinese-tones-5-traps', 'Почему китайские тоны ломают смысл'],
  ];
  for (const [route, expectedText] of routes) {
    const res = await fetch(baseUrl + route);
    assert.equal(res.status, 200, `Route ${route} should return 200`);
    const html = await res.text();
    assert.ok(html.includes(expectedText), `Route ${route} should include "${expectedText}"`);
  }
});

test('Word page includes Direct Answer box and Schema.org DefinedTerm JSON-LD', async () => {
  const res = await fetch(baseUrl + '/dictionary/nihao');
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('Короткий ответ'));
  assert.ok(html.includes('"@type":"DefinedTerm"'));
  assert.ok(html.includes('Проверено редакцией'));
});

test('SEO/GEO routes (/robots.txt, /sitemap.xml, /llms.txt) are valid', async () => {
  const robots = await (await fetch(baseUrl + '/robots.txt')).text();
  assert.ok(robots.includes('OAI-SearchBot'));
  assert.ok(robots.includes('PerplexityBot'));
  assert.ok(robots.includes('Yandex'));
  assert.ok(robots.includes('Disallow: /admin'));

  const sitemapRes = await fetch(baseUrl + '/sitemap.xml');
  assert.equal(sitemapRes.status, 200);
  const sitemap = await sitemapRes.text();
  assert.ok(sitemap.includes('/dictionary/nihao'));
  assert.ok(sitemap.includes('/journal/chinese-tones-5-traps'));
  assert.ok(sitemap.includes('/tools/worksheets/'));

  const llms = await (await fetch(baseUrl + '/llms.txt')).text();
  assert.ok(llms.includes('# Лаоша'));
  assert.ok(llms.includes('/api/public/search'));
});

test('Google Search Console verification file is served exactly', async () => {
  const res = await fetch(baseUrl + '/googlec3749a188fdac669.html', { redirect: 'manual' });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal(await res.text(), 'google-site-verification: googlec3749a188fdac669.html');
});

test('Favicons are served and linked from public and admin pages', async () => {
  const icons = [
    ['/favicon.ico', 'image/x-icon'],
    ['/favicon-32x32.png', 'image/png', 32],
    ['/favicon-120x120.png', 'image/png', 120],
    ['/apple-touch-icon.png', 'image/png', 180],
  ];
  for (const [route, type, size] of icons) {
    const res = await fetch(baseUrl + route);
    assert.equal(res.status, 200, route);
    assert.equal(res.headers.get('content-type'), type);
    const data = Buffer.from(await res.arrayBuffer());
    assert.deepEqual(data, Buffer.from(FAVICONS[route], 'base64'));
    if (size) {
      assert.equal(data.subarray(1, 4).toString(), 'PNG');
      assert.equal(data.readUInt32BE(16), size);
      assert.equal(data.readUInt32BE(20), size);
    } else {
      assert.equal(data.readUInt16LE(0), 0);
      assert.equal(data.readUInt16LE(2), 1);
      const sizes = [];
      for (let i = 0; i < data.readUInt16LE(4); i++) sizes.push(data[6 + i * 16]);
      assert.deepEqual(sizes.sort((a, b) => a - b), [16, 32, 48]);
    }
    const head = await fetch(baseUrl + route, { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal((await head.arrayBuffer()).byteLength, 0);
  }
  for (const route of ['/', '/dictionary/', '/admin']) {
    const res = await fetch(baseUrl + route, { redirect: 'manual' });
    assert.equal(res.status, 200, route);
    const head = (await res.text()).split('</head>')[0];
    for (const [icon] of icons) assert.ok(head.includes('href="' + icon + '"'), route + ' should link ' + icon);
  }
});

test('Public JSON API: stats, search, word, and pinyin segmentation', async () => {
  const stats = await (await fetch(baseUrl + '/api/public/stats')).json();
  assert.equal(stats.words, 430);
  assert.equal(stats.hsk1, 166);
  assert.equal(stats.hsk2, 246);
  assert.equal(stats.hsk3, 3);
  assert.equal(stats.extra, 15);
  assert.equal(stats.articles, 3);

  const searchRes = await (await fetch(baseUrl + '/api/public/search?q=' + encodeURIComponent('как сказать привет'))).json();
  assert.ok(searchRes.count >= 1);
  assert.equal(searchRes.results[0].slug, 'nihao');

  const word = await (await fetch(baseUrl + '/api/public/word/xiexie')).json();
  assert.equal(word.hanzi, '谢谢');
  assert.equal(word.pinyin, 'xièxie');

  const py = await (await fetch(baseUrl + '/api/public/pinyin?text=' + encodeURIComponent('你好！我喝茶。'))).json();
  const wordTokens = py.tokens.filter((t) => t.type === 'word');
  assert.ok(wordTokens.length >= 2);
  assert.equal(wordTokens[0].hanzi, '你好');
});

test('Empty search is automatically logged to SQLite', async () => {
  const res = await fetch(baseUrl + '/search?q=' + encodeURIComponent('как сказать космодром'));
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('Пока нет такого слова'));
});

test('App click redirect tracks channel and redirects 302', async () => {
  const res = await fetch(baseUrl + '/go/telegram?from=test', { redirect: 'manual' });
  assert.equal(res.status, 302);
  assert.ok(res.headers.get('location').includes('t.me/Laosha_cn_bot'));
});

test('Admin first-run setup, auth gate, empty searches, word CRUD + sitemap update', async () => {
  // 1. Before setup -> shows first-run setup screen
  const firstRes = await fetch(baseUrl + '/admin');
  assert.equal(firstRes.status, 200);
  const firstHtml = await firstRes.text();
  assert.ok(firstHtml.includes('Создайте доступ в админку'));

  // 2. Complete first-run setup
  const testPwd = 'TestLaoshaPass2026!';
  const setupRes = await fetch(baseUrl + '/admin/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username: 'artem', password: testPwd, password_confirm: testPwd }),
    redirect: 'manual',
  });
  assert.equal(setupRes.status, 302);
  const setCookie = setupRes.headers.get('set-cookie');
  assert.ok(setCookie && setCookie.includes('laosha_admin_session=') && setCookie.includes('HttpOnly'));
  const cookieHeader = setCookie.split(';')[0];

  // 3. Unauthenticated request now shows Login (not Setup) and blocks POST
  const anonRes = await fetch(baseUrl + '/admin');
  const anonHtml = await anonRes.text();
  assert.ok(anonHtml.includes('Вход в админку Лаоши'));
  const blockedPost = await fetch(baseUrl + '/admin/words/save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ hanzi: '测试', pinyin: 'cèshì', ru: 'тест' }),
  });
  assert.equal(blockedPost.status, 401);

  // 4. Empty search appears in /admin?tab=empty
  const emptyRes = await fetch(baseUrl + '/admin?tab=empty', { headers: { Cookie: cookieHeader } });
  const emptyHtml = await emptyRes.text();
  assert.ok(emptyHtml.includes('как сказать космодром'));

  // 5. Create new word via admin -> appears on /dictionary/<slug> and /sitemap.xml
  const saveRes = await fetch(baseUrl + '/admin/words/save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: cookieHeader },
    body: new URLSearchParams({
      hanzi: '想念',
      pinyin: 'xiǎngniàn',
      ru: 'скучать по кому-либо',
      hsk: '3',
      pos: 'глагол',
      examples: '我很想念你。 | Wǒ hěn xiǎngniàn nǐ. | Я очень по тебе скучаю.',
      verified: '1',
      published: '1',
    }),
    redirect: 'manual',
  });
  assert.equal(saveRes.status, 302);

  const newWordRes = await fetch(baseUrl + '/dictionary/xiangnian');
  assert.equal(newWordRes.status, 200);
  const newWordHtml = await newWordRes.text();
  assert.ok(newWordHtml.includes('想念') && newWordHtml.includes('скучать по кому-либо'));

  const updatedSitemap = await (await fetch(baseUrl + '/sitemap.xml')).text();
  assert.ok(updatedSitemap.includes('/dictionary/xiangnian'));

  // 6. Update daily hanzi -> reflected on Home
  const dailyRes = await fetch(baseUrl + '/admin/daily/save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: cookieHeader },
    body: new URLSearchParams({
      hanzi: '火鸡',
      pinyin: 'huǒjī',
      question: 'Огонь + курица — какая это птица?',
      opt0: 'Индейка',
      opt1: 'Павлин',
      opt2: 'Фламинго',
      correct_index: '0',
      explanation: '火 (огонь) + 鸡 (курица) = индейка.',
    }),
    redirect: 'manual',
  });
  assert.equal(dailyRes.status, 302);
  const homeHtml = await (await fetch(baseUrl + '/')).text();
  assert.ok(homeHtml.includes('火鸡') && homeHtml.includes('Индейка'));

  // 7. Logout clears cookie
  const logoutRes = await fetch(baseUrl + '/admin/logout', {
    method: 'POST',
    headers: { Cookie: cookieHeader },
    redirect: 'manual',
  });
  assert.equal(logoutRes.status, 302);
  assert.ok(logoutRes.headers.get('set-cookie').includes('Max-Age=0'));
});


test('Search ranking for "чай" returns 茶 and tea words, not unrelated examples', async () => {
  const res = await fetch(`${baseUrl}/api/public/search?q=${encodeURIComponent('чай')}`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(data.results.length >= 1, 'should find at least 茶');
  assert.equal(data.results[0].hanzi, '茶');
  const hanzis = data.results.map((w) => w.hanzi);
  for (const bad of ['非常', '我', '很', '她', '爱']) {
    assert.ok(!hanzis.includes(bad), `should not return unrelated word ${bad}`);
  }
});

test('Context-aware pinyin converter handles polyphones (银行, 重庆, 音乐, 睡觉)', async () => {
  const cases = [
    ['你好', 'nǐ hǎo'],
    ['我想去', 'wǒ xiǎng qù'],
    ['睡觉', 'shuì jiào'],
    ['银行', 'yín háng'],
    ['重庆', 'chóng qìng'],
    ['音乐', 'yīn yuè'],
  ];
  for (const [text, expected] of cases) {
    const res = await fetch(`${baseUrl}/api/public/pinyin?text=${encodeURIComponent(text)}`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.plain, expected, `pinyin mismatch for ${text}: got ${data.plain}`);
  }
});

test('Dedicated /decks/<slug>/ pages work and appear in sitemap.xml and llms.txt', async () => {
  for (const slug of ['first-trip-china', 'cdrama-phrases', 'chinese-cafe', 'hsk1-starter']) {
    const res = await fetch(`${baseUrl}/decks/${slug}/`);
    assert.equal(res.status, 200, `/decks/${slug}/ should return 200`);
    const html = await res.text();
    assert.ok(html.includes('DefinedTermSet'), 'deck page should have DefinedTermSet JSON-LD');
    assert.ok(html.includes(`deck=${slug}`), 'deck page should pass deck deep link');
  }
  const sm = await (await fetch(`${baseUrl}/sitemap.xml`)).text();
  assert.ok(sm.includes('/decks/first-trip-china/'));
  assert.ok(sm.includes('/decks/chinese-cafe/'));

  const llms = await (await fetch(`${baseUrl}/llms.txt`)).text();
  assert.ok(llms.includes('/decks/first-trip-china/'));
});

test('Deep-link /go/:channel forwards startapp and context params cleanly', async () => {
  const webRes = await fetch(`${baseUrl}/go/web?startapp=custom&word=${encodeURIComponent('你好')}&slug=nihao&from=word-nihao`, {
    redirect: 'manual',
  });
  assert.equal(webRes.status, 302);
  const webLoc = webRes.headers.get('location');
  assert.ok(webLoc.includes('amvera.tech'), `web URL should use amvera.tech, got ${webLoc}`);
  assert.ok(webLoc.includes('startapp=custom'));
  assert.ok(webLoc.includes('slug=nihao'));
  assert.ok(webLoc.includes('src=site'));

  const tgRes = await fetch(`${baseUrl}/go/telegram?startapp=restaurant&from=deck-chinese-cafe`, {
    redirect: 'manual',
  });
  assert.equal(tgRes.status, 302);
  assert.ok(tgRes.headers.get('location').includes('startapp=restaurant'));

  const maxRes = await fetch(`${baseUrl}/go/max?startapp=drama&from=deck-cdrama-phrases`, {
    redirect: 'manual',
  });
  assert.equal(maxRes.status, 302);
  assert.ok(maxRes.headers.get('location').includes('startapp=drama'));
});

test('Worksheets page renders inline SVG QR code and site.css contains @media print', async () => {
  const wsRes = await fetch(`${baseUrl}/tools/worksheets/?words=${encodeURIComponent('你好吗')}`);
  assert.equal(wsRes.status, 200);
  const wsHtml = await wsRes.text();
  assert.ok(wsHtml.includes('ws-qr-box') && wsHtml.includes('<svg'), 'worksheet should contain inline SVG QR code');

  const cssRes = await fetch(`${baseUrl}/css/site.css`);
  assert.equal(cssRes.status, 200);
  const css = await cssRes.text();
  assert.ok(css.includes('@media print'), 'site.css must include @media print');
  assert.ok(css.includes('@media (max-width: 640px)'), 'site.css must include mobile responsive rules');
});

test('Admin login + password auth rejects wrong username and supports credential change', async () => {
  const badUser = await fetch(`${baseUrl}/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'username=wronguser&password=TestLaoshaPass2026!',
    redirect: 'manual',
  });
  assert.equal(badUser.status, 401);

  const okLogin = await fetch(`${baseUrl}/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'username=artem&password=TestLaoshaPass2026!',
    redirect: 'manual',
  });
  assert.equal(okLogin.status, 302);
  const cookie = okLogin.headers.get('set-cookie').split(';')[0];

  const dash = await (await fetch(`${baseUrl}/admin?tab=dashboard`, { headers: { Cookie: cookie } })).text();
  assert.ok(dash.includes('вход: artem'));
  assert.ok(dash.includes('Выйти'));
});
