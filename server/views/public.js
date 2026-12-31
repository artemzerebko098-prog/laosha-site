import { DICTIONARY_PAGE_SIZE, dictionaryPageUrl } from '../dictionary-pages.js';
import { esc, formatRuDate, pluralRu, renderLayout, renderMarkdownLite, renderMaxInvite } from './layout.js';
import { pinyinPerCharacter } from '../../shared/pinyin.js';
import { loadStrokeData } from '../strokes.js';

function levelBadge(hsk) {
  const n = Number(hsk) || 0;
  if (n >= 4) return 'полезное';
  return `HSK ${n}`;
}

function statsBreakdown(stats) {
  const parts = [`HSK 1: ${stats.hsk1}`, `HSK 2: ${stats.hsk2}`];
  if (stats.hsk3) parts.push(`HSK 3: ${stats.hsk3}`);
  if (stats.extra) parts.push(`полезные: ${stats.extra}`);
  return parts.join(' · ');
}

function annotateArticleHtml(html, annotate) {
  if (typeof annotate !== 'function') return html;
  return String(html || '').replace(/(<[^>]+>)|([^<]+)/g, (all, tag, text) => {
    if (tag) return tag;
    return annotate(text)
      .map((part) => {
        if (part.type !== 'word') return esc(part.text || '');
        const attrs = ` class="zh-tap" data-zh="${esc(part.hanzi)}" data-py="${esc(part.pinyin)}" data-ru="${esc(part.ru)}" data-slug="${esc(part.slug || '')}"`;
        if (part.slug) return `<a href="/dictionary/${encodeURIComponent(part.slug)}"${attrs}>${esc(part.hanzi)}</a>`;
        return `<span${attrs}>${esc(part.hanzi)}</span>`;
      })
      .join('');
  });
}

function collectArticleWords(article, annotate) {
  if (typeof annotate !== 'function') return [];
  const text = `${article.title}\n${article.excerpt}\n${article.body}`;
  const seen = new Set();
  const words = [];
  for (const part of annotate(text)) {
    if (part.type !== 'word' || !part.ru || seen.has(part.hanzi)) continue;
    seen.add(part.hanzi);
    words.push(part);
  }
  return words;
}

function wordJsonLd(origin, word) {
  return {
    '@context': 'https://schema.org',
    '@type': 'DefinedTerm',
    name: `${word.hanzi} (${word.pinyin})`,
    termCode: word.hanzi,
    description: `Китайское слово ${word.hanzi} (${word.pinyin}) переводится на русский как «${word.ru}». Уровень HSK ${word.hsk}.`,
    inDefinedTermSet: `${origin}/dictionary/`,
    url: `${origin}/dictionary/${encodeURIComponent(word.slug)}`,
  };
}

function deckJsonLd(origin, deck) {
  return {
    '@context': 'https://schema.org',
    '@type': 'DefinedTermSet',
    name: `${deck.title} — набор китайских слов Лаоша`,
    description: deck.description,
    url: `${origin}/decks/${encodeURIComponent(deck.slug)}/`,
    hasDefinedTerm: deck.words.map((w) => ({
      '@type': 'DefinedTerm',
      name: `${w.hanzi} (${w.pinyin})`,
      description: w.ru,
      url: `${origin}/dictionary/${encodeURIComponent(w.slug)}`,
    })),
  };
}

function articleJsonLd(origin, article) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.excerpt,
    dateModified: article.updated_at,
    author: { '@type': 'Organization', name: 'Редакция Лаоши' },
    publisher: { '@type': 'Organization', name: 'Лаоша', url: origin },
    mainEntityOfPage: `${origin}/journal/${encodeURIComponent(article.slug)}`,
  };
}

function tianGridSvg(char) {
  return `<svg class="tian-grid-svg" viewBox="0 0 100 100" aria-hidden="true">
    <rect x="2" y="2" width="96" height="96" rx="6" fill="#FFFFFF" stroke="#D8D2C5" stroke-width="2" />
    <line x1="50" y1="2" x2="50" y2="98" stroke="#E5E0D6" stroke-width="1.2" stroke-dasharray="4 4" />
    <line x1="2" y1="50" x2="98" y2="50" stroke="#E5E0D6" stroke-width="1.2" stroke-dasharray="4 4" />
    <line x1="2" y1="2" x2="98" y2="98" stroke="#EFECE4" stroke-width="1" stroke-dasharray="3 4" />
    <line x1="98" y1="2" x2="2" y2="98" stroke="#EFECE4" stroke-width="1" stroke-dasharray="3 4" />
    <text x="50" y="72" text-anchor="middle" font-size="60" font-family="'Noto Sans SC', sans-serif" fill="#111318">${esc(char)}</text>
  </svg>`;
}

export function renderHomePage({ origin, settings, stats, daily, articles, featuredWords, popularWords = [], decks = [] }) {
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'Лаоша — китайский язык с нуля',
      url: origin,
      potentialAction: {
        '@type': 'SearchAction',
        target: `${origin}/search?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'Лаоша',
      url: origin,
    },
  ];

  const popularStrip = popularWords.length ? popularWords : featuredWords.slice(0, 8);

  const body = `
    <section class="hero">
      <div class="container hero-grid">
        <div class="hero-copy">
          <div class="eyebrow">Китайский без зубрежки · словарь, инструменты и тренажёр</div>
          <h1 class="hero-title">${esc(settings.hero_title)}</h1>
          <p class="hero-sub">${esc(settings.hero_subtitle)}</p>

          <form class="hero-search" action="/search" method="GET" role="search" data-live-search>
            <input
              type="search"
              name="q"
              placeholder="Найти слово: 你好, nihao или чай..."
              autocomplete="off"
              aria-label="Поиск по словарю Лаоши"
            />
            <button type="submit" class="btn btn-primary">Найти</button>
            <div class="search-dropdown" data-search-dropdown hidden></div>
          </form>

          <div class="hero-cta-row">
            <a class="btn btn-primary" href="/go/web?startapp=quiz&from=hero" target="_blank" rel="noopener">Начать бесплатно в тренажёре</a>
            <a class="btn btn-outline" href="/tools/">Словарь и инструменты</a>
          </div>

          <div class="hero-stats-inline">
            <span><strong>${stats.words}</strong> ${pluralRu(stats.words, 'проверенное слово', 'проверенных слова', 'проверенных слов')} · ${statsBreakdown(stats)}</span>
            <span class="dot-sep">·</span>
            <span><strong>38</strong> коротких уроков в приложении</span>
            <span class="dot-sep">·</span>
            <span><strong>3</strong> бесплатных инструмента</span>
          </div>
        </div>

        <div class="hero-mascot-stage" aria-label="Журавль Лаоша с чашкой чая">
          <div class="mascot-aura" aria-hidden="true"></div>
          <svg class="tea-steam" viewBox="0 0 80 60" aria-hidden="true">
            <path class="steam-line s1" d="M22 54 C16 40, 28 28, 22 10" fill="none" stroke="#D8B16B" stroke-width="2.5" stroke-linecap="round" />
            <path class="steam-line s2" d="M40 56 C34 40, 48 26, 40 6" fill="none" stroke="#EF604E" stroke-width="2.5" stroke-linecap="round" />
            <path class="steam-line s3" d="M58 54 C52 40, 64 28, 58 12" fill="none" stroke="#338568" stroke-width="2.5" stroke-linecap="round" />
          </svg>
          <img class="hero-mascot-open" src="/img/laosha-tea.png" alt="Журавль Лаоша с чашкой чая" width="320" height="320" />
          <div class="mascot-floating-chip">
            <span class="zh">你好!</span>
            <span>Учимся по 5 минут в день</span>
          </div>
        </div>
      </div>

      ${popularStrip.length ? `
      <div class="container">
        <div class="popular-strip">
          <span class="popular-label">Часто ищут:</span>
          <div class="popular-pills">
            ${popularStrip
              .map(
                (w) => `<a class="popular-pill" href="/dictionary/${encodeURIComponent(w.slug)}">
                  <span class="zh">${esc(w.hanzi)}</span>
                  <span class="popular-pill-ru">${esc(w.ru.split(/[;,]/)[0])}</span>
                </a>`,
              )
              .join('')}
          </div>
        </div>
      </div>` : ''}
    </section>

    <section class="section section-alt">
      <div class="container">
        <div class="section-head">
          <div>
            <div class="eyebrow">Попробуй прямо сейчас</div>
            <h2>Слово дня</h2>
          </div>
          <a class="section-link" href="/dictionary/">Открыть весь словарь (${stats.words}) →</a>
        </div>

        <div class="daily-card" data-daily-quiz data-correct="${daily.correct_index}">
          <div class="daily-hanzi-col">
            <div class="daily-hanzi zh">${esc(daily.hanzi)}</div>
            <div class="daily-pinyin">${esc(daily.pinyin)}</div>
            <button class="btn-audio" type="button" data-speak="${esc(daily.hanzi)}">▶ Послушать произношение</button>
          </div>
          <div class="daily-quiz-col">
            <p class="daily-question">${esc(daily.question)}</p>
            <div class="daily-options">
              ${daily.options
                .map(
                  (opt, idx) =>
                    `<button class="quiz-option" type="button" data-quiz-opt="${idx}">${esc(opt)}</button>`,
                )
                .join('')}
            </div>
            <div class="daily-feedback" data-quiz-feedback hidden>
              <strong></strong>
              <p>${esc(daily.explanation)}</p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div>
            <div class="eyebrow">Выбери свой сценарий</div>
            <h2>С чего начать китайский сегодня</h2>
          </div>
        </div>

        <div class="grid-3">
          <a class="goal-card" href="/decks/hsk1-starter/">
            <span class="pill pill-green">Старт с нуля</span>
            <h3>С нуля за 5 минут в день</h3>
            <p>12 первых опорных слов, из которых уже сегодня соберёшь живые фразы о себе и простые вопросы.</p>
            <span class="tool-link">Открыть стартовый набор →</span>
          </a>

          <a class="goal-card" href="/decks/first-trip-china/">
            <span class="pill pill-coral">В дорогу</span>
            <h3>В поездку и кафе в Китае</h3>
            <p>Фразы, которые реально выручают на кассе, в метро, отеле и когда нужно заказать еду без жестов.</p>
            <span class="tool-link">Открыть набор путешественника →</span>
          </a>

          <a class="goal-card" href="/hsk/">
            <span class="pill pill-ink">HSK 1–2</span>
            <h3>Подготовка к HSK 1–2</h3>
            <p>38 структурированных уроков, ${stats.hsk12} ${pluralRu(stats.hsk12, 'слово', 'слова', 'слов')} HSK 1–2, прописи А4 и быстрый тест уровня.</p>
            <span class="tool-link">Смотреть программу HSK →</span>
          </a>
        </div>
      </div>
    </section>

    <section class="section section-alt">
      <div class="container">
        <div class="section-head">
          <div>
            <div class="eyebrow">Бесплатно и без регистрации</div>
            <h2>Инструменты, которые экономят часы</h2>
          </div>
          <a class="section-link" href="/tools/">Все инструменты →</a>
        </div>

        <div class="grid-3">
          <a class="tool-card" href="/tools/worksheets/">
            <div class="tool-icon">田</div>
            <h3>Генератор прописей PDF</h3>
            <p>Собери чистый лист А4 с сетками 田字格 и 米字格, пиньинем и QR-кодом для печати.</p>
            <span class="tool-link">Сделать прописи →</span>
          </a>

          <a class="tool-card" href="/tools/pinyin/">
            <div class="tool-icon">ā</div>
            <h3>Конвертер в пиньинь</h3>
            <p>Вставь китайский текст — покажем точный пиньинь с учётом контекста, цвета тонов и озвучку.</p>
            <span class="tool-link">Разобрать текст →</span>
          </a>

          <a class="tool-card" href="/tools/level-test/">
            <div class="tool-icon">HSK</div>
            <h3>Экспресс-тест уровня</h3>
            <p>8 коротких вопросов за 1 минуту: определим ориентир и подскажем, с какого урока начать.</p>
            <span class="tool-link">Пройти тест →</span>
          </a>
        </div>

        <a class="marathon-home-promo" href="/marathon/">
          <img class="marathon-home-img" src="/img/warrior-10.webp" alt="Лаоша — легендарный воин" width="112" height="112" />
          <div class="marathon-home-body">
            <span class="marathon-home-badge">Новая игра · 10 уровней</span>
            <h3>Марафон китайского воина</h3>
            <p>Проверь словарный запас на время и прокачай Лаошу от чахлого новичка до легендарного воина в доспехах. Результатом можно делиться с друзьями!</p>
          </div>
          <span class="btn btn-primary">Играть →</span>
        </a>
      </div>
    </section>

    <section class="section">
      <div class="container app-preview-grid">
        <div class="app-preview-copy">
          <div class="eyebrow">Внутри тренажёра Лаоша</div>
          <h2>Личный тренажёр, который всегда под рукой</h2>
          <p class="muted">Сайт помогает найти слово, разобрать текст и распечатать прописи. А в приложении Лаоши эти слова превращаются в привычку — без скучных учебников.</p>
          <ul class="feature-check-list">
            <li><strong>38 коротких уроков</strong> — от тонов до живых диалогов в кафе и дорамах</li>
            <li><strong>Карточки и свой словарь</strong> — добавляй любые слова с сайта в один клик</li>
            <li><strong>Письмо пальцем и мини-игры</strong> — маджонг, фонарики и аркада на тоны</li>
            <li><strong>Работает везде</strong> — в браузере, Telegram и MAX без установки</li>
          </ul>
          <div class="hero-cta-row">
            <a class="btn btn-primary" href="/go/web?startapp=quiz&from=home-preview" target="_blank" rel="noopener">Открыть в браузере</a>
            <a class="btn btn-outline" href="/go/telegram?startapp=quiz&from=home-preview" target="_blank" rel="noopener">Telegram</a>
            <a class="btn btn-outline" href="/go/max?startapp=quiz&from=home-preview" target="_blank" rel="noopener">MAX</a>
          </div>
        </div>

        <div class="phone-mockup" aria-label="Превью приложения Лаоша">
          <div class="phone-notch" aria-hidden="true"></div>
          <div class="phone-screen">
            <div class="phone-top-bar">
              <span class="phone-brand"><span class="zh">老</span> Лаоша</span>
              <span class="phone-streak">🔥 5 дней</span>
            </div>
            <div class="phone-card-demo">
              <div class="phone-card-badge">Урок 4 · Кафе и еда</div>
              <div class="phone-card-zh zh">喝茶</div>
              <div class="phone-card-py">hē chá</div>
              <div class="phone-card-ru">пить чай</div>
              <div class="phone-card-btns">
                <button type="button" class="btn-audio btn-audio-sm" data-speak="喝茶">▶ Озвучка</button>
                <span class="phone-pill">HSK 1</span>
              </div>
            </div>
            <div class="phone-mini-grid">
              <div class="phone-mini-tile">
                <strong>38 уроков</strong>
                <span>по 5–7 мин</span>
              </div>
              <div class="phone-mini-tile">
                <strong>Прописи</strong>
                <span>черты пальцем</span>
              </div>
              <div class="phone-mini-tile">
                <strong>Игры</strong>
                <span>тоны и маджонг</span>
              </div>
              <div class="phone-mini-tile">
                <strong>Словарь</strong>
                <span>свои наборы</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    ${decks.length ? `
    <section class="section section-alt">
      <div class="container">
        <div class="section-head">
          <div>
            <div class="eyebrow">Готовые колоды</div>
            <h2>Тематические наборы слов</h2>
          </div>
          <a class="section-link" href="/decks/">Все наборы →</a>
        </div>
        <div class="grid-2">
          ${decks
            .map(
              (d) => `<a class="deck-preview-card" href="/decks/${encodeURIComponent(d.slug)}/">
                <div class="word-badges"><span class="pill pill-coral">${esc(d.badge)}</span><span class="muted">${(d.words ? d.words.length : d.wordSlugs.length)} ${pluralRu(d.words ? d.words.length : d.wordSlugs.length, 'слово', 'слова', 'слов')}</span></div>
                <h3>${esc(d.title)}</h3>
                <p class="muted">${esc(d.description)}</p>
                <span class="tool-link">Открыть набор →</span>
              </a>`,
            )
            .join('')}
        </div>
      </div>
    </section>` : ''}

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div>
            <div class="eyebrow">Публичная база</div>
            <h2>Популярные слова из словаря</h2>
          </div>
          <a class="section-link" href="/dictionary/">Все ${stats.words} ${pluralRu(stats.words, 'слово', 'слова', 'слов')} →</a>
        </div>
        <div class="word-grid">
          ${featuredWords
            .map(
              (w) => `<a class="word-card" href="/dictionary/${encodeURIComponent(w.slug)}">
                <div class="word-card-top">
                  <span class="word-hanzi zh">${esc(w.hanzi)}</span>
                  <span class="badge-hsk">${esc(levelBadge(w.hsk))}</span>
                </div>
                <div class="word-pinyin">${esc(w.pinyin)}</div>
                <div class="word-ru">${esc(w.ru)}</div>
              </a>`,
            )
            .join('')}
        </div>
      </div>
    </section>

    <section class="section section-alt">
      <div class="container">
        <div class="section-head">
          <div>
            <div class="eyebrow">Журнал Лаоши</div>
            <h2>Короткие разборы без занудства</h2>
          </div>
          <a class="section-link" href="/journal/">Все статьи →</a>
        </div>
        <div class="grid-3">
          ${articles
            .map(
              (a) => `<a class="article-card" href="/journal/${encodeURIComponent(a.slug)}">
                <div class="article-tag">${esc(a.tag)}</div>
                <h3>${esc(a.title)}</h3>
                <p>${esc(a.excerpt)}</p>
                <div class="article-meta">${a.read_minutes} мин чтения</div>
              </a>`,
            )
            .join('')}
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="channels-card">
          <div class="channels-copy">
            <div class="eyebrow">Каналы Лаоши</div>
            <h2>Слово дня, разборы и короткие ролики — каждый день</h2>
            <p class="muted">Подписывайся там, где удобнее читать: публикуем живые китайские фразы, ловушки тонов и разборы иероглифов без воды.</p>
          </div>
          <div class="channels-actions">
            <a class="btn btn-primary" href="https://t.me/laosha_cn" target="_blank" rel="noopener" data-channel-place="home">Подписаться в Telegram</a>
            <a class="btn btn-outline" href="https://max.ru/channel_Laosha_cn" target="_blank" rel="noopener" data-channel-place="home">Подписаться в MAX</a>
          </div>
        </div>
      </div>
    </section>
  `;

  return renderLayout({
    title: 'Лаоша — словарь китайского, прописи PDF и тренажёр',
    description: settings.hero_subtitle,
    activeNav: 'home',
    canonical: `${origin}/`,
    jsonLd,
    body,
  });
}

export function renderSearchPage({ origin, query, results }) {
  const body = `
    <section class="page-head">
      <div class="container">
        <div class="eyebrow">Поиск по словарю</div>
        <h1>${query ? `Результаты для «${esc(query)}»` : 'Поиск по словарю Лаоши'}</h1>
        <form class="hero-search" action="/search" method="GET" role="search">
          <input type="search" name="q" value="${esc(query)}" placeholder="Введи иероглиф, пиньинь или перевод..." />
          <button type="submit" class="btn btn-primary">Найти</button>
        </form>
      </div>
    </section>

    <section class="section">
      <div class="container">
        ${
          results.length > 0
            ? `<p class="muted" style="margin-bottom:1.25rem;">Найдено слов: <strong>${results.length}</strong></p>
               <div class="word-grid">
                 ${results
                   .map(
                     (w) => `<a class="word-card" href="/dictionary/${encodeURIComponent(w.slug)}">
                       <div class="word-card-top">
                         <span class="word-hanzi zh">${esc(w.hanzi)}</span>
                         <span class="badge-hsk">${esc(levelBadge(w.hsk))}</span>
                       </div>
                       <div class="word-pinyin">${esc(w.pinyin)}</div>
                       <div class="word-ru">${esc(w.ru)}</div>
                     </a>`,
                   )
                   .join('')}
               </div>`
            : `<div class="empty-box">
                 <img src="/img/laosha-teach.png" alt="Лаоша записывает слово" width="110" height="110" />
                 <h2>Пока нет такого слова в словаре</h2>
                 <p>Мы автоматически записали твой запрос «${esc(query)}» — редакция Лаоши скоро добавит карточку с озвучкой и примерами.</p>
                 <div class="empty-actions">
                   <a class="btn btn-primary" href="/tools/pinyin/${query ? `?text=${encodeURIComponent(query)}` : ''}">Проверить в конвертере пиньиня</a>
                   <a class="btn btn-outline" href="/dictionary/">Открыть весь словарь</a>
                 </div>
               </div>`
        }
      </div>
    </section>
  `;

  return renderLayout({
    title: query ? `Поиск «${query}» — Словарь Лаоша` : 'Поиск по словарю — Лаоша',
    activeNav: 'dictionary',
    noindex: true,
    body,
  });
}

export function renderDictionaryIndex({ origin, words, total, hsk, extra = false, q, stats, page = 1, totalPages = 1, pageSize = DICTIONARY_PAGE_SIZE }) {
  const pageUrl = (n) => dictionaryPageUrl({ hsk, extra, q, page: n });
  const start = total ? (page - 1) * pageSize + 1 : 0;
  const end = total ? start + words.length - 1 : 0;
  const summary = totalPages > 1
    ? 'Показаны слова: <strong>' + start + '–' + end + '</strong> из ' + total + '. Страница ' + page + ' из ' + totalPages
    : 'Показано слов: <strong>' + words.length + '</strong> из ' + total;
  let pagination = '';
  if (totalPages > 1) {
    const numbers = [];
    for (let n = 1; n <= totalPages; n++) {
      if (totalPages <= 9 || n === 1 || n === totalPages || Math.abs(n - page) <= 2) numbers.push(n);
    }
    let previous = 0;
    const links = numbers.map((n) => {
      const gap = n - previous > 1 ? '<span class="dictionary-pagination-gap" aria-hidden="true">…</span>' : '';
      previous = n;
      const current = n === page ? ' aria-current="page"' : '';
      return gap + '<a class="pill' + (n === page ? ' is-active' : '') + '" href="' + esc(pageUrl(n)) + '" aria-label="Страница ' + n + '"' + current + '>' + n + '</a>';
    }).join('');
    pagination = '<nav class="dictionary-pagination" aria-label="Страницы словаря">'
      + (page > 1 ? '<a class="pill dictionary-pagination-step" href="' + esc(pageUrl(page - 1)) + '" rel="prev">← Назад</a>' : '')
      + links
      + (page < totalPages ? '<a class="pill dictionary-pagination-step" href="' + esc(pageUrl(page + 1)) + '" rel="next">Дальше →</a>' : '')
      + '</nav>';
  }
  const baseTitle = extra ? 'Полезные слова — словарь Лаоша' : hsk ? 'Словарь HSK ' + hsk + ' — Лаоша' : 'Словарь китайского языка — Лаоша';
  const body = `
    <section class="page-head">
      <div class="container">
        <div class="eyebrow">Открытая база слов</div>
        <h1>Словарь китайского языка</h1>
        <p class="page-lead">Проверенные карточки: тоны, разбор по иероглифам, озвучка и живые примеры. ${statsBreakdown(stats)}.</p>

        <div class="filter-bar">
          <div class="filter-pills">
            <a class="pill${!hsk && !extra ? ' is-active' : ''}" href="/dictionary/">Все (${stats.words})</a>
            <a class="pill${hsk === 1 ? ' is-active' : ''}" href="/dictionary/?hsk=1">HSK 1 (${stats.hsk1})</a>
            <a class="pill${hsk === 2 ? ' is-active' : ''}" href="/dictionary/?hsk=2">HSK 2 (${stats.hsk2})</a>
            ${stats.hsk3 || hsk === 3 ? `<a class="pill${hsk === 3 ? ' is-active' : ''}" href="/dictionary/?hsk=3">HSK 3 (${stats.hsk3})</a>` : ''}
            ${stats.extra || extra ? `<a class="pill${extra ? ' is-active' : ''}" href="/dictionary/?extra=1">Полезные (${stats.extra})</a>` : ''}
          </div>
          <form class="inline-search" action="/dictionary/" method="GET">
            ${hsk ? `<input type="hidden" name="hsk" value="${hsk}" />` : ''}
            ${extra ? '<input type="hidden" name="extra" value="1" />' : ''}
            <input type="search" name="q" value="${esc(q)}" placeholder="Фильтр по словам..." />
            <button class="btn btn-outline btn-sm" type="submit">Искать</button>
          </form>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <p class="muted" style="margin-bottom:1.2rem;">${summary}</p>
        <div class="word-grid">
          ${words
            .map(
              (w) => `<a class="word-card" href="/dictionary/${encodeURIComponent(w.slug)}">
                <div class="word-card-top">
                  <span class="word-hanzi zh">${esc(w.hanzi)}</span>
                  <span class="badge-hsk">${esc(levelBadge(w.hsk))}</span>
                </div>
                <div class="word-pinyin">${esc(w.pinyin)}</div>
                <div class="word-ru">${esc(w.ru)}</div>
              </a>`,
            )
            .join('')}
        </div>
        ${pagination}
      </div>
    </section>
  `;

  return renderLayout({
    title: page > 1 ? baseTitle + ' — страница ' + page : baseTitle,
    description: `${stats.words} ${pluralRu(stats.words, 'китайское слово', 'китайских слова', 'китайских слов')} с пиньинем, озвучкой и примерами предложений.`,
    activeNav: 'dictionary',
    canonical: origin + pageUrl(page),
    body,
  });
}

function strokeCountLabel(n) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return `${n} черта`;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${n} черты`;
  return `${n} черт`;
}

const TIAN_LINES = `<rect x="6" y="6" width="1012" height="1012" rx="40" fill="#FFFFFF" stroke="#D8D2C5" stroke-width="12" />
      <line x1="512" y1="6" x2="512" y2="1018" stroke="#E5E0D6" stroke-width="8" stroke-dasharray="36 36" />
      <line x1="6" y1="512" x2="1018" y2="512" stroke="#E5E0D6" stroke-width="8" stroke-dasharray="36 36" />
      <line x1="6" y1="6" x2="1018" y2="1018" stroke="#EFECE4" stroke-width="7" stroke-dasharray="28 36" />
      <line x1="1018" y1="6" x2="6" y2="1018" stroke="#EFECE4" stroke-width="7" stroke-dasharray="28 36" />`;

// Иероглиф в клетке 田字格, показаны первые `shown` черт; черта `highlight` выделена коралловым.
function strokeSvg(strokes, { shown = strokes.length, highlight = -1, ghost = true, cls = '' } = {}) {
  const paths = strokes
    .map((d, i) => {
      if (i >= shown) return ghost ? `<path d="${d}" class="st-ghost" />` : '';
      return `<path d="${d}" class="${i === highlight ? 'st-current' : 'st-done'}" />`;
    })
    .join('');
  return `<svg class="stroke-svg ${cls}" viewBox="0 0 1024 1024" aria-hidden="true" focusable="false">
      ${TIAN_LINES}
      <g transform="translate(0, 900) scale(1, -1)">${paths}</g>
    </svg>`;
}

function renderStrokeLab(chars, perChar, word) {
  const items = chars
    .map((ch, idx) => ({ ch, py: perChar ? perChar[idx] : word.pinyin, data: loadStrokeData(ch) }))
    .filter((it) => it.data);
  if (!items.length) return '';
  const first = items[0];
  const n = first.data.strokes.length;
  const multi = items.length > 1;
  const payload = JSON.stringify(
    items.map((it) => ({ char: it.ch, pinyin: it.py || '', strokes: it.data.strokes })),
  ).replace(/</g, '\\u003c');

  const tabs = multi
    ? `<div class="stroke-tabs" role="tablist" aria-label="Иероглифы слова">
        ${items
          .map(
            (it, i) => `<button type="button" class="stroke-tab${i === 0 ? ' is-active' : ''}" role="tab" aria-selected="${i === 0}" data-stroke-tab="${i}">
              <span class="zh">${esc(it.ch)}</span>${it.py ? `<small>${esc(it.py)}</small>` : ''}
            </button>`,
          )
          .join('')}
      </div>`
    : '';

  const steps = first.data.strokes
    .map(
      (_d, k) => `<button type="button" class="stroke-step${k === n - 1 ? ' is-active' : ''}" data-stroke-step="${k + 1}" aria-label="Показать ${k + 1}-ю черту">
          ${strokeSvg(first.data.strokes, { shown: k + 1, highlight: k, ghost: false })}
          <span class="stroke-step-num">${k + 1}</span>
        </button>`,
    )
    .join('');

  return `
          <section class="stroke-lab" id="stroke-order" data-stroke-lab aria-labelledby="stroke-order-title">
            <div class="stroke-lab-head">
              <h2 id="stroke-order-title">Порядок черт${multi ? '' : ` <span class="zh">${esc(first.ch)}</span>`}</h2>
              <p class="muted">${multi ? 'Выбери иероглиф и посмотри, как он пишется черта за чертой.' : 'Посмотри, как иероглиф пишется черта за чертой.'} Можно запустить анимацию, листать черты по одной или обвести иероглиф самому.</p>
            </div>
            ${tabs}
            <div class="stroke-stage">
              <div class="stroke-board" data-stroke-board>
                <div class="stroke-board-static" data-stroke-static>${strokeSvg(first.data.strokes, { shown: n, highlight: n - 1 })}</div>
                <div class="stroke-board-quiz" data-stroke-quiz hidden></div>
              </div>
              <div class="stroke-panel">
                <div class="stroke-meta">
                  <span class="stroke-char zh" data-stroke-char>${esc(first.ch)}</span>
                  <span class="stroke-char-py" data-stroke-py>${esc(first.py || '')}</span>
                  <span class="stroke-badge" data-stroke-count>${strokeCountLabel(n)}</span>
                </div>
                <div class="stroke-indicator" data-stroke-indicator aria-live="polite">Черта ${n} из ${n}</div>
                <div class="stroke-controls" role="group" aria-label="Управление показом черт">
                  <button type="button" class="stroke-btn stroke-btn-primary" data-stroke-play>▶ Анимация</button>
                  <button type="button" class="stroke-btn stroke-btn-step" data-stroke-prev aria-label="Предыдущая черта">←</button>
                  <button type="button" class="stroke-btn stroke-btn-step" data-stroke-next aria-label="Следующая черта">→</button>
                  <button type="button" class="stroke-btn" data-stroke-replay>↻ Повторить</button>
                  <button type="button" class="stroke-btn" data-stroke-trace>✎ Обвести</button>
                </div>
                <p class="stroke-hint muted" data-stroke-hint>Нажми на любую клетку в раскадровке ниже, чтобы перейти к этой черте.</p>
              </div>
            </div>
            <div class="stroke-steps-title">Пошаговая раскадровка черт</div>
            <div class="stroke-steps" data-stroke-steps>${steps}</div>
            <script type="application/json" data-stroke-data>${payload}</script>
          </section>`;
}

export function renderWordPage({ origin, word, related, breakdown = [], connected = [] }) {
  const chars = [...word.hanzi].filter((ch) => /\p{Script=Han}/u.test(ch));
  const perChar = pinyinPerCharacter(word.hanzi, word.pinyin);
  const directAnswer = `Китайское слово ${word.hanzi} (${word.pinyin}) переводится на русский как «${word.ru}». Это ${word.pos}, ${levelBadge(word.hsk)}${
    word.examples[0] ? `. Пример в живой речи: «${word.examples[0].zh}» (${word.examples[0].py}) — «${word.examples[0].ru}»` : ''
  }.`;

  const wordStartApp = `word_${word.slug}`;
  const wordDeepQuery = `startapp=${encodeURIComponent(wordStartApp)}&word=${encodeURIComponent(word.hanzi)}&pinyin=${encodeURIComponent(word.pinyin)}&ru=${encodeURIComponent(word.ru)}&slug=${encodeURIComponent(word.slug)}`;

  const body = `
    <section class="page-head">
      <div class="container">
        <nav class="breadcrumbs" aria-label="Хлебные крошки">
          <a href="/">Лаоша</a> / <a href="/dictionary/">Словарь</a> / <span>${esc(word.hanzi)}</span>
        </nav>

        <div class="direct-answer-box" aria-label="Краткий ответ">
          <div class="direct-answer-label">Короткий ответ</div>
          <p>${esc(directAnswer)}</p>
        </div>

        <div class="word-hero-card">
          <div class="word-hero-main">
            <div class="word-badges">
              <span class="badge-hsk">${esc(levelBadge(word.hsk))}</span>
              <span class="pill pill-ink">${esc(word.pos)}</span>
              ${word.verified ? '<span class="pill pill-green">✓ Проверено редакцией</span>' : ''}
            </div>
            <h1 class="word-hero-hanzi zh">${esc(word.hanzi)}</h1>
            <div class="word-hero-pinyin">${esc(word.pinyin)}</div>
            <div class="word-hero-ru">${esc(word.ru)}</div>
            <div class="word-hero-actions">
              <button class="btn-audio btn-audio-lg" type="button" data-speak="${esc(word.hanzi)}">▶ Произнести</button>
              <a class="btn btn-primary" href="/go/web?${wordDeepQuery}&from=word-${encodeURIComponent(word.slug)}" target="_blank" rel="noopener">Учить ${esc(word.hanzi)} в Лаоше</a>
              <a class="btn btn-outline" href="/tools/worksheets/?words=${encodeURIComponent(word.hanzi)}">Пропись PDF</a>
              <button type="button" class="btn btn-outline" data-keep-word data-zh="${esc(word.hanzi)}" data-py="${esc(word.pinyin)}" data-ru="${esc(word.ru)}" data-slug="${esc(word.slug)}">Сохранить слово</button>
            </div>
          </div>
          <div class="word-hero-meta">
            <div>Обновлено: <strong>${formatRuDate(word.updated_at)}</strong></div>
            <div>Пиньинь без тонов: <code>${esc(word.plain)}</code></div>
            <div>Знаков: <strong>${chars.length || word.hanzi.length}</strong></div>
          </div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container split-2-wide">
        <div>
          <h2>Разбор по иероглифам</h2>
          ${
            breakdown.length
              ? `<div class="char-gloss-list">
                  <p class="muted">Это состав слова по знакам, а не перевод целого слова.</p>
                  <ul>
                    ${breakdown
                      .map(
                        (row) => `<li>
                          <span class="zh">${esc(row.char)}</span>
                          <span>${esc(row.pinyin)}</span>
                          <span>${esc(row.ru)}</span>
                          ${row.slug ? `<a href="/dictionary/${encodeURIComponent(row.slug)}">карточка знака</a>` : ''}
                        </li>`,
                      )
                      .join('')}
                  </ul>
                </div>`
              : ''
          }
          ${
            connected.length
              ? `<div class="connected-words">
                  <h3>Слова с теми же знаками</h3>
                  <div class="related-list">
                    ${connected
                      .map(
                        (r) => `<a class="related-item" href="/dictionary/${encodeURIComponent(r.slug)}">
                          <span class="zh">${esc(r.hanzi)}</span>
                          <span>${esc(r.pinyin)}</span>
                          <span class="muted">${esc(r.ru)}</span>
                        </a>`,
                      )
                      .join('')}
                  </div>
                </div>`
              : ''
          }
          <div class="char-breakdown">
            ${chars
              .map(
                (ch, idx) => `${loadStrokeData(ch)
                  ? `<button type="button" class="char-tile char-tile-btn" data-stroke-jump="${esc(ch)}" aria-label="Порядок черт иероглифа ${esc(ch)}" title="Порядок черт">`
                  : '<div class="char-tile">'}
                  ${tianGridSvg(ch)}
                  <div class="char-tile-py">${esc(perChar ? perChar[idx] : word.pinyin)}</div>
                  ${loadStrokeData(ch) ? '<div class="char-tile-hint">по чертам</div>' : ''}
                ${loadStrokeData(ch) ? '</button>' : '</div>'}`,
              )
              .join('')}
          </div>
${renderStrokeLab(chars, perChar, word)}

          ${
            word.notes
              ? `<div class="note-box"><h3>Заметка редакции</h3><p>${esc(word.notes)}</p></div>`
              : ''
          }

          <h2 style="margin-top:2rem;">Примеры в предложениях</h2>
          ${
            word.examples.length
              ? `<div class="examples-list">
                  ${word.examples
                    .map(
                      (ex) => `<div class="example-card">
                        <div class="example-top">
                          <div class="example-zh zh">${esc(ex.zh)}</div>
                          <button class="btn-audio" type="button" data-speak="${esc(ex.zh)}" aria-label="Произнести пример">▶</button>
                        </div>
                        <div class="example-py">${esc(ex.py)}</div>
                        <div class="example-ru">${esc(ex.ru)}</div>
                      </div>`,
                    )
                    .join('')}
                </div>`
              : '<p class="muted">Примеры скоро появятся.</p>'
          }
        </div>

        <aside class="word-sidebar">
          <div class="sidebar-card">
            <h3>Закрепить ${esc(word.hanzi)}</h3>
            <p class="muted">Добавь ${esc(word.hanzi)} в ежедневное повторение в тренажёре Лаоши или распечатай лист прописей.</p>
            <div class="stack-sm">
              <a class="btn btn-primary" href="/go/web?${wordDeepQuery}&from=word-side-${encodeURIComponent(word.slug)}" target="_blank" rel="noopener">Открыть в тренажёре</a>
              <a class="btn btn-outline" href="/go/telegram?startapp=${encodeURIComponent(wordStartApp)}&from=word-side-${encodeURIComponent(word.slug)}" target="_blank" rel="noopener">Открыть в Telegram</a>
              <a class="btn btn-outline" href="/go/max?startapp=${encodeURIComponent(wordStartApp)}&from=word-side-${encodeURIComponent(word.slug)}" target="_blank" rel="noopener">Открыть в MAX</a>
            </div>
          </div>

          ${
            related.length
              ? `<div class="sidebar-card">
                  <h3>Похожие слова</h3>
                  <div class="related-list">
                    ${related
                      .map(
                        (r) => `<a class="related-item" href="/dictionary/${encodeURIComponent(r.slug)}">
                          <span class="zh">${esc(r.hanzi)}</span>
                          <span>${esc(r.pinyin)}</span>
                          <span class="muted">${esc(r.ru)}</span>
                        </a>`,
                      )
                      .join('')}
                  </div>
                </div>`
              : ''
          }
        </aside>
      </div>
    </section>
  `;

  return renderLayout({
    title: `${word.hanzi} (${word.pinyin}) — перевод «${word.ru}» | Словарь Лаоша`,
    description: directAnswer,
    activeNav: 'dictionary',
    canonical: `${origin}/dictionary/${encodeURIComponent(word.slug)}`,
    jsonLd: wordJsonLd(origin, word),
    body,
    scripts: ['/js/laosha-learn.js', '/js/strokes.js'],
  });
}

export function renderHskPage({ origin, stats, hsk1Sample, hsk2Sample, hsk3Sample = [] }) {
  const body = `
    <section class="page-head">
      <div class="container">
        <div class="eyebrow">Обучение и программа HSK 1–2</div>
        <h1>38 уроков и база слов HSK 1–2</h1>
        <p class="page-lead">HSK 1 и HSK 2 — это фундамент для повседневного общения, поездок и понимания простых диалогов. В приложении Лаоши программа разбита на 38 коротких шагов по 5–7 минут.</p>
        <div class="hero-cta-row" style="margin-top:1rem;">
          <a class="btn btn-primary" href="/go/web?startapp=quiz&level=hsk1&from=hsk-hero" target="_blank" rel="noopener">Начать обучение в Лаоше</a>
          <a class="btn btn-outline" href="/tools/level-test/">Определить свой уровень</a>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container split-2">
        <div class="info-card">
          <span class="badge-hsk">HSK 1 · ${stats.hsk1} ${pluralRu(stats.hsk1, 'слово', 'слова', 'слов')}</span>
          <h2>Первые шаги с нуля</h2>
          <p class="muted">Приветствия, числа, время, еда, семья, базовые глаголы и простые вопросы. Достаточно, чтобы представиться и сориентироваться в Китае.</p>
          <div class="mini-words">
            ${hsk1Sample.map((w) => `<a class="mini-word" href="/dictionary/${encodeURIComponent(w.slug)}"><span class="zh">${esc(w.hanzi)}</span><span>${esc(w.ru)}</span></a>`).join('')}
          </div>
          <div class="card-footer-actions">
            <a class="btn btn-primary btn-sm" href="/dictionary/?hsk=1">Все слова HSK 1</a>
            <a class="btn btn-outline btn-sm" href="/decks/hsk1-starter/">Стартовый набор</a>
          </div>
        </div>

        <div class="info-card">
          <span class="badge-hsk">HSK 2 · ${stats.hsk2} ${pluralRu(stats.hsk2, 'слово', 'слова', 'слов')}</span>
          <h2>Уверенная повседневная речь</h2>
          <p class="muted">Диалоги в магазине, транспорте, на работе и с друзьями. Связки «потому что / поэтому», планы, эмоции и описания.</p>
          <div class="mini-words">
            ${hsk2Sample.map((w) => `<a class="mini-word" href="/dictionary/${encodeURIComponent(w.slug)}"><span class="zh">${esc(w.hanzi)}</span><span>${esc(w.ru)}</span></a>`).join('')}
          </div>
          <div class="card-footer-actions">
            <a class="btn btn-primary btn-sm" href="/dictionary/?hsk=2">Все слова HSK 2</a>
            <a class="btn btn-outline btn-sm" href="/tools/worksheets/">Сделать прописи</a>
          </div>
        </div>
      </div>
      ${
        stats.hsk3
          ? `<div class="info-card" style="margin-top:1.2rem;">
              <span class="badge-hsk">HSK 3 · ${stats.hsk3} ${pluralRu(stats.hsk3, 'слово', 'слова', 'слов')}</span>
              <h2>Дополнительные слова</h2>
              <p class="muted">Курс HSK 3 пока на паузе. Эти карточки уже есть в словаре — как полезная лексика, без обещания отдельной программы.</p>
              <div class="mini-words">
                ${hsk3Sample.map((w) => `<a class="mini-word" href="/dictionary/${encodeURIComponent(w.slug)}"><span class="zh">${esc(w.hanzi)}</span><span>${esc(w.ru)}</span></a>`).join('')}
              </div>
              <div class="card-footer-actions">
                <a class="btn btn-outline btn-sm" href="/dictionary/?hsk=3">Все слова HSK 3</a>
              </div>
            </div>`
          : ''
      }
    </section>
  `;

  return renderLayout({
    title: 'Обучение и программа HSK 1–2: 38 уроков и списки слов — Лаоша',
    description: 'Структура обучения китайскому с нуля в Лаоше: 38 уроков, словари HSK 1 и HSK 2 с примерами и озвучкой.',
    activeNav: 'hsk',
    canonical: `${origin}/hsk/`,
    body,
  });
}

export function renderDecksPage({ origin, decks }) {
  const body = `
    <section class="page-head">
      <div class="container">
        <div class="eyebrow">Тематические подборки</div>
        <h1>Готовые наборы слов</h1>
        <p class="page-lead">Короткие подборки под конкретные ситуации: у каждого набора есть своя страница со словами, озвучкой, прописями и быстрым запуском в тренажёре.</p>
      </div>
    </section>

    <section class="section">
      <div class="container stack-lg">
        ${decks
          .map((deck) => {
            const deckStartApp = `deck_${deck.slug}`;
            const deepQ = `startapp=${encodeURIComponent(deckStartApp)}&deck=${encodeURIComponent(deck.slug)}`;
            return `<article class="deck-card" id="${esc(deck.slug)}">
              <div class="deck-head">
                <div>
                  <span class="pill pill-coral">${esc(deck.badge)}</span>
                  <h2><a href="/decks/${encodeURIComponent(deck.slug)}/">${esc(deck.title)}</a></h2>
                  <p class="muted">${esc(deck.description)}</p>
                </div>
                <div class="deck-actions">
                  <a class="btn btn-primary btn-sm" href="/go/web?${deepQ}&from=deck-${encodeURIComponent(deck.slug)}" target="_blank" rel="noopener">Учить в Лаоше</a>
                  <a class="btn btn-outline btn-sm" href="/decks/${encodeURIComponent(deck.slug)}/">Страница набора →</a>
                  <a class="btn btn-outline btn-sm" href="/tools/worksheets/?words=${encodeURIComponent(deck.words.map((w) => w.hanzi).join(' '))}">Прописи PDF</a>
                </div>
              </div>
              <div class="word-grid word-grid-compact">
                ${deck.words
                  .map(
                    (w) => `<a class="word-card" href="/dictionary/${encodeURIComponent(w.slug)}">
                      <div class="word-card-top">
                        <span class="word-hanzi zh">${esc(w.hanzi)}</span>
                        <span class="badge-hsk">${esc(levelBadge(w.hsk))}</span>
                      </div>
                      <div class="word-pinyin">${esc(w.pinyin)}</div>
                      <div class="word-ru">${esc(w.ru)}</div>
                    </a>`,
                  )
                  .join('')}
              </div>
            </article>`;
          })
          .join('')}
      </div>
    </section>
  `;

  return renderLayout({
    title: 'Тематические наборы китайских слов — Лаоша',
    description: 'Готовые наборы китайских слов для первой поездки в Китай, кафе, дорам и старта с нуля.',
    activeNav: 'decks',
    canonical: `${origin}/decks/`,
    body,
  });
}

export function renderDeckDetailPage({ origin, deck, otherDecks = [] }) {
  const deckStartApp = `deck_${deck.slug}`;
  const deepQ = `startapp=${encodeURIComponent(deckStartApp)}&deck=${encodeURIComponent(deck.slug)}`;
  const allHanzi = deck.words.map((w) => w.hanzi).join(' ');

  const body = `
    <section class="page-head">
      <div class="container">
        <nav class="breadcrumbs" aria-label="Хлебные крошки">
          <a href="/">Лаоша</a> / <a href="/decks/">Наборы</a> / <span>${esc(deck.title)}</span>
        </nav>
        <div class="word-badges" style="margin-top:0.7rem;">
          <span class="pill pill-coral">${esc(deck.badge)}</span>
          <span class="pill pill-ink">${deck.words.length} ${pluralRu(deck.words.length, 'слово', 'слова', 'слов')}</span>
        </div>
        <h1>${esc(deck.title)}</h1>
        <p class="page-lead">${esc(deck.description)}</p>
        <div class="hero-cta-row" style="margin-top:1rem;">
          <a class="btn btn-primary" href="/go/web?${deepQ}&from=deck-page-${encodeURIComponent(deck.slug)}" target="_blank" rel="noopener">Учить набор в Лаоше</a>
          <a class="btn btn-outline" href="/go/telegram?startapp=${encodeURIComponent(deckStartApp)}&from=deck-page-${encodeURIComponent(deck.slug)}" target="_blank" rel="noopener">Открыть в Telegram</a>
          <a class="btn btn-outline" href="/go/max?startapp=${encodeURIComponent(deckStartApp)}&from=deck-page-${encodeURIComponent(deck.slug)}" target="_blank" rel="noopener">Открыть в MAX</a>
          <a class="btn btn-outline" href="/tools/worksheets/?words=${encodeURIComponent(allHanzi)}">Прописи PDF</a>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="word-grid">
          ${deck.words
            .map(
              (w) => `<div class="word-card word-card-rich">
                <div class="word-card-top">
                  <a class="word-hanzi zh" href="/dictionary/${encodeURIComponent(w.slug)}">${esc(w.hanzi)}</a>
                  <button class="btn-audio btn-audio-sm" type="button" data-speak="${esc(w.hanzi)}" aria-label="Произнести ${esc(w.hanzi)}">▶</button>
                </div>
                <div class="word-pinyin">${esc(w.pinyin)}</div>
                <div class="word-ru">${esc(w.ru)}</div>
                <div class="word-card-foot">
                  <span class="badge-hsk">${esc(levelBadge(w.hsk))}</span>
                  <a class="tool-link" href="/dictionary/${encodeURIComponent(w.slug)}">Подробнее →</a>
                </div>
              </div>`,
            )
            .join('')}
        </div>

        ${otherDecks.length ? `
        <div style="margin-top:2.5rem;">
          <h2>Другие наборы</h2>
          <div class="grid-3" style="margin-top:1rem;">
            ${otherDecks
              .map(
                (o) => `<a class="deck-preview-card" href="/decks/${encodeURIComponent(o.slug)}/">
                  <span class="pill pill-ink">${esc(o.badge)}</span>
                  <h3>${esc(o.title)}</h3>
                  <p class="muted">${esc(o.description)}</p>
                </a>`,
              )
              .join('')}
          </div>
        </div>` : ''}
      </div>
    </section>
  `;

  return renderLayout({
    title: `${deck.title} — набор китайских слов | Лаоша`,
    description: `${deck.description} ${deck.words.length} ${pluralRu(deck.words.length, 'слово', 'слова', 'слов')} с пиньинем, озвучкой и прописями PDF.`,
    activeNav: 'decks',
    canonical: `${origin}/decks/${encodeURIComponent(deck.slug)}/`,
    jsonLd: deckJsonLd(origin, deck),
    body,
  });
}

export function renderJournalIndex({ origin, articles }) {
  const body = `
    <section class="page-head">
      <div class="container">
        <div class="eyebrow">Журнал Лаоши</div>
        <h1>Разборы, методика и живой китайский</h1>
        <p class="page-lead">Короткие и понятные статьи без учебниковой скуки: ловушки на слух, порядок черт и фразы из дорам.</p>
      </div>
    </section>

    <section class="section">
      <div class="container grid-3">
        ${articles
          .map(
            (a) => `<a class="article-card" href="/journal/${encodeURIComponent(a.slug)}">
              <div class="word-badges">
                <span class="pill pill-ink">${esc(a.tag)}</span>
                ${a.verified ? '<span class="pill pill-green">✓ Проверено</span>' : ''}
              </div>
              <h2>${esc(a.title)}</h2>
              <p>${esc(a.excerpt)}</p>
              <div class="article-meta">${a.read_minutes} мин · ${formatRuDate(a.updated_at)}</div>
            </a>`,
          )
          .join('')}
      </div>
    </section>
  `;

  return renderLayout({
    title: 'Журнал о китайском языке — Лаоша',
    description: 'Практические статьи про китайские тоны, прописи и живые фразы из дорам.',
    activeNav: 'journal',
    canonical: `${origin}/journal/`,
    body,
  });
}

export function renderArticlePage({ origin, article, otherArticles, annotate = null }) {
  const pack = article.slug.includes('tone')
    ? 'tones'
    : article.slug.includes('hanzi') || article.slug.includes('worksheet')
      ? 'hanzi'
      : article.slug.includes('drama')
        ? 'drama'
        : 'quiz';

  const body = `
    <article class="section">
      <div class="container article-layout">
        <div class="article-main">
          <nav class="breadcrumbs" aria-label="Хлебные крошки">
            <a href="/">Лаоша</a> / <a href="/journal/">Журнал</a> / <span>${esc(article.tag)}</span>
          </nav>
          <div class="word-badges" style="margin-top:0.75rem;">
            <span class="pill pill-coral">${esc(article.tag)}</span>
            ${article.verified ? '<span class="pill pill-green">✓ Проверено редакцией</span>' : ''}
            <span class="muted">${article.read_minutes} мин чтения · обновлено ${formatRuDate(article.updated_at)}</span>
          </div>
          <h1 class="article-title">${esc(article.title)}</h1>
          <p class="article-lead">${esc(article.excerpt)}</p>
          <div class="prose" data-article-prose>
            ${annotateArticleHtml(renderMarkdownLite(article.body), annotate)}
          </div>
          ${(() => {
            const words = collectArticleWords(article, annotate);
            const payload = JSON.stringify(words.map((w) => ({ hanzi: w.hanzi, pinyin: w.pinyin, ru: w.ru, slug: w.slug || '' }))).replace(/</g, '\\u003c');
            if (!words.length) {
              return `<div class="article-practice" data-article-practice>
                <h2>Слова из статьи</h2>
                <p class="muted">В этом тексте пока мало слов с проверенным переводом. Можно спокойно читать дальше или открыть словарь.</p>
                ${renderMaxInvite({ place: 'article', text: 'Вечером в канале бывает короткий квиз по таким же словам и ловушкам.' })}
              </div>`;
            }
            return `<div class="article-practice" data-article-practice>
              <h2>Слова из статьи</h2>
              <p class="muted">Нажми на китайское слово в тексте — появятся пиньинь и перевод. Здесь можно сохранить слова, сделать прописи или пройти короткий квиз.</p>
              <ul class="article-word-list">
                ${words
                  .map(
                    (w) => `<li>
                      <button type="button" class="btn-audio" data-speak="${esc(w.hanzi)}" aria-label="Послушать ${esc(w.hanzi)}">▶</button>
                      <span class="zh">${esc(w.hanzi)}</span>
                      <span>${esc(w.pinyin)}</span>
                      <span>${esc(w.ru)}</span>
                      ${w.slug ? `<a href="/dictionary/${encodeURIComponent(w.slug)}">карточка</a>` : ''}
                      <button type="button" class="btn btn-outline btn-sm" data-keep-word data-zh="${esc(w.hanzi)}" data-py="${esc(w.pinyin)}" data-ru="${esc(w.ru)}" data-slug="${esc(w.slug || '')}">Сохранить</button>
                      <a class="btn btn-outline btn-sm" href="/go/web?startapp=${encodeURIComponent(w.slug ? 'word_' + w.slug : 'custom')}&word=${encodeURIComponent(w.hanzi)}&pinyin=${encodeURIComponent(w.pinyin)}&ru=${encodeURIComponent(w.ru)}&slug=${encodeURIComponent(w.slug || '')}&from=article-word" target="_blank" rel="noopener">Учить</a>
                    </li>`,
                  )
                  .join('')}
              </ul>
              <div class="tool-actions">
                <a class="btn btn-outline" href="/tools/worksheets/?words=${encodeURIComponent(words.map((w) => w.hanzi).join(' '))}">Прописи из этих слов</a>
                <button type="button" class="btn btn-outline" data-article-quiz>Короткий квиз</button>
                <a class="btn btn-outline" href="/saved/">Сохранённые слова</a>
              </div>
              <div class="article-quiz" data-article-quiz-box hidden></div>
              <script type="application/json" data-article-words>${payload}</script>
              ${renderMaxInvite({ place: 'article', text: 'Если хочется ещё одну живую фразу или вечерний квиз — они выходят в канале.' })}
            </div>`;
          })()}
        </div>

        <aside class="word-sidebar">
          <div class="sidebar-card">
            <h3>Практика сразу после чтения</h3>
            <p class="muted">Закрепи тему из статьи в тренажёре Лаоши или распечатай лист прописей.</p>
            <div class="stack-sm">
              <a class="btn btn-primary" href="/go/web?startapp=${encodeURIComponent(pack)}&article=${encodeURIComponent(article.slug)}&from=article-${encodeURIComponent(article.slug)}" target="_blank" rel="noopener">Повторить в тренажёре</a>
              <a class="btn btn-outline" href="/tools/worksheets/">Генератор прописей PDF</a>
              <a class="btn btn-outline" href="/tools/level-test/">Пройти тест уровня</a>
            </div>
          </div>

          ${
            otherArticles.length
              ? `<div class="sidebar-card">
                  <h3>Читай также</h3>
                  <div class="related-list">
                    ${otherArticles
                      .map(
                        (o) => `<a class="related-item" href="/journal/${encodeURIComponent(o.slug)}">
                          <strong>${esc(o.title)}</strong>
                        </a>`,
                      )
                      .join('')}
                  </div>
                </div>`
              : ''
          }
        </aside>
      </div>
    </article>
  `;

  return renderLayout({
    title: `${article.title} — Журнал Лаоша`,
    description: article.excerpt,
    activeNav: 'journal',
    canonical: `${origin}/journal/${encodeURIComponent(article.slug)}`,
    jsonLd: articleJsonLd(origin, article),
    body,
    scripts: ['/js/laosha-learn.js'],
  });
}

export function renderSavedPage({ origin }) {
  const body = `
    <section class="page-head">
      <div class="container">
        <nav class="breadcrumbs"><a href="/">Лаоша</a> / <span>Сохранённые слова</span></nav>
        <h1>Сохранённые слова</h1>
        <p class="page-lead">Список хранится только в этом браузере, без регистрации. Отсюда можно пройти квиз или распечатать прописи.</p>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <form class="saved-add-form" data-saved-add>
          <label for="saved-add-input">Добавить слова: иероглифы, пиньинь или русский</label>
          <div class="saved-add-row">
            <input id="saved-add-input" name="words" type="text" placeholder="Например: чай, nihao, 谢谢" autocomplete="off" />
            <button type="submit" class="btn btn-primary">Добавить</button>
          </div>
          <p class="muted" data-saved-add-status hidden></p>
        </form>
        <div id="saved-app" data-saved-app>
          <p class="muted">Загружаем список…</p>
        </div>
      </div>
    </section>
  `;
  return renderLayout({
    title: 'Сохранённые слова — Лаоша',
    description: 'Локальный список китайских слов: квиз и прописи без регистрации.',
    activeNav: 'dictionary',
    canonical: `${origin}/saved/`,
    noindex: true,
    body,
    scripts: ['/js/laosha-learn.js', '/js/saved-words.js'],
  });
}

export function renderNotFoundPage({ origin, title = 'Страница не найдена', lead = 'Такой страницы нет. Проверь адрес или вернись на главную.' }) {
  const body = `
    <section class="page-head">
      <div class="container">
        <nav class="breadcrumbs"><a href="/">Лаоша</a> / <span>${esc(title)}</span></nav>
        <h1>${esc(title)}</h1>
        <p class="page-lead">${esc(lead)}</p>
        <div class="hero-cta-row">
          <a class="btn btn-primary" href="/">На главную</a>
          <a class="btn btn-outline" href="/dictionary/">Открыть словарь</a>
        </div>
      </div>
    </section>
  `;
  return renderLayout({
    title: `${title} — Лаоша`,
    description: lead,
    canonical: `${origin}/`,
    noindex: true,
    body,
  });
}
