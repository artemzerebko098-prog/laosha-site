import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server/index.js';
import { buildRecognizeIndex, paginateWorksheetWords, recognizeText } from '../shared/recognize.js';
import { dictionary } from '../data/seed-dictionary.js';
import { buildDictGraph, characterBreakdown, relatedByCharacter } from '../shared/dict-graph.js';
import { buildShortQuiz } from '../shared/quiz.js';

function startTestServer() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'laosha-recog-'));
  const dbPath = path.join(dir, 'site.db');
  const { server, db } = createAppServer({ dbPath });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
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

const index = buildRecognizeIndex(dictionary);

test('search ranks exact tones first and finds 你好 three ways', async () => {
  const srv = await startTestServer();
  try {
    const ma = await (await fetch(`${srv.baseUrl}/api/public/search?q=m%C7%8E&limit=14`)).json();
    assert.equal(ma.results[0].hanzi, '马');
    for (const [q, hanzi] of [['mā', '妈'], ['má', '麻'], ['mǎ', '马'], ['ma3', '马'], ['mà', '骂']]) {
      const data = await (await fetch(`${srv.baseUrl}/api/public/search?q=${encodeURIComponent(q)}&limit=8`)).json();
      assert.equal(data.results[0].hanzi, hanzi, q);
    }
    for (const q of ['nihao', 'ni hao', 'ni3hao3', 'ni3 hao3', 'привет']) {
      const data = await (await fetch(`${srv.baseUrl}/api/public/search?q=${encodeURIComponent(q)}`)).json();
      assert.equal(data.results[0].hanzi, '你好', q);
    }
    for (const q of ['кошка', 'кошки', 'кот', 'кота']) {
      const data = await (await fetch(`${srv.baseUrl}/api/public/search?q=${encodeURIComponent(q)}`)).json();
      assert.equal(data.results[0].hanzi, '猫', q);
    }
    const bank = await (await fetch(`${srv.baseUrl}/api/public/search?q=${encodeURIComponent('банк')}`)).json();
    assert.equal(bank.results[0].hanzi, '银行');
  } finally {
    await srv.close();
  }
});

test('recognize handles Russian, pinyin, mixed input and ambiguous ma', () => {
  for (const q of ['чай', 'чай, вода, кофе', 'cha', 'chá', 'nihao', 'nǐ hǎo', 'ni3 hao3']) {
    const rec = recognizeText(q, index);
    assert.ok(rec.words.length >= 1, q);
  }
  const mixed = recognizeText('чай nihao 水 谢谢 кофе', index);
  assert.deepEqual(mixed.words.map((w) => w.hanzi), ['茶', '你好', '水', '谢谢', '咖啡']);

  const amb = recognizeText('ma', index);
  assert.ok(amb.ambiguous.length >= 1);
  assert.ok((amb.ambiguous[0].candidates || []).length >= 2);
  assert.equal(amb.words.length, 0);
});

test('whole-word polyphones and erhua stay intact', async () => {
  const srv = await startTestServer();
  try {
    const cases = [
      ['银行', '银行', 'банк', /háng/],
      ['重庆', '重庆', 'Чунцин', /chóng/i],
      ['音乐', '音乐', 'музыка', /yuè/],
      ['快乐', '快乐', 'счастлив', /lè/],
      ['猫头鹰', '猫头鹰', 'сова', /yīng/],
      ['这儿', '这儿', 'здесь', /zhèr/],
    ];
    for (const [text, hanzi, ru, py] of cases) {
      const data = await (await fetch(`${srv.baseUrl}/api/public/pinyin?text=${encodeURIComponent(text)}`)).json();
      const words = data.tokens.filter((t) => t.type === 'word');
      assert.equal(words.length, 1, text);
      assert.equal(words[0].hanzi, hanzi);
      assert.match(words[0].ru, new RegExp(ru));
      assert.match(words[0].pinyin, py);
      assert.doesNotMatch(words[0].ru, /можно/);
    }

    const list = await (await fetch(`${srv.baseUrl}/api/public/pinyin?text=${encodeURIComponent('你好谢谢茶水咖啡银行重庆音乐快乐猫头鹰这儿世界中国学生老师朋友')}`)).json();
    const bank = list.tokens.find((t) => t.hanzi === '银行');
    assert.ok(bank);
    assert.match(bank.pinyin, /háng/);
    assert.equal(bank.ru, 'банк');
    const zher = list.tokens.find((t) => t.hanzi === '这儿');
    assert.equal(zher.pinyin, 'zhèr');
  } finally {
    await srv.close();
  }
});

test('converter detects Russian банк and numbered pinyin', async () => {
  const srv = await startTestServer();
  try {
    const ru = await (await fetch(`${srv.baseUrl}/api/public/pinyin?text=${encodeURIComponent('банк')}`)).json();
    assert.equal(ru.kind, 'ru');
    assert.equal(ru.recognition.words[0].hanzi, '银行');

    const py = await (await fetch(`${srv.baseUrl}/api/public/pinyin?text=${encodeURIComponent('ni3 hao3')}`)).json();
    assert.equal(py.kind, 'pinyin');
    assert.match(py.marked, /nǐ/);
    assert.equal(py.recognition.words[0].hanzi, '你好');

    const unknown = await (await fetch(`${srv.baseUrl}/api/public/pinyin?text=${encodeURIComponent('???')}`)).json();
    assert.equal(unknown.kind, 'unknown');
  } finally {
    await srv.close();
  }
});

test('worksheet pagination keeps words together and preserves 12-row sheets', () => {
  const chars = (n) => Array.from({ length: n }, (_, i) => ({ hanzi: '一', pinyin: 'yī', ru: 'один' }));
  assert.equal(paginateWorksheetWords(chars(1)).length, 1);
  assert.equal(paginateWorksheetWords(chars(12)).length, 1);
  assert.equal(paginateWorksheetWords(chars(13)).length, 2);
  assert.equal(paginateWorksheetWords(chars(15)).length, 2);
  assert.equal(paginateWorksheetWords(chars(24)).length, 2);
  assert.equal(paginateWorksheetWords(chars(25)).length, 3);
  assert.equal(paginateWorksheetWords(chars(26)).length, 3);

  const travel = '你好 谢谢 对不起 请 多少 钱 这儿 哪儿 去 火车站 饭店 机场'
    .split(' ')
    .map((hanzi) => ({ hanzi, pinyin: '', ru: '' }));
  const pages = paginateWorksheetWords(travel);
  const flat = pages.flat();
  const zhe = flat.findIndex((r) => r.char === '这');
  const er = flat.findIndex((r) => r.char === '儿' && flat[r] );
  const erIdx = flat.findIndex((r, i) => r.char === '儿' && flat[i - 1] && flat[i - 1].char === '这');
  assert.ok(erIdx > 0);
  const pageOf = (idx) => pages.findIndex((p) => p.includes(flat[idx]));
  assert.equal(pageOf(zhe), pageOf(erIdx));
});

test('HSK labels are honest and extra words are seeded without overwrite', async () => {
  const srv = await startTestServer();
  try {
    const home = await (await fetch(`${srv.baseUrl}/`)).text();
    assert.doesNotMatch(home, /430<\/strong> проверенных слов HSK 1–2/);
    assert.match(home, /HSK 1: 166/);
    const dict = await (await fetch(`${srv.baseUrl}/dictionary/`)).text();
    assert.match(dict, /HSK 3/);
    assert.match(dict, /Полезные/);
    const bank = await fetch(`${srv.baseUrl}/dictionary/yinhang`);
    assert.equal(bank.status, 200);
    const html = await bank.text();
    assert.match(html, /банк/);
    assert.match(html, /HSK 3/);
  } finally {
    await srv.close();
  }
});

test('connected dictionary for 学生 shows character glosses and real related cards', async () => {
  const graph = buildDictGraph(dictionary.map((w) => ({ ...w, published: true, verified: true })));
  const word = dictionary.find((w) => w.hanzi === '学生');
  const breakdown = characterBreakdown({ ...word, published: true }, graph);
  assert.equal(breakdown.length, 2);
  assert.equal(breakdown[0].char, '学');
  assert.match(breakdown[0].ru, /учить/);
  assert.equal(breakdown[1].char, '生');
  assert.match(breakdown[1].ru, /рожда|жизн/);
  const related = relatedByCharacter({ ...word, published: true }, graph, { limit: 8 });
  const hanzi = related.map((w) => w.hanzi);
  for (const need of ['学校', '学习', '同学']) assert.ok(hanzi.includes(need), need);
  assert.ok(related.every((w) => w.slug));

  const srv = await startTestServer();
  try {
    const html = await (await fetch(`${srv.baseUrl}/dictionary/xuesheng`)).text();
    assert.match(html, /учиться/);
    assert.match(html, /рождаться/);
    assert.match(html, /\/dictionary\/xuexiao/);
    assert.match(html, /\/dictionary\/xuexi/);
    assert.match(html, /\/dictionary\/tongxue/);
    assert.match(html, /data-keep-word/);
  } finally {
    await srv.close();
  }
});

test('articles stay readable without JS and expose known words', async () => {
  const srv = await startTestServer();
  try {
    const html = await (await fetch(`${srv.baseUrl}/journal/chinese-tones-5-traps`)).text();
    assert.match(html, /熊猫/);
    assert.match(html, /data-article-practice/);
    assert.match(html, /zh-tap/);
    assert.match(html, /Канал в MAX|канале/);
    const emptyish = await (await fetch(`${srv.baseUrl}/journal/how-to-practice-hanzi-worksheets`)).text();
    assert.match(emptyish, /data-article-practice/);
    const saved = await fetch(`${srv.baseUrl}/saved/`);
    assert.equal(saved.status, 200);
  } finally {
    await srv.close();
  }
});

test('level test and marathon copy stay cautious and MAX invite is quiet', async () => {
  const srv = await startTestServer();
  try {
    const lt = await (await fetch(`${srv.baseUrl}/js/tools-level-test.js`)).text();
    assert.doesNotMatch(lt, /Уверенный HSK 1–2/);
    assert.match(lt, /Базовая лексика тебе уже знакома/);
    assert.match(lt, /channel_Laosha_cn/);
    const ms = await (await fetch(`${srv.baseUrl}/js/marathon-site.js`)).text();
    assert.match(ms, /practice-missed/);
    assert.match(ms, /channel_Laosha_cn/);
    const home = await (await fetch(`${srv.baseUrl}/`)).text();
    assert.match(home, /t.me\/laosha_cn/);
    assert.match(home, /data-channel-place="footer"/);
  } finally {
    await srv.close();
  }
});

test('short quiz builder is reusable without DOM', () => {
  const quiz = buildShortQuiz(dictionary.slice(0, 8), { size: 4, rng: () => 0.3 });
  assert.equal(quiz.length, 4);
  assert.ok(quiz[0].options.some((o) => o.correct));
});

test('live snapshots can be imported for recognition smoke', async () => {
  const wordsPath = '/home/ubuntu/.cursor/projects/workspace/uploads/live-words_5244.json';
  if (!fs.existsSync(wordsPath)) return;
  const live = JSON.parse(fs.readFileSync(wordsPath, 'utf8'));
  assert.equal(live.length, 420);
  const recIndex = buildRecognizeIndex(live);
  const rec = recognizeText('банк', recIndex);
  assert.equal(rec.words[0].hanzi, '银行');
});
