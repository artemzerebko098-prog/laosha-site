import { esc, renderLayout } from './layout.js';
import { WORKSHEET_LAYOUT } from '../../shared/worksheet-layout.js';

function toolJsonLd(origin, { name, description, path }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name,
    description,
    url: `${origin}${path}`,
    applicationCategory: 'EducationalApplication',
    operatingSystem: 'All',
    inLanguage: ['ru', 'zh'],
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'RUB' },
  };
}

export function renderToolsHub({ origin }) {
  const body = `
    <section class="page-head">
      <div class="container">
        <div class="eyebrow">Бесплатные инструменты</div>
        <h1>Онлайн-инструменты для китайского</h1>
        <p class="page-lead">Всё работает прямо в браузере, без регистрации и без рекламы. Бери в ежедневную практику или распечатывай для занятий.</p>
      </div>
    </section>

    <section class="section">
      <div class="container grid-3">
        <a class="tool-card tool-card-lg" href="/tools/worksheets/">
          <div class="tool-icon">田</div>
          <h2>Генератор прописей PDF</h2>
          <p>Введи любые иероглифы, выбери сетку 田字格 или 米字格, число клеток для обводки и сохрани чистый лист А4 с QR-кодом Лаоши.</p>
          <span class="tool-link">Открыть генератор →</span>
        </a>

        <a class="tool-card tool-card-lg" href="/tools/pinyin/">
          <div class="tool-icon">ā</div>
          <h2>Конвертер иероглифов в пиньинь</h2>
          <p>Вставь китайский текст — инструмент точно расставит пиньинь с учётом контекста (银行, 重庆, 音乐), подсветит тоны цветами и озвучит фразу.</p>
          <span class="tool-link">Открыть конвертер →</span>
        </a>

        <a class="tool-card tool-card-lg" href="/marathon/">
          <div class="tool-icon">⚔️</div>
          <h2>Марафон китайского воина</h2>
          <p>10 уровней на время по словарю HSK 1–2: прокачай Лаошу от новичка до легендарного воина и поделись результатом с друзьями.</p>
          <span class="tool-link">Начать марафон →</span>
        </a>

        <a class="tool-card tool-card-lg" href="/tools/level-test/">
          <div class="tool-icon">HSK</div>
          <h2>Экспресс-тест уровня</h2>
          <p>8 коротких вопросов про тоны, базовые иероглифы и живые фразы. За 1 минуту покажет твой текущий уровень и откроет нужный набор в тренажёре.</p>
          <span class="tool-link">Пройти тест →</span>
        </a>
      </div>
    </section>
  `;

  return renderLayout({
    title: 'Бесплатные инструменты для изучения китайского — Лаоша',
    description: 'Генератор китайских прописей PDF, контекстный конвертер иероглифов в пиньинь и экспресс-тест уровня HSK 1–2.',
    activeNav: 'tools',
    canonical: `${origin}/tools/`,
    body,
  });
}

export function renderWorksheetsTool({ origin, initialWords = '你好 谢谢 茶', qrSvg = '' }) {
  const body = `
    <section class="page-head no-print">
      <div class="container">
        <nav class="breadcrumbs"><a href="/">Лаоша</a> / <a href="/tools/">Инструменты</a> / <span>Генератор прописей PDF</span></nav>
        <h1>Генератор китайских прописей PDF</h1>
        <p class="page-lead">Введи слова или иероглифы, настрой сетку и нажми «Печать / Сохранить PDF» — получится чистый лист А4 (или несколько листов, если знаков больше ${WORKSHEET_LAYOUT.rowsPerPage}) без меню и лишних элементов.</p>
      </div>
    </section>

    <section class="section ws-section">
      <div class="container">
        <div class="tool-panel no-print" data-worksheets-app data-rows-per-page="${WORKSHEET_LAYOUT.rowsPerPage}">
          <div class="field">
            <label for="ws-input">Слова для прописи: иероглифы, пиньинь или русский (до ${WORKSHEET_LAYOUT.rowsPerPage} знаков на лист А4, слова не рвутся между листами)</label>
            <textarea id="ws-input" rows="3" placeholder="Например: чай, nihao, 水 или 你好 谢谢 茶">${esc(initialWords)}</textarea>
          </div>
          <div class="preset-row">
            <span class="muted">Быстрые наборы:</span>
            <button type="button" class="chip-btn" data-ws-preset="你好 谢谢 再见">Приветствия</button>
            <button type="button" class="chip-btn" data-ws-preset="一二三四五六七八九十">Числа 1–10</button>
            <button type="button" class="chip-btn" data-ws-preset="茶 水 米饭 咖啡">Еда и напитки</button>
            <button type="button" class="chip-btn" data-ws-preset="我 你 他 爱 好">Базовые знаки</button>
          </div>

          <div class="controls-grid">
            <div class="field">
              <label for="ws-grid">Тип сетки</label>
              <select id="ws-grid">
                <option value="tian">田字格 (крест)</option>
                <option value="mi" selected>米字格 (крест + диагонали)</option>
              </select>
            </div>
            <div class="field">
              <label for="ws-trace">Клеток для обводки</label>
              <select id="ws-trace">
                <option value="2">2 клетки</option>
                <option value="3" selected>3 клетки</option>
                <option value="4">4 клетки</option>
              </select>
            </div>
            <label class="checkbox-field">
              <input id="ws-pinyin" type="checkbox" checked />
              <span>Показывать пиньинь</span>
            </label>
            <label class="checkbox-field">
              <input id="ws-ru" type="checkbox" checked />
              <span>Показывать перевод</span>
            </label>
          </div>

          <div id="ws-recognize" class="ws-recognize" hidden></div>
          <div id="ws-notice" class="alert" hidden></div>

          <div class="tool-actions">
            <button type="button" class="btn btn-primary" id="ws-print-btn" disabled>Печать / Сохранить PDF (А4)</button>
            <span class="muted" id="ws-status"></span>
            <p class="muted" id="ws-empty-hint" hidden>Нечего печатать: сначала распознай хотя бы один иероглиф. Если слова нет в словаре, впиши его иероглифами.</p>
          </div>
        </div>

        <div class="ws-stroke-preview no-print" id="ws-stroke-preview" hidden>
          <h2>Порядок черт</h2>
          <p class="muted">Как пишется каждый иероглиф с листа: новая черта на каждом шаге выделена цветом.</p>
          <div class="ws-stroke-chars" id="ws-stroke-chars"></div>
        </div>

        <div class="ws-sheets" id="ws-sheets">
        <div class="worksheet-sheet" id="ws-sheet" aria-label="Предпросмотр листа прописей А4">
          <div class="ws-sheet-header">
            <div class="ws-sheet-brand">
              <span class="brand-mark ws-print-mark" aria-hidden="true">老</span>
              <div>
                <strong>Лаоша — Прописи по китайскому</strong>
                <span class="ws-sheet-sub">Лист А4 · словарь и озвучка на laosha-cn.ru</span>
              </div>
            </div>
            <div class="ws-sheet-qr">
              ${qrSvg ? `<div class="ws-qr-box" aria-label="QR-код тренажёра Лаоша">${qrSvg}</div>` : ''}
              <div class="ws-qr-meta">
                <strong>Тренажёр Лаоша</strong>
                <span>Озвучка и карточки</span>
              </div>
            </div>
          </div>
          <div id="ws-rows" class="ws-rows"></div>
        </div>
        </div>
      </div>
    </section>
  `;

  return renderLayout({
    title: 'Генератор китайских прописей PDF (田字格 / 米字格) — Лаоша',
    description: 'Бесплатный онлайн-генератор прописей для китайских иероглифов: сетки 田字格 и 米字格, пиньинь, перевод и печать в чистый PDF А4.',
    activeNav: 'tools',
    canonical: `${origin}/tools/worksheets/`,
    jsonLd: toolJsonLd(origin, {
      name: 'Генератор китайских прописей PDF — Лаоша',
      description: 'Создание листов А4 с китайскими иероглифами, пиньинем и сетками 田字格 / 米字格.',
      path: '/tools/worksheets/',
    }),
    body,
    scripts: ['/js/tools-worksheets.js'],
  });
}

export function renderPinyinTool({ origin, initialText = '' }) {
  const defaultText = initialText || '你好！我是学生，我喜欢喝茶。';
  const body = `
    <section class="page-head">
      <div class="container">
        <nav class="breadcrumbs"><a href="/">Лаоша</a> / <a href="/tools/">Инструменты</a> / <span>Конвертер пиньиня</span></nav>
        <h1>Конвертер иероглифов в пиньинь</h1>
        <p class="page-lead">Вставь любое китайское предложение — сервис точно расставит пиньинь с учётом контекста и многозначных чтений (银行, 重庆, 音乐), подсветит тоны цветами и озвучит фразу.</p>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="tool-panel" data-pinyin-app>
          <div class="field">
            <label for="py-input">Иероглифы, пиньинь или русское слово</label>
            <textarea id="py-input" rows="3" placeholder="Например: 你好！我去银行。 Или: банк, nihao, ma3">${esc(defaultText)}</textarea>
          </div>
          <div class="preset-row">
            <span class="muted">Примеры:</span>
            <button type="button" class="chip-btn" data-py-sample="你好！我是学生，我喜欢喝茶。">Приветствие и чай</button>
            <button type="button" class="chip-btn" data-py-sample="我去银行，然后去重庆听音乐。">Банк, Чунцин, музыка</button>
            <button type="button" class="chip-btn" data-py-sample="我想去睡觉，明天见！">Хочу спать</button>
            <button type="button" class="chip-btn" data-py-sample="请问，去火车站怎么走？">Как пройти к вокзалу</button>
          </div>

          <div class="tool-actions">
            <button type="button" class="btn btn-primary" id="py-speak-btn">▶ Произнести фразу</button>
            <button type="button" class="btn btn-outline" id="py-copy-btn">Скопировать пиньинь</button>
            <label class="checkbox-field" style="margin-left:auto;">
              <input id="py-colors" type="checkbox" checked />
              <span>Цвета тонов</span>
            </label>
          </div>

          <div class="tone-legend">
            <span class="tone-1">1-й тон (ровный)</span>
            <span class="tone-2">2-й тон (вверх)</span>
            <span class="tone-3">3-й тон (вниз-вверх)</span>
            <span class="tone-4">4-й тон (резко вниз)</span>
            <span class="tone-0">нейтральный</span>
          </div>

          <div id="py-warning" class="alert alert-error" hidden></div>

          <div class="pinyin-output-card">
            <div class="direct-answer-label">Разбор по словам и иероглифам</div>
            <div id="py-tokens" class="pinyin-tokens"></div>
          </div>

          <div class="pinyin-plain-card">
            <div class="direct-answer-label">Чистый пиньинь для копирования</div>
            <div id="py-plain" class="pinyin-plain"></div>
          </div>
        </div>
      </div>
    </section>
  `;

  return renderLayout({
    title: 'Конвертер китайских иероглифов в пиньинь с тонами — Лаоша',
    description: 'Онлайн-конвертер китайского текста в пиньинь с контекстным распознаванием многозначных иероглифов, подсветкой тонов, переводом и озвучкой.',
    activeNav: 'tools',
    canonical: `${origin}/tools/pinyin/`,
    jsonLd: toolJsonLd(origin, {
      name: 'Конвертер иероглифов в пиньинь — Лаоша',
      description: 'Контекстная разбивка китайского текста в пиньинь с тонами и озвучкой.',
      path: '/tools/pinyin/',
    }),
    body,
    scripts: ['/js/tools-pinyin.js'],
  });
}

export function renderLevelTestTool({ origin }) {
  const body = `
    <section class="page-head">
      <div class="container">
        <nav class="breadcrumbs"><a href="/">Лаоша</a> / <a href="/tools/">Инструменты</a> / <span>Тест уровня</span></nav>
        <h1>Экспресс-тест уровня китайского</h1>
        <p class="page-lead">8 коротких вопросов про тоны, базовые иероглифы и живые фразы. Без регистрации — результат и рекомендация сразу после последнего ответа.</p>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="level-test-card" id="level-test-app">
          <div class="lt-progress-bar"><div class="lt-progress-fill" id="lt-progress" style="width: 12%;"></div></div>
          <div class="lt-meta"><span id="lt-step"></span><span id="lt-category"></span></div>
          <div id="lt-stage"></div>
        </div>
      </div>
    </section>
  `;

  return renderLayout({
    title: 'Онлайн-тест уровня китайского языка (HSK 1–2) — Лаоша',
    description: 'Бесплатный экспресс-тест уровня китайского за 1 минуту: проверка иероглифов, тонов и базовых фраз.',
    activeNav: 'tools',
    canonical: `${origin}/tools/level-test/`,
    jsonLd: toolJsonLd(origin, {
      name: 'Экспресс-тест уровня китайского — Лаоша',
      description: 'Онлайн-тест из 8 вопросов для определения стартового уровня китайского языка.',
      path: '/tools/level-test/',
    }),
    body,
    scripts: ['/js/tools-level-test.js'],
  });
}
