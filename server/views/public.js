import { esc, formatRuDate, renderLayout, renderMarkdownLite } from './layout.js';
import { pinyinPerCharacter } from '../../shared/pinyin.js';
import { articleJsonLd, websiteJsonLd, wordJsonLd } from '../seo.js';

function tianGridSvg(char) {
  return `<svg class="hanzi-grid-svg" viewBox="0 0 100 100" aria-label="Иероглиф ${esc(char)}">
    <rect x="2" y="2" width="96" height="96" rx="6" fill="#FAF9F6" stroke="#D8D2C7" stroke-width="2" />
    <line x1="50" y1="2" x2="50" y2="98" stroke="#E8E4DC" stroke-width="1.2" stroke-dasharray="4 4" />
    <line x1="2" y1="50" x2="98" y2="50" stroke="#E8E4DC" stroke-width="1.2" stroke-dasharray="4 4" />
    <text x="50" y="68" text-anchor="middle" font-size="58" font-family="'Noto Sans SC', sans-serif" fill="#20232B">${esc(char)}</text>
  </svg>`;
}

export function renderHomePage({ origin, settings, stats, daily, articles, featuredWords }) {
  const body = `
    <section class="hero">
      <div class="container hero-grid">
        <div class="hero-copy">
          <div class="eyebrow">Открытая база · ${stats.words} проверенных слов HSK 1–2</div>
          <h1>${esc(settings.hero_title)}</h1>
          <p class="hero-lead">${esc(settings.hero_subtitle)}</p>

          <form class="search-box" action="/search" method="GET" role="search" data-live-search>
            <input
              class="search-input"
              type="search"
              name="q"
              placeholder="Иероглиф, пиньинь или вопрос: например, 你好, xiexie, как сказать спасибо"
              autocomplete="off"
              aria-label="Поиск по словарю Лаоши"
            />
            <button class="btn btn-primary" type="submit">Найти</button>
            <div class="search-dropdown" data-search-dropdown hidden></div>
          </form>

          <div class="search-hints">
            <span>Попробуйте:</span>
            <a href="/dictionary/nihao">你好</a>
            <a href="/dictionary/xiexie">xièxie</a>
            <a href="/search?q=%D1%87%D0%B0%D0%B9">чай</a>
            <a href="/search?q=%D0%BA%D0%B0%D0%BA%20%D1%81%D0%BA%D0%B0%D0%B7%D0%B0%D1%82%D1%8C%20%D0%BF%D1%80%D0%B8%D0%B2%D0%B5%D1%82">как сказать привет</a>
          </div>
        </div>

        <div class="hero-visual">
          <div class="hero-card">
            <img class="hero-mascot" src="/img/laosha-teach.png" alt="Лаоша — персонаж платформы изучения китайского" width="220" height="220" />
            <div class="hero-stats-row">
              <div class="mini-stat">
                <strong>${stats.words}</strong>
                <span>слов с примерами</span>
              </div>
              <div class="mini-stat">
                <strong>3</strong>
                <span>бесплатных инструмента</span>
              </div>
              <div class="mini-stat">
                <strong>0 ₽</strong>
                <span>без регистрации</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div>
            <h2>Бесплатные инструменты</h2>
            <p class="muted">Польза за 10 секунд прямо в браузере — без аккаунта и подписок.</p>
          </div>
          <a class="link-arrow" href="/tools/">Все инструменты →</a>
        </div>
        <div class="grid-4">
          <a class="tool-card" href="/tools/worksheets/">
            <span class="pill pill-coral">PDF · А4</span>
            <h3>Прописи PDF</h3>
            <p>Генератор китайских прописей с сетками 田字格 и 米字格, пиньинем и переводом.</p>
          </a>
          <a class="tool-card" href="/tools/pinyin/">
            <span class="pill pill-green">Тоны + звук</span>
            <h3>Конвертер пиньиня</h3>
            <p>Вставьте китайскую фразу — получите разбивку по словам, тоны цветом и озвучку.</p>
          </a>
          <a class="tool-card" href="/tools/level-test/">
            <span class="pill pill-gold">2 минуты</span>
            <h3>Тест уровня</h3>
            <p>8 практических вопросов по HSK 1–2 и живой речи с понятным результатом.</p>
          </a>
          <a class="tool-card" href="/dictionary/">
            <span class="pill pill-ink">${stats.words} слов</span>
            <h3>Публичный словарь</h3>
            <p>Проверенные карточки HSK 1–2 с разбором по знакам, примерами и озвучкой.</p>
          </a>
        </div>
      </div>
    </section>

    <section class="section section-alt">
      <div class="container split-2">
        <div class="daily-card" data-daily-quiz data-correct="${daily.correct_index}">
          <div class="eyebrow">Иероглиф дня</div>
          <div class="daily-top">
            <div>
              <div class="daily-hanzi zh">${esc(daily.hanzi)}</div>
              <div class="daily-pinyin">${esc(daily.pinyin)}</div>
            </div>
            <button class="btn-audio" type="button" data-speak="${esc(daily.hanzi)}" aria-label="Произнести ${esc(daily.hanzi)}">
              ▶ Озвучить
            </button>
          </div>
          <p class="daily-question">${esc(daily.question)}</p>
          <div class="daily-options">
            ${daily.options
              .map(
                (opt, i) =>
                  `<button class="daily-opt" type="button" data-quiz-opt="${i}">${esc(opt)}</button>`,
              )
              .join('')}
          </div>
          <div class="daily-feedback" data-quiz-feedback hidden>
            <strong></strong>
            <p>${esc(daily.explanation)}</p>
          </div>
        </div>

        <div class="paths-card">
          <div class="eyebrow">С чего начать</div>
          <h2>Выберите свою цель</h2>
          <div class="path-list">
            <a class="path-item" href="/decks/#hsk1-starter">
              <div>
                <strong>С нуля</strong>
                <span>12 опорных слов и прописи, чтобы не утонуть в первую неделю.</span>
              </div>
              <span class="arrow">→</span>
            </a>
            <a class="path-item" href="/hsk/">
              <div>
                <strong>Подготовка к HSK 1–2</strong>
                <span>${stats.hsk1} слов HSK 1 и ${stats.hsk2} слов HSK 2 + быстрый тест уровня.</span>
              </div>
              <span class="arrow">→</span>
            </a>
            <a class="path-item" href="/decks/#first-trip-china">
              <div>
                <strong>Поездка в Китай</strong>
                <span>Касса, кафе, вокзал и базовые вопросы, которые спасают в очереди.</span>
              </div>
              <span class="arrow">→</span>
            </a>
            <a class="path-item" href="/decks/#cdrama-phrases">
              <div>
                <strong>Дорамы и живая речь</strong>
                <span>Фразы из китайских сериалов, которые звучат в каждой второй серии.</span>
              </div>
              <span class="arrow">→</span>
            </a>
          </div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div>
            <h2>Популярные слова из словаря</h2>
            <p class="muted">Каждая страница проверена редакцией и готова к добавлению в тренажёр.</p>
          </div>
          <a class="link-arrow" href="/dictionary/">Открыть весь словарь →</a>
        </div>
        <div class="word-grid">
          ${featuredWords
            .map(
              (w) => `<a class="word-card" href="/dictionary/${encodeURIComponent(w.slug)}">
                <div class="word-card-top">
                  <span class="word-hanzi zh">${esc(w.hanzi)}</span>
                  <span class="badge-hsk">HSK ${w.hsk}</span>
                </div>
                <div class="word-pinyin">${esc(w.pinyin)}</div>
                <div class="word-ru">${esc(w.ru)}</div>
              </a>`,
            )
            .join('')}
        </div>
      </div>
    </section>

    <section class="section section-dark">
      <div class="container app-banner">
        <div class="app-banner-copy">
          <div class="eyebrow eyebrow-light">Ежедневный тренажёр</div>
          <h2>Закрепляйте слова в приложении Лаоша</h2>
          <p>Интервальное повторение, карточки, тренировка тонов, письмо от руки и собственные наборы слов. Работает в браузере и как мини-приложение в Telegram и MAX.</p>
          <div class="app-buttons">
            <a class="btn btn-primary" href="/go/web?from=home-banner" target="_blank" rel="noopener">Открыть в браузере</a>
            <a class="btn btn-dark-outline" href="/go/telegram?from=home-banner" target="_blank" rel="noopener">Telegram Mini App</a>
            <a class="btn btn-dark-outline" href="/go/max?from=home-banner" target="_blank" rel="noopener">Открыть в MAX</a>
          </div>
        </div>
        <div class="app-banner-art">
          <img src="/img/laosha-happy.png" alt="Лаоша приглашает в тренажёр" width="180" height="180" />
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div>
            <h2>Из журнала</h2>
            <p class="muted">Короткие разборы тонов, прописей и фраз из китайских дорам.</p>
          </div>
          <a class="link-arrow" href="/journal/">Все статьи →</a>
        </div>
        <div class="grid-3">
          ${articles
            .slice(0, 3)
            .map(
              (a) => `<a class="article-card" href="/journal/${encodeURIComponent(a.slug)}">
                <span class="pill pill-ink">${esc(a.tag)}</span>
                <h3>${esc(a.title)}</h3>
                <p>${esc(a.excerpt)}</p>
                <div class="article-meta">${a.read_minutes} мин · обновлено ${formatRuDate(a.updated_at)}</div>
              </a>`,
            )
            .join('')}
        </div>
      </div>
    </section>
  `;

  return renderLayout({
    title: 'Лаоша — словарь китайского языка HSK 1–2, прописи PDF и тренажёр',
    description: settings.hero_subtitle,
    activeNav: 'home',
    canonical: `${origin}/`,
    jsonLd: websiteJsonLd(origin),
    body,
  });
}

export function renderSearchPage({ origin, query, results }) {
  const body = `
    <section class="page-head">
      <div class="container">
        <div class="eyebrow">Поиск по словарю</div>
        <h1>${query ? `Результаты по запросу «${esc(query)}»` : 'Поиск китайских слов'}</h1>
        <form class="search-box search-box-wide" action="/search" method="GET" role="search">
          <input class="search-input" type="search" name="q" value="${esc(query)}" placeholder="Введите иероглиф, пиньинь или русское слово..." />
          <button class="btn btn-primary" type="submit">Найти</button>
        </form>
      </div>
    </section>

    <section class="section">
      <div class="container">
        ${
          !query
            ? '<p class="muted">Введите иероглиф (например, 谢谢), пиньинь (xiexie) или русский перевод (спасибо).</p>'
            : results.length
            ? `<p class="muted">Найдено совпадений: <strong>${results.length}</strong></p>
              <div class="word-grid">
                ${results
                  .map(
                    (w) => `<a class="word-card" href="/dictionary/${encodeURIComponent(w.slug)}">
                      <div class="word-card-top">
                        <span class="word-hanzi zh">${esc(w.hanzi)}</span>
                        <span class="badge-hsk">HSK ${w.hsk}</span>
                      </div>
                      <div class="word-pinyin">${esc(w.pinyin)}</div>
                      <div class="word-ru">${esc(w.ru)}</div>
                    </a>`,
                  )
                  .join('')}
              </div>`
            : `<div class="empty-state">
                <h2>По запросу «${esc(query)}» пока ничего нет</h2>
                <p>Мы уже записали этот запрос в список редакции — добавим слово или разбор в ближайшем обновлении словаря.</p>
                <div class="empty-actions">
                  <a class="btn btn-primary" href="/dictionary/">Открыть весь словарь</a>
                  <a class="btn btn-outline" href="/tools/pinyin/">Попробовать конвертер пиньиня</a>
                </div>
              </div>`
        }
      </div>
    </section>
  `;

  return renderLayout({
    title: query ? `Поиск «${query}» — Словарь Лаоша` : 'Поиск по словарю — Лаоша',
    activeNav: 'dictionary',
    canonical: `${origin}/search`,
    noindex: true,
    body,
  });
}

export function renderDictionaryIndex({ origin, words, total, hsk, q, stats }) {
  const body = `
    <section class="page-head">
      <div class="container">
        <div class="eyebrow">Публичный словарь · ${stats.words} проверенных слов</div>
        <h1>Словарь китайского языка HSK 1–2</h1>
        <p class="page-lead">Иероглифы с точным пиньинем, озвучкой, примерами употребления и быстрым переходом в прописи или тренажёр.</p>

        <div class="filter-bar">
          <div class="filter-pills">
            <a class="filter-pill${!hsk ? ' is-active' : ''}" href="/dictionary/${q ? '?q=' + encodeURIComponent(q) : ''}">Все (${stats.words})</a>
            <a class="filter-pill${hsk === 1 ? ' is-active' : ''}" href="/dictionary/?hsk=1${q ? '&q=' + encodeURIComponent(q) : ''}">HSK 1 (${stats.hsk1})</a>
            <a class="filter-pill${hsk === 2 ? ' is-active' : ''}" href="/dictionary/?hsk=2${q ? '&q=' + encodeURIComponent(q) : ''}">HSK 2 (${stats.hsk2})</a>
          </div>
          <form class="inline-search" action="/dictionary/" method="GET">
            ${hsk ? `<input type="hidden" name="hsk" value="${hsk}" />` : ''}
            <input type="search" name="q" value="${esc(q)}" placeholder="Фильтр по слову..." aria-label="Фильтр по словарю" />
            <button class="btn btn-sm btn-outline" type="submit">Найти</button>
          </form>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <p class="muted" style="margin-bottom:1rem;">Показано слов: <strong>${words.length}</strong>${total > words.length ? ` из ${total}` : ''}</p>
        <div class="word-grid">
          ${words
            .map(
              (w) => `<a class="word-card" href="/dictionary/${encodeURIComponent(w.slug)}">
                <div class="word-card-top">
                  <span class="word-hanzi zh">${esc(w.hanzi)}</span>
                  <span class="badge-hsk">HSK ${w.hsk}</span>
                </div>
                <div class="word-pinyin">${esc(w.pinyin)}</div>
                <div class="word-ru">${esc(w.ru)}</div>
              </a>`,
            )
            .join('')}
        </div>
      </div>
    </section>
  `;

  return renderLayout({
    title: hsk ? `Словарь китайского языка HSK ${hsk} — Лаоша` : 'Публичный словарь китайского языка HSK 1–2 — Лаоша',
    description: `${stats.words} проверенных китайских слов уровней HSK 1 и HSK 2 с пиньинем, переводом, озвучкой и примерами.`,
    activeNav: 'dictionary',
    canonical: `${origin}/dictionary/`,
    body,
  });
}

export function renderWordPage({ origin, word, related }) {
  const chars = [...word.hanzi].filter((ch) => /\p{Script=Han}/u.test(ch));
  const perChar = pinyinPerCharacter(word.hanzi, word.pinyin);
  const directAnswer = `Китайское слово ${word.hanzi} (${word.pinyin}) переводится на русский как «${word.ru}». Это ${word.pos} уровня HSK ${word.hsk}${
    word.examples[0] ? `. Пример в живой речи: «${word.examples[0].zh}» (${word.examples[0].py}) — «${word.examples[0].ru}»` : ''
  }.`;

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
              <span class="badge-hsk">HSK ${word.hsk}</span>
              <span class="pill pill-ink">${esc(word.pos)}</span>
              ${word.verified ? '<span class="pill pill-green">✓ Проверено редакцией</span>' : ''}
            </div>
            <h1 class="word-hero-hanzi zh">${esc(word.hanzi)}</h1>
            <div class="word-hero-pinyin">${esc(word.pinyin)}</div>
            <div class="word-hero-ru">${esc(word.ru)}</div>
            <div class="word-hero-actions">
              <button class="btn-audio btn-audio-lg" type="button" data-speak="${esc(word.hanzi)}">▶ Произнести (zh-CN)</button>
              <a class="btn btn-primary" href="/go/web?from=word-${encodeURIComponent(word.slug)}" target="_blank" rel="noopener">Учить в Лаоше</a>
              <a class="btn btn-outline" href="/tools/worksheets/?words=${encodeURIComponent(word.hanzi)}">Пропись PDF</a>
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
          <div class="char-breakdown">
            ${chars
              .map(
                (ch, idx) => `<div class="char-tile">
                  ${tianGridSvg(ch)}
                  <div class="char-tile-py">${esc(perChar ? perChar[idx] : word.pinyin)}</div>
                </div>`,
              )
              .join('')}
          </div>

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
            <h3>Закрепить это слово</h3>
            <p class="muted">Добавьте ${esc(word.hanzi)} в ежедневное повторение в тренажёре Лаоши или распечатайте лист прописей.</p>
            <div class="stack-sm">
              <a class="btn btn-primary" href="/go/web?from=word-side-${encodeURIComponent(word.slug)}" target="_blank" rel="noopener">Открыть в тренажёре</a>
              <a class="btn btn-outline" href="/go/telegram?from=word-side-${encodeURIComponent(word.slug)}" target="_blank" rel="noopener">Открыть в Telegram</a>
              <a class="btn btn-outline" href="/go/max?from=word-side-${encodeURIComponent(word.slug)}" target="_blank" rel="noopener">Открыть в MAX</a>
            </div>
          </div>

          ${
            related.length
              ? `<div class="sidebar-card">
                  <h3>Похожие слова (HSK ${word.hsk})</h3>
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
  });
}

export function renderHskPage({ origin, stats, hsk1Sample, hsk2Sample }) {
  const body = `
    <section class="page-head">
      <div class="container">
        <div class="eyebrow">Экзамен HSK</div>
        <h1>Уровни HSK 1 и HSK 2</h1>
        <p class="page-lead">Опорные уровни для уверенного старта в китайском. Все слова в нашей базе проверены, озвучены и связаны с прописями.</p>
        <div class="hero-cta-row">
          <a class="btn btn-primary" href="/tools/level-test/">Пройти быстрый тест уровня</a>
          <a class="btn btn-outline" href="/dictionary/">Открыть весь словарь</a>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container split-2">
        <div class="hsk-level-card">
          <div class="word-badges">
            <span class="badge-hsk">HSK 1</span>
            <span class="pill pill-green">${stats.hsk1} слов в базе</span>
          </div>
          <h2>Начальный уровень (A1)</h2>
          <p class="muted">Базовые приветствия, числа, семья, еда, время и простые вопросы о себе. Хватает, чтобы поздороваться, представиться и сориентироваться в базовых ситуациях.</p>
          <div class="mini-word-list">
            ${hsk1Sample
              .map(
                (w) => `<a class="mini-word-chip" href="/dictionary/${encodeURIComponent(w.slug)}"><strong class="zh">${esc(w.hanzi)}</strong> ${esc(w.pinyin)} — ${esc(w.ru)}</a>`,
              )
              .join('')}
          </div>
          <div class="card-footer-actions">
            <a class="btn btn-primary btn-sm" href="/dictionary/?hsk=1">Все ${stats.hsk1} слов HSK 1</a>
            <a class="btn btn-outline btn-sm" href="/tools/worksheets/?preset=hsk1">Прописи HSK 1</a>
          </div>
        </div>

        <div class="hsk-level-card">
          <div class="word-badges">
            <span class="badge-hsk">HSK 2</span>
            <span class="pill pill-gold">${stats.hsk2} слов в базе</span>
          </div>
          <h2>Базовый разговорный (A2)</h2>
          <p class="muted">Поездки, покупки, планы, работа, сравнения и живые связки речи. Позволяет спокойно объясняться в кафе, отеле и переписке.</p>
          <div class="mini-word-list">
            ${hsk2Sample
              .map(
                (w) => `<a class="mini-word-chip" href="/dictionary/${encodeURIComponent(w.slug)}"><strong class="zh">${esc(w.hanzi)}</strong> ${esc(w.pinyin)} — ${esc(w.ru)}</a>`,
              )
              .join('')}
          </div>
          <div class="card-footer-actions">
            <a class="btn btn-primary btn-sm" href="/dictionary/?hsk=2">Все ${stats.hsk2} слов HSK 2</a>
            <a class="btn btn-outline btn-sm" href="/tools/worksheets/?preset=travel">Прописи для поездки</a>
          </div>
        </div>
      </div>
    </section>
  `;

  return renderLayout({
    title: 'HSK 1 и HSK 2 — списки слов и подготовка | Лаоша',
    description: `Списки слов HSK 1 (${stats.hsk1} слов) и HSK 2 (${stats.hsk2} слов) с пиньинем, переводом, прописями и быстрым тестом уровня.`,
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
        <p class="page-lead">Короткие подборки под конкретные ситуации: можно открыть любое слово, распечатать прописи или сразу перейти в тренажёр.</p>
      </div>
    </section>

    <section class="section">
      <div class="container stack-lg">
        ${decks
          .map(
            (deck) => `<article class="deck-card" id="${esc(deck.slug)}">
              <div class="deck-head">
                <div>
                  <span class="pill pill-coral">${esc(deck.badge)}</span>
                  <h2>${esc(deck.title)}</h2>
                  <p class="muted">${esc(deck.description)}</p>
                </div>
                <div class="deck-actions">
                  <a class="btn btn-primary btn-sm" href="/go/web?from=deck-${encodeURIComponent(deck.slug)}" target="_blank" rel="noopener">Открыть в Лаоше</a>
                  <a class="btn btn-outline btn-sm" href="/tools/worksheets/?words=${encodeURIComponent(deck.words.map((w) => w.hanzi).join(' '))}">Прописи PDF</a>
                </div>
              </div>
              <div class="word-grid word-grid-compact">
                ${deck.words
                  .map(
                    (w) => `<a class="word-card" href="/dictionary/${encodeURIComponent(w.slug)}">
                      <div class="word-card-top">
                        <span class="word-hanzi zh">${esc(w.hanzi)}</span>
                        <span class="badge-hsk">HSK ${w.hsk}</span>
                      </div>
                      <div class="word-pinyin">${esc(w.pinyin)}</div>
                      <div class="word-ru">${esc(w.ru)}</div>
                    </a>`,
                  )
                  .join('')}
              </div>
            </article>`,
          )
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

export function renderArticlePage({ origin, article, otherArticles }) {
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
          <div class="prose">
            ${renderMarkdownLite(article.body)}
          </div>
        </div>

        <aside class="word-sidebar">
          <div class="sidebar-card">
            <h3>Практика сразу после чтения</h3>
            <p class="muted">Соберите прописи по новым словам или проверьте свой уровень за 2 минуты.</p>
            <div class="stack-sm">
              <a class="btn btn-primary" href="/tools/worksheets/">Генератор прописей PDF</a>
              <a class="btn btn-outline" href="/tools/level-test/">Пройти тест уровня</a>
              <a class="btn btn-outline" href="/go/web?from=article-${encodeURIComponent(article.slug)}" target="_blank" rel="noopener">Открыть тренажёр</a>
            </div>
          </div>

          ${
            otherArticles.length
              ? `<div class="sidebar-card">
                  <h3>Читайте также</h3>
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
  });
}
