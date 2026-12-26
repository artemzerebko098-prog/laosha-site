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

export function renderSitemapXml(origin, words, articles) {
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    { loc: `${origin}/`, lastmod: today, priority: '1.0' },
    { loc: `${origin}/dictionary/`, lastmod: today, priority: '0.9' },
    { loc: `${origin}/tools/`, lastmod: today, priority: '0.9' },
    { loc: `${origin}/tools/worksheets/`, lastmod: today, priority: '0.9' },
    { loc: `${origin}/tools/pinyin/`, lastmod: today, priority: '0.9' },
    { loc: `${origin}/tools/level-test/`, lastmod: today, priority: '0.9' },
    { loc: `${origin}/hsk/`, lastmod: today, priority: '0.8' },
    { loc: `${origin}/decks/`, lastmod: today, priority: '0.8' },
    { loc: `${origin}/journal/`, lastmod: today, priority: '0.8' },
  ];

  for (const w of words) {
    urls.push({
      loc: `${origin}/dictionary/${encodeURIComponent(w.slug)}`,
      lastmod: (w.updated_at || today).slice(0, 10),
      priority: '0.7',
    });
  }
  for (const a of articles) {
    urls.push({
      loc: `${origin}/journal/${encodeURIComponent(a.slug)}`,
      lastmod: (a.updated_at || today).slice(0, 10),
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

export function renderLlmsTxt(origin, stats) {
  return [
    '# Лаоша (Laosha)',
    '',
    '> Русскоязычная образовательная платформа для изучения китайского языка: проверенный словарь HSK 1–2 с пиньинем, озвучкой и примерами, бесплатные онлайн-инструменты (прописи PDF, конвертер пиньиня, тест уровня) и интерактивный тренажёр.',
    '',
    '## Ключевые разделы',
    `- [Главная и поиск](${origin}/): универсальный поиск по иероглифам, пиньиню и русскому переводу, иероглиф дня.`,
    `- [Публичный словарь китайского](${origin}/dictionary/): ${stats.words} проверенных слов (HSK 1: ${stats.hsk1}, HSK 2: ${stats.hsk2}) с тонами, разбором по иероглифам и примерами.`,
    `- [Генератор прописей PDF](${origin}/tools/worksheets/): создание листов А4 с сетками 田字格 и 米字格 для печати.`,
    `- [Конвертер иероглифов в пиньинь](${origin}/tools/pinyin/): разбивка китайского текста на слова, тоны с цветовой подсветкой и озвучка.`,
    `- [Тест уровня китайского](${origin}/tools/level-test/): быстрый тест на 8 вопросов для оценки базового уровня HSK 1–2.`,
    `- [Уровни HSK](${origin}/hsk/): структура уровней HSK 1 и HSK 2 и списки слов.`,
    `- [Тематические наборы](${origin}/decks/): подборки слов для поездки в Китай, кафе, дорам и старта с нуля.`,
    `- [Журнал](${origin}/journal/): ${stats.articles} редакторских разборов о тонах, прописях и живой речи.`,
    '',
    '## Публичное JSON API (только чтение)',
    `- ${origin}/api/public/search?q=привет — поиск по словарю`,
    `- ${origin}/api/public/word/nihao — карточка слова в JSON`,
    `- ${origin}/api/public/stats — статистика открытой базы`,
    '',
  ].join('\n');
}

export function websiteJsonLd(origin) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Лаоша — китайский язык',
    url: origin,
    inLanguage: 'ru',
    potentialAction: {
      '@type': 'SearchAction',
      target: `${origin}/search?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };
}

export function wordJsonLd(origin, word) {
  return {
    '@context': 'https://schema.org',
    '@type': 'DefinedTerm',
    name: `${word.hanzi} (${word.pinyin})`,
    alternateName: word.pinyin,
    description: `${word.hanzi} (${word.pinyin}) по-русски означает «${word.ru}». Уровень HSK ${word.hsk}, часть речи: ${word.pos}.`,
    inDefinedTermSet: `${origin}/dictionary/`,
    url: `${origin}/dictionary/${encodeURIComponent(word.slug)}`,
  };
}

export function articleJsonLd(origin, article) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.excerpt,
    inLanguage: 'ru',
    dateModified: article.updated_at,
    author: { '@type': 'Organization', name: 'Лаоша' },
    publisher: { '@type': 'Organization', name: 'Лаоша' },
    mainEntityOfPage: `${origin}/journal/${encodeURIComponent(article.slug)}`,
  };
}

export function toolJsonLd(origin, { name, description, path }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name,
    description,
    applicationCategory: 'EducationalApplication',
    operatingSystem: 'Web',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'RUB' },
    url: `${origin}${path}`,
  };
}
