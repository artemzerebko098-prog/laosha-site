import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createDb,
  getAdminDashboard,
  getArticleBySlug,
  getArticles,
  getDailyHanzi,
  getEmptySearches,
  getPublicStats,
  getPublishedWords,
  getSettings,
  getWordBySlug,
  hideEmptySearch,
  hydrateWord,
  recordAppClick,
  recordPageview,
  searchPublicWords,
  updateDailyHanzi,
  updateSettings,
  upsertArticle,
  upsertWord,
} from './db.js';
import {
  clearSessionCookie,
  createSessionCookie,
  isAdminConfigured,
  isAuthenticatedRequest,
  setAdminPassword,
  verifyAdminPassword,
} from './auth.js';
import { getOrigin, renderLlmsTxt, renderRobotsTxt, renderSitemapXml } from './seo.js';
import {
  renderArticlePage,
  renderDecksPage,
  renderDictionaryIndex,
  renderHomePage,
  renderHskPage,
  renderJournalIndex,
  renderSearchPage,
  renderWordPage,
} from './views/public.js';
import {
  renderLevelTestTool,
  renderPinyinTool,
  renderToolsHub,
  renderWorksheetsTool,
} from './views/tools.js';
import { renderAdminLogin, renderAdminPanel, renderAdminSetup } from './views/admin.js';
import { PUBLIC_DECKS } from '../data/seed-content.js';
import { MASCOTS } from './mascots.js';
import { toneOfSyllable } from '../shared/pinyin.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../public');
const DEFAULT_DB_PATH = process.env.DB_PATH || path.resolve(__dirname, '../data/laosha-site.db');

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
};

function sendHtml(res, status, html, extraHeaders = {}) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', ...extraHeaders });
  res.end(html);
}

function sendJson(res, status, data, extraHeaders = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders });
  res.end(JSON.stringify(data));
}

function sendText(res, status, text, contentType = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': contentType });
  res.end(text);
}

function redirect(res, location, extraHeaders = {}) {
  res.writeHead(302, { Location: location, ...extraHeaders });
  res.end();
}

async function readFormBody(req, maxBytes = 1024 * 256) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      const params = new URLSearchParams(raw);
      const out = {};
      for (const [k, v] of params.entries()) out[k] = v;
      resolve(out);
    });
    req.on('error', reject);
  });
}

function segmentChineseText(db, text) {
  const words = db.prepare('SELECT hanzi, pinyin, ru, slug, hsk FROM words WHERE published = 1').all();
  const byHanzi = new Map();
  let maxLen = 1;
  for (const w of words) {
    if (!byHanzi.has(w.hanzi)) byHanzi.set(w.hanzi, w);
    if (w.hanzi.length > maxLen) maxLen = w.hanzi.length;
  }

  const chars = [...String(text || '').slice(0, 600)];
  const tokens = [];
  let i = 0;
  while (i < chars.length) {
    const ch = chars[i];
    if (!/\p{Script=Han}/u.test(ch)) {
      tokens.push({ type: 'punct', text: ch });
      i += 1;
      continue;
    }
    let matched = null;
    const limit = Math.min(maxLen, chars.length - i);
    for (let len = limit; len >= 1; len -= 1) {
      const slice = chars.slice(i, i + len).join('');
      if (byHanzi.has(slice)) {
        matched = byHanzi.get(slice);
        break;
      }
    }
    if (matched) {
      const syls = matched.pinyin.split(/\s+/).filter(Boolean);
      const tones = syls.map((s) => toneOfSyllable(s));
      tokens.push({
        type: 'word',
        hanzi: matched.hanzi,
        pinyin: matched.pinyin,
        tones,
        ru: matched.ru,
        slug: matched.slug,
        hsk: matched.hsk,
      });
      i += [...matched.hanzi].length;
    } else {
      tokens.push({ type: 'unknown', hanzi: ch, pinyin: '—', tones: [0], ru: '' });
      i += 1;
    }
  }
  return tokens;
}

export function createAppServer({ dbPath = DEFAULT_DB_PATH } = {}) {
  const db = createDb(dbPath);

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      const pathname = url.pathname;
      const origin = getOrigin(req);
      const isSecure = (req.headers['x-forwarded-proto'] || '').includes('https');

      // Static files
      if (req.method === 'GET' && (pathname.startsWith('/css/') || pathname.startsWith('/js/') || pathname.startsWith('/img/'))) {
        const safePath = path.normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, '');
        const filePath = path.join(PUBLIC_DIR, safePath);
        if (filePath.startsWith(PUBLIC_DIR) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
          const ext = path.extname(filePath).toLowerCase();
          res.writeHead(200, {
            'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
            'Cache-Control': 'public, max-age=3600',
          });
          fs.createReadStream(filePath).pipe(res);
          return;
        }
        if (MASCOTS[pathname]) {
          res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' });
          res.end(Buffer.from(MASCOTS[pathname], 'base64'));
          return;
        }
        sendText(res, 404, 'Not found');
        return;
      }

      // SEO & AI Discovery routes
      if (req.method === 'GET' && pathname === '/robots.txt') {
        sendText(res, 200, renderRobotsTxt(origin));
        return;
      }
      if (req.method === 'GET' && pathname === '/sitemap.xml') {
        const { words } = getPublishedWords(db, { limit: 10000 });
        const articles = getArticles(db, { onlyPublished: true });
        sendText(res, 200, renderSitemapXml(origin, words, articles), 'application/xml; charset=utf-8');
        return;
      }
      if (req.method === 'GET' && pathname === '/llms.txt') {
        const stats = getPublicStats(db);
        sendText(res, 200, renderLlmsTxt(origin, stats), 'text/markdown; charset=utf-8');
        return;
      }

      // Public JSON API
      if (req.method === 'GET' && pathname === '/api/public/stats') {
        sendJson(res, 200, getPublicStats(db));
        return;
      }
      if (req.method === 'GET' && pathname === '/api/public/search') {
        const q = url.searchParams.get('q') || '';
        const logEmpty = url.searchParams.get('log') === '1';
        const limit = Math.min(40, Math.max(1, Number(url.searchParams.get('limit')) || 12));
        const results = searchPublicWords(db, q, { limit, logEmpty });
        sendJson(res, 200, {
          query: q,
          count: results.length,
          results: results.map((w) => ({
            slug: w.slug,
            hanzi: w.hanzi,
            pinyin: w.pinyin,
            ru: w.ru,
            hsk: w.hsk,
            pos: w.pos,
            url: `/dictionary/${encodeURIComponent(w.slug)}`,
          })),
        });
        return;
      }
      if (req.method === 'GET' && pathname.startsWith('/api/public/word/')) {
        const slug = decodeURIComponent(pathname.slice('/api/public/word/'.length));
        const word = getWordBySlug(db, slug);
        if (!word) {
          sendJson(res, 404, { error: 'Word not found' });
          return;
        }
        sendJson(res, 200, word);
        return;
      }
      if (req.method === 'GET' && pathname === '/api/public/pinyin') {
        const text = url.searchParams.get('text') || '';
        const tokens = segmentChineseText(db, text);
        sendJson(res, 200, { text, tokens });
        return;
      }

      // App click tracking redirects
      if (req.method === 'GET' && pathname.startsWith('/go/')) {
        const channel = pathname.slice(4).toLowerCase();
        const settings = getSettings(db);
        const from = url.searchParams.get('from') || '/';
        const targets = {
          web: settings.app_web_url,
          telegram: settings.app_tg_url,
          max: settings.app_max_url,
        };
        if (targets[channel]) {
          recordAppClick(db, channel, from);
          redirect(res, targets[channel]);
          return;
        }
      }

      // Admin routes
      if (pathname === '/admin' || pathname.startsWith('/admin/')) {
        if (req.method === 'POST' && pathname === '/admin/setup') {
          if (isAdminConfigured(db)) {
            redirect(res, '/admin');
            return;
          }
          const form = await readFormBody(req);
          if (!form.password || form.password.length < 8) {
            sendHtml(res, 400, renderAdminSetup({ error: 'Пароль должен быть не короче 8 символов.' }));
            return;
          }
          if (form.password !== form.password_confirm) {
            sendHtml(res, 400, renderAdminSetup({ error: 'Пароли не совпадают.' }));
            return;
          }
          setAdminPassword(db, form.password);
          redirect(res, '/admin?tab=dashboard&flash=ok', {
            'Set-Cookie': createSessionCookie(db, isSecure),
          });
          return;
        }

        if (req.method === 'POST' && pathname === '/admin/login') {
          if (!isAdminConfigured(db)) {
            redirect(res, '/admin');
            return;
          }
          const form = await readFormBody(req);
          if (!verifyAdminPassword(db, form.password)) {
            sendHtml(res, 401, renderAdminLogin({ error: 'Неверный пароль.' }));
            return;
          }
          redirect(res, '/admin?tab=dashboard', {
            'Set-Cookie': createSessionCookie(db, isSecure),
          });
          return;
        }

        if (req.method === 'POST' && pathname === '/admin/logout') {
          redirect(res, '/admin', { 'Set-Cookie': clearSessionCookie() });
          return;
        }

        // Gate everything else under /admin
        if (!isAdminConfigured(db)) {
          sendHtml(res, 200, renderAdminSetup({}));
          return;
        }
        if (!isAuthenticatedRequest(db, req)) {
          if (req.method === 'POST') {
            sendText(res, 401, 'Unauthorized');
            return;
          }
          sendHtml(res, 200, renderAdminLogin({}));
          return;
        }

        if (req.method === 'POST' && pathname === '/admin/empty/hide') {
          const form = await readFormBody(req);
          hideEmptySearch(db, form.id);
          redirect(res, '/admin?tab=empty&flash=' + encodeURIComponent('Запрос скрыт'));
          return;
        }

        if (req.method === 'POST' && pathname === '/admin/words/save') {
          const form = await readFormBody(req);
          const examples = String(form.examples || '')
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line) => {
              const [zh = '', py = '', ru = ''] = line.split('|').map((s) => s.trim());
              return { zh, py, ru };
            })
            .filter((e) => e.zh);
          try {
            const saved = upsertWord(db, {
              id: form.id ? Number(form.id) : null,
              slug: form.slug || '',
              hanzi: form.hanzi,
              pinyin: form.pinyin,
              ru: form.ru,
              hsk: Number(form.hsk) || 1,
              pos: form.pos || 'слово',
              notes: form.notes || '',
              examples,
              verified: form.verified === '1',
              published: form.published === '1',
            });
            redirect(res, '/admin?tab=words&flash=' + encodeURIComponent(`Сохранено слово ${saved.hanzi} (/dictionary/${saved.slug})`));
          } catch (err) {
            redirect(res, '/admin?tab=words&error=' + encodeURIComponent(err.message));
          }
          return;
        }

        if (req.method === 'POST' && pathname === '/admin/daily/save') {
          const form = await readFormBody(req);
          updateDailyHanzi(db, {
            hanzi: form.hanzi,
            pinyin: form.pinyin,
            question: form.question,
            options: [form.opt0, form.opt1, form.opt2],
            correct_index: Number(form.correct_index) || 0,
            explanation: form.explanation,
          });
          redirect(res, '/admin?tab=content&flash=' + encodeURIComponent('Иероглиф дня обновлён'));
          return;
        }

        if (req.method === 'POST' && pathname === '/admin/articles/save') {
          const form = await readFormBody(req);
          try {
            const art = upsertArticle(db, {
              id: form.id ? Number(form.id) : null,
              slug: form.slug,
              title: form.title,
              excerpt: form.excerpt,
              body: form.body,
              tag: form.tag,
              read_minutes: Number(form.read_minutes) || 3,
              verified: form.verified === '1',
              published: form.published === '1',
            });
            redirect(res, '/admin?tab=content&flash=' + encodeURIComponent(`Статья «${art.title}» сохранена`));
          } catch (err) {
            redirect(res, '/admin?tab=content&error=' + encodeURIComponent(err.message));
          }
          return;
        }

        if (req.method === 'POST' && pathname === '/admin/settings/save') {
          const form = await readFormBody(req);
          updateSettings(db, {
            hero_title: form.hero_title,
            hero_subtitle: form.hero_subtitle,
            app_web_url: form.app_web_url,
            app_tg_url: form.app_tg_url,
            app_max_url: form.app_max_url,
            tg_channel_url: form.tg_channel_url,
          });
          redirect(res, '/admin?tab=settings&flash=' + encodeURIComponent('Настройки сохранены'));
          return;
        }

        // Render /admin panel
        const tab = url.searchParams.get('tab') || 'dashboard';
        const flash = url.searchParams.get('flash') === 'ok' ? 'Пароль установлен. Добро пожаловать!' : (url.searchParams.get('flash') || '');
        const error = url.searchParams.get('error') || '';
        const wordSearch = url.searchParams.get('q') || '';
        const editId = url.searchParams.get('edit');
        const editArticleId = url.searchParams.get('editArticle');
        const prefillQuery = url.searchParams.get('prefill') || '';

        const allAdminWords = db.prepare('SELECT * FROM words ORDER BY id DESC').all().map(hydrateWord);
        const filteredWords = wordSearch
          ? allAdminWords.filter((w) =>
              w.hanzi.includes(wordSearch) ||
              w.plain.includes(wordSearch.toLowerCase()) ||
              w.ru.toLowerCase().includes(wordSearch.toLowerCase()),
            ).slice(0, 60)
          : allAdminWords.slice(0, 40);

        const editWord = editId ? hydrateWord(db.prepare('SELECT * FROM words WHERE id = ?').get(Number(editId))) : null;
        const editArticle = editArticleId ? db.prepare('SELECT * FROM articles WHERE id = ?').get(Number(editArticleId)) : null;

        sendHtml(
          res,
          200,
          renderAdminPanel({
            tab,
            flash,
            error,
            dashboard: getAdminDashboard(db),
            emptySearches: getEmptySearches(db),
            words: filteredWords,
            wordSearch,
            editWord,
            prefillQuery,
            articles: getArticles(db, { onlyPublished: false }),
            editArticle,
            daily: getDailyHanzi(db),
            settings: getSettings(db),
          }),
        );
        return;
      }

      // Public SSR Routes
      if (req.method === 'GET' && pathname === '/') {
        recordPageview(db, '/');
        const settings = getSettings(db);
        const stats = getPublicStats(db);
        const daily = getDailyHanzi(db);
        const articles = getArticles(db, { onlyPublished: true });
        const featuredSlugs = ['nihao', 'xiexie', 'laoshi', 'cha', 'xihuan', 'pengyou', 'zhongguo', 'xuexi'];
        const featuredWords = featuredSlugs.map((s) => getWordBySlug(db, s)).filter(Boolean);
        sendHtml(res, 200, renderHomePage({ origin, settings, stats, daily, articles, featuredWords }));
        return;
      }

      if (req.method === 'GET' && pathname === '/search') {
        recordPageview(db, '/search');
        const query = (url.searchParams.get('q') || '').trim();
        const results = query ? searchPublicWords(db, query, { limit: 36, logEmpty: true }) : [];
        sendHtml(res, 200, renderSearchPage({ origin, query, results }));
        return;
      }

      if (req.method === 'GET' && (pathname === '/dictionary' || pathname === '/dictionary/')) {
        recordPageview(db, '/dictionary/');
        const hskParam = Number(url.searchParams.get('hsk')) || null;
        const q = (url.searchParams.get('q') || '').trim();
        const stats = getPublicStats(db);
        const { words, total } = getPublishedWords(db, { hsk: hskParam, q, limit: 500 });
        if (q && words.length === 0) {
          searchPublicWords(db, q, { limit: 1, logEmpty: true });
        }
        sendHtml(res, 200, renderDictionaryIndex({ origin, words, total, hsk: hskParam, q, stats }));
        return;
      }

      if (req.method === 'GET' && pathname.startsWith('/dictionary/')) {
        const slug = decodeURIComponent(pathname.slice('/dictionary/'.length)).replace(/\/$/, '');
        const word = getWordBySlug(db, slug);
        if (!word) {
          sendHtml(res, 404, renderSearchPage({ origin, query: slug, results: [] }));
          return;
        }
        recordPageview(db, `/dictionary/${word.slug}`);
        const relatedRows = db
          .prepare('SELECT * FROM words WHERE published = 1 AND hsk = ? AND id != ? ORDER BY ABS(id - ?) ASC LIMIT 6')
          .all(word.hsk, word.id, word.id)
          .map(hydrateWord);
        sendHtml(res, 200, renderWordPage({ origin, word, related: relatedRows }));
        return;
      }

      if (req.method === 'GET' && (pathname === '/tools' || pathname === '/tools/')) {
        recordPageview(db, '/tools/');
        sendHtml(res, 200, renderToolsHub({ origin }));
        return;
      }

      if (req.method === 'GET' && (pathname === '/tools/worksheets' || pathname === '/tools/worksheets/')) {
        recordPageview(db, '/tools/worksheets/');
        const initialWords = url.searchParams.get('words') || '';
        const initialPreset = url.searchParams.get('preset') || '';
        sendHtml(res, 200, renderWorksheetsTool({ origin, initialWords, initialPreset }));
        return;
      }

      if (req.method === 'GET' && (pathname === '/tools/pinyin' || pathname === '/tools/pinyin/')) {
        recordPageview(db, '/tools/pinyin/');
        sendHtml(res, 200, renderPinyinTool({ origin }));
        return;
      }

      if (req.method === 'GET' && (pathname === '/tools/level-test' || pathname === '/tools/level-test/')) {
        recordPageview(db, '/tools/level-test/');
        sendHtml(res, 200, renderLevelTestTool({ origin }));
        return;
      }

      if (req.method === 'GET' && (pathname === '/hsk' || pathname === '/hsk/')) {
        recordPageview(db, '/hsk/');
        const stats = getPublicStats(db);
        const hsk1Sample = getPublishedWords(db, { hsk: 1, limit: 12 }).words;
        const hsk2Sample = getPublishedWords(db, { hsk: 2, limit: 12 }).words;
        sendHtml(res, 200, renderHskPage({ origin, stats, hsk1Sample, hsk2Sample }));
        return;
      }

      if (req.method === 'GET' && (pathname === '/decks' || pathname === '/decks/')) {
        recordPageview(db, '/decks/');
        const decks = PUBLIC_DECKS.map((d) => ({
          ...d,
          words: d.wordSlugs.map((s) => getWordBySlug(db, s)).filter(Boolean),
        }));
        sendHtml(res, 200, renderDecksPage({ origin, decks }));
        return;
      }

      if (req.method === 'GET' && (pathname === '/journal' || pathname === '/journal/')) {
        recordPageview(db, '/journal/');
        const articles = getArticles(db, { onlyPublished: true });
        sendHtml(res, 200, renderJournalIndex({ origin, articles }));
        return;
      }

      if (req.method === 'GET' && pathname.startsWith('/journal/')) {
        const slug = decodeURIComponent(pathname.slice('/journal/'.length)).replace(/\/$/, '');
        const article = getArticleBySlug(db, slug);
        if (!article) {
          sendText(res, 404, 'Статья не найдена');
          return;
        }
        recordPageview(db, `/journal/${article.slug}`);
        const otherArticles = getArticles(db, { onlyPublished: true }).filter((a) => a.slug !== article.slug);
        sendHtml(res, 200, renderArticlePage({ origin, article, otherArticles }));
        return;
      }

      sendText(res, 404, 'Страница не найдена');
    } catch (err) {
      console.error('Server error:', err);
      sendText(res, 500, 'Внутренняя ошибка сервера');
    }
  });

  return { server, db };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT) || 3080;
  const { server } = createAppServer();
  server.listen(port, '0.0.0.0', () => {
    console.log(`Laosha Site listening on http://0.0.0.0:${port}`);
  });
}
