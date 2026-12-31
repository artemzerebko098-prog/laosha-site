import { DICTIONARY_PAGE_SIZE, dictionaryPageUrl } from './dictionary-pages.js';
import { PUBLIC_DECKS } from '../data/seed-content.js';
import { readings } from '../data/readings.js';

/** Fixed last-modified date for static marketing/tool pages. Never "today". */
export const STATIC_CONTENT_DATE = '2026-12-20';

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function getOrigin(req) {
  const proto = (req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = (req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0].trim();
  return `${proto}://${host}`;
}

export function renderRobotsTxt(origin) {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    '',
    'User-agent: Googlebot',
    'Allow: /',
    'Disallow: /admin',
    '',
    'User-agent: Yandex',
    'Allow: /',
    'Disallow: /admin',
    '',
    'User-agent: OAI-SearchBot',
    'Allow: /',
    'Disallow: /admin',
    '',
    'User-agent: PerplexityBot',
    'Allow: /',
    'Disallow: /admin',
    '',
    'User-agent: Applebot',
    'Allow: /',
    'Disallow: /admin',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

function isoDate(value, fallback = STATIC_CONTENT_DATE) {
  const raw = String(value || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  return fallback;
}

function maxDate(dates, fallback = STATIC_CONTENT_DATE) {
  const clean = (dates || []).map((d) => isoDate(d, '')).filter(Boolean).sort();
  return clean.length ? clean[clean.length - 1] : fallback;
}

function wordLastmod(word) {
  return isoDate(word && (word.updated_at || word.publish_at));
}

function articleLastmod(article) {
  return isoDate(article && (article.updated_at || article.publish_at));
}

export function renderSitemapXml(origin, words, articles, decks = PUBLIC_DECKS) {
  const wordDates = (words || []).map(wordLastmod);
  const articleDates = (articles || []).map(articleLastmod);
  const readingDates = readings.map((story) => isoDate(story.updated || story.published || STATIC_CONTENT_DATE));
  const deckDates = (decks || []).map((deck) => {
    const childDates = (deck.wordSlugs || [])
      .map((slug) => (words || []).find((w) => w.slug === slug))
      .filter(Boolean)
      .map(wordLastmod);
    return maxDate([deck.updated, ...childDates], STATIC_CONTENT_DATE);
  });

  const dictionaryHub = maxDate(wordDates);
  const journalHub = maxDate(articleDates);
  const readingHub = maxDate(readingDates);
  const decksHub = maxDate(deckDates);
  const toolsHub = STATIC_CONTENT_DATE;
  const homeDate = maxDate([dictionaryHub, journalHub, readingHub, decksHub, toolsHub, STATIC_CONTENT_DATE]);

  const urls = [
    { loc: `${origin}/`, lastmod: homeDate, priority: '1.0' },
    { loc: `${origin}/dictionary/`, lastmod: dictionaryHub, priority: '0.9' },
    { loc: `${origin}/marathon/`, lastmod: STATIC_CONTENT_DATE, priority: '0.9' },
    { loc: `${origin}/tools/`, lastmod: toolsHub, priority: '0.9' },
    { loc: `${origin}/tools/worksheets/`, lastmod: STATIC_CONTENT_DATE, priority: '0.9' },
    { loc: `${origin}/tools/pinyin/`, lastmod: STATIC_CONTENT_DATE, priority: '0.9' },
    { loc: `${origin}/tools/level-test/`, lastmod: STATIC_CONTENT_DATE, priority: '0.9' },
    { loc: `${origin}/hsk/`, lastmod: maxDate([dictionaryHub, STATIC_CONTENT_DATE]), priority: '0.8' },
    { loc: `${origin}/decks/`, lastmod: decksHub, priority: '0.8' },
    { loc: `${origin}/reading/`, lastmod: readingHub, priority: '0.8' },
    { loc: `${origin}/journal/`, lastmod: journalHub, priority: '0.8' },
  ];

  const dictionarySections = [
    { filter: {}, words: words || [] },
    ...[1, 2, 3].map((hsk) => ({ filter: { hsk }, words: (words || []).filter((w) => Number(w.hsk) === hsk) })),
    { filter: { extra: true }, words: (words || []).filter((w) => Number(w.hsk) >= 4) },
  ];
  for (const section of dictionarySections) {
    for (let offset = 0; offset < section.words.length; offset += DICTIONARY_PAGE_SIZE) {
      const page = offset / DICTIONARY_PAGE_SIZE + 1;
      if (page === 1 && !section.filter.hsk && !section.filter.extra) continue;
      const chunk = section.words.slice(offset, offset + DICTIONARY_PAGE_SIZE);
      urls.push({
        loc: origin + dictionaryPageUrl({ ...section.filter, page }),
        lastmod: maxDate(chunk.map(wordLastmod)),
        priority: '0.7',
      });
    }
  }

  readings.forEach((story, idx) => {
    urls.push({
      loc: `${origin}/reading/${encodeURIComponent(story.slug)}/`,
      lastmod: readingDates[idx],
      priority: '0.7',
    });
  });

  (decks || []).forEach((d, idx) => {
    urls.push({
      loc: `${origin}/decks/${encodeURIComponent(d.slug)}/`,
      lastmod: deckDates[idx],
      priority: '0.8',
    });
  });
  for (const w of words) {
    urls.push({
      loc: `${origin}/dictionary/${encodeURIComponent(w.slug)}`,
      lastmod: wordLastmod(w),
      priority: '0.7',
    });
  }
  for (const a of articles) {
    urls.push({
      loc: `${origin}/journal/${encodeURIComponent(a.slug)}`,
      lastmod: articleLastmod(a),
      priority: '0.7',
    });
  }

  const items = urls
    .map(
      (u) =>
        `  <url><loc>${escapeXml(u.loc)}</loc><lastmod>${escapeXml(u.lastmod)}</lastmod><priority>${u.priority}</priority></url>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</urlset>\n`;
}

export function renderLlmsTxt(origin, stats, decks = PUBLIC_DECKS) {
  const deckLines = decks.map((d) => `- [${d.title}](${origin}/decks/${encodeURIComponent(d.slug)}/): ${d.description}`);
  return [
    '# Лаоша (Laosha)',
    '',
    '> Русскоязычная образовательная платформа для изучения китайского языка: проверенный словарь с пиньинем, озвучкой и примерами, бесплатные онлайн-инструменты (прописи PDF, конвертер пиньиня, тест уровня) и интерактивный тренажёр.',
    '',
    '## Ключевые разделы',
    `- [Главная и поиск](${origin}/): универсальный поиск по иероглифам, пиньиню и русскому переводу, иероглиф дня.`,
    `- [Публичный словарь китайского](${origin}/dictionary/): ${stats.words} проверенных слов (HSK 1: ${stats.hsk1}, HSK 2: ${stats.hsk2}${stats.hsk3 ? `, HSK 3: ${stats.hsk3}` : ''}${stats.extra ? `, полезные: ${stats.extra}` : ''}) с тонами, разбором по иероглифам и примерами.`,
    `- [Генератор прописей PDF](${origin}/tools/worksheets/): создание листов А4 с сетками 田字格 и 米字格 для печати.`,
    `- [Конвертер иероглифов в пиньинь](${origin}/tools/pinyin/): контекстная разбивка китайского текста на пиньинь с цветовой подсветкой тонов и озвучкой.`,
    `- [Экспресс-тест уровня китайского](${origin}/tools/level-test/): 8 вопросов за 1 минуту для оценки уровня HSK.`,
    `- [Обучение и программа HSK 1–2](${origin}/hsk/): структура 38 уроков, словари и путь с нуля.`,
    `- [Тематические наборы слов](${origin}/decks/): готовые колоды для путешествий, кафе, дорам и старта.`,
    ...deckLines,
    `- [Журнал Лаоши](${origin}/journal/): ${stats.articles} коротких разборов про тоны, прописи и живую речь.`,
    '',
    '## Открытые JSON API (только чтение)',
    `- ${origin}/api/public/stats — статистика базы (слова, уровни HSK, статьи).`,
    `- ${origin}/api/public/search?q=чай — поиск по иероглифам, пиньиню и переводу.`,
    `- ${origin}/api/public/word/nihao — карточка слова с примерами и разбором.`,
    `- ${origin}/api/public/pinyin?text=我去银行 — контекстный разбор текста в пиньинь и тоны.`,
    '',
    '## Индексация',
    `- Карта сайта: ${origin}/sitemap.xml`,
    `- Правила для роботов: ${origin}/robots.txt`,
    '',
  ].join('\n');
}
