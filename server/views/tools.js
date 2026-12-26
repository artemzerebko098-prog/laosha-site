import { esc, renderLayout } from './layout.js';
import { toolJsonLd } from '../seo.js';

export function renderToolsHub({ origin }) {
  const body = `
    <section class="page-head">
      <div class="container">
        <div class="eyebrow">Бесплатные инструменты</div>
        <h1>Онлайн-инструменты для китайского</h1>
        <p class="page-lead">Работают прямо в браузере без регистрации: печатайте прописи А4, переводите иероглифы в пиньинь с тонами и проверяйте свой уровень за 2 минуты.</p>
      </div>
    </section>

    <section class="section">
      <div class="container grid-3">
        <a class="tool-card tool-card-lg" href="/tools/worksheets/">
          <span class="pill pill-coral">Печать / PDF</span>
          <h2>Генератор китайских прописей</h2>
          <p>Введите любые иероглифы или выберите набор HSK 1, настройте сетку 田字格 или 米字格, включите пиньинь и сохраните чистый лист А4 в PDF.</p>
          <span class="link-arrow">Открыть генератор →</span>
        </a>
        <a class="tool-card tool-card-lg" href="/tools/pinyin/">
          <span class="pill pill-green">Разбивка + озвучка</span>
          <h2>Конвертер иероглифов в пиньинь</h2>
          <p>Вставьте китайский текст — инструмент разобьёт его по словам, расставит тоны с цветовой подсветкой, покажет переводы из базы и озвучит фразу.</p>
          <span class="link-arrow">Открыть конвертер →</span>
        </a>
        <a class="tool-card tool-card-lg" href="/tools/level-test/">
          <span class="pill pill-gold">8 вопросов</span>
          <h2>Быстрый тест уровня китайского</h2>
          <p>Проверьте узнавание иероглифов, тоны и базовые разговорные фразы HSK 1–2. В конце — оценка уровня и карточка результата.</p>
          <span class="link-arrow">Пройти тест →</span>
        </a>
      </div>
    </section>
  `;

  return renderLayout({
    title: 'Бесплатные инструменты для изучения китайского — Лаоша',
    description: 'Генератор китайских прописей в PDF, конвертер иероглифов в пиньинь с тонами и быстрый тест уровня HSK 1–2.',
    activeNav: 'tools',
    canonical: `${origin}/tools/`,
    body,
  });
}

export function renderWorksheetsTool({ origin, initialWords = '', initialPreset = '' }) {
  const defaultInput =
    initialWords ||
    (initialPreset === 'travel'
      ? '你好 谢谢 多少钱 火车站 饭店 机场'
      : '你好 谢谢 再见 中国 学习 老师');

  const body = `
    <section class="page-head no-print">
      <div class="container">
        <nav class="breadcrumbs"><a href="/">Лаоша</a> / <a href="/tools/">Инструменты</a> / <span>Прописи PDF</span></nav>
        <h1>Генератор китайских прописей PDF</h1>
        <p class="page-lead">Соберите лист А4 со своими иероглифами, сеткой 田字格 или 米字格, пиньинем и переводом — и сразу сохраните в PDF или отправьте на печать.</p>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="tool-panel no-print" data-worksheets-app>
          <div class="tool-controls">
            <div class="field">
              <label for="ws-input">Иероглифы или слова (через пробел или с новой строки)</label>
              <textarea id="ws-input" rows="2" placeholder="Например: 你好 谢谢 老师 学生">${esc(defaultInput)}</textarea>
            </div>
            <div class="preset-row">
              <span class="muted">Готовые наборы:</span>
              <button type="button" class="chip-btn" data-preset="你好 谢谢 再见 老师 学生 学习">База HSK 1</button>
              <button type="button" class="chip-btn" data-preset="多少钱 火车站 饭店 机场 请问 谢谢">Поездка в Китай</button>
              <button type="button" class="chip-btn" data-preset="茶 水 米饭 面条 咖啡 好吃">Кафе и еда</button>
              <button type="button" class="chip-btn" data-preset="一 二 三 四 五 六 七 八 九 十">Числа 1–10</button>
            </div>

            <div class="controls-grid">
              <div class="field">
                <label for="ws-grid">Сетка клеток</label>
                <select id="ws-grid">
                  <option value="tian">田字格 (крест)</option>
                  <option value="mi">米字格 (крест + диагонали)</option>
                </select>
              </div>
              <div class="field">
                <label for="ws-trace">Клеток для обводки</label>
                <select id="ws-trace">
                  <option value="3" selected>3 клетки с тенью</option>
                  <option value="5">5 клеток с тенью</option>
                  <option value="1">1 клетка с тенью</option>
                </select>
              </div>
              <label class="checkbox-field">
                <input type="checkbox" id="ws-pinyin" checked />
                <span>Показывать пиньинь</span>
              </label>
              <label class="checkbox-field">
                <input type="checkbox" id="ws-ru" checked />
                <span>Показывать перевод</span>
              </label>
            </div>

            <div class="tool-actions">
              <button type="button" class="btn btn-primary" id="ws-print-btn">Печать / Сохранить PDF (А4)</button>
              <span class="muted" id="ws-status">Готово к печати</span>
            </div>
          </div>
        </div>

        <div class="worksheet-sheet" id="ws-preview" aria-label="Предпросмотр листа прописей А4">
          <div class="ws-sheet-header">
            <div>
              <strong>Лаоша · Прописи по китайскому языку</strong>
              <span class="ws-sheet-sub">Лист А4 · формат для печати и PDF</span>
            </div>
            <div class="ws-sheet-meta">Имя: ___________________  Дата: __________</div>
          </div>
          <div id="ws-rows" class="ws-rows"></div>
        </div>
      </div>
    </section>
  `;

  return renderLayout({
    title: 'Генератор китайских прописей PDF (А4, 田字格 и 米字格) — Лаоша',
    description: 'Бесплатный онлайн-генератор прописей китайских иероглифов в PDF с сетками 田字格 и 米字格, пиньинем и русским переводом.',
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

export function renderPinyinTool({ origin }) {
  const body = `
    <section class="page-head">
      <div class="container">
        <nav class="breadcrumbs"><a href="/">Лаоша</a> / <a href="/tools/">Инструменты</a> / <span>Конвертер пиньиня</span></nav>
        <h1>Конвертер иероглифов в пиньинь</h1>
        <p class="page-lead">Вставьте китайское предложение или отдельные слова — сервис разобьёт текст по нашему словарю HSK 1–2, расставит тоны, подскажет перевод и озвучит фразу.</p>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="tool-panel" data-pinyin-app>
          <div class="field">
            <label for="py-input">Китайский текст</label>
            <textarea id="py-input" rows="3" placeholder="Вставьте иероглифы, например: 你好！我是学生，我喜欢喝茶。">你好！我是学生，我喜欢喝茶。</textarea>
          </div>
          <div class="preset-row">
            <span class="muted">Примеры:</span>
            <button type="button" class="chip-btn" data-py-sample="你好！我是学生，我喜欢喝茶。">Приветствие и чай</button>
            <button type="button" class="chip-btn" data-py-sample="请问，火车站在哪儿？谢谢你！">Спросить дорогу</button>
            <button type="button" class="chip-btn" data-py-sample="今天天气很好，我们去吃饭吧。">Погода и ужин</button>
          </div>
          <div class="tool-actions">
            <label class="checkbox-field">
              <input type="checkbox" id="py-colors" checked />
              <span>Подсвечивать тоны цветом</span>
            </label>
            <button type="button" class="btn btn-primary btn-sm" id="py-speak-btn">▶ Озвучить весь текст</button>
            <button type="button" class="btn btn-outline btn-sm" id="py-copy-btn">Скопировать пиньинь</button>
          </div>

          <div class="tone-legend">
            <span class="tone-1">1-й тон (ровный)</span>
            <span class="tone-2">2-й тон (вверх)</span>
            <span class="tone-3">3-й тон (вниз-вверх)</span>
            <span class="tone-4">4-й тон (резко вниз)</span>
            <span class="tone-0">нейтральный</span>
          </div>

          <div class="pinyin-output-card">
            <div class="eyebrow">Разбор по словам</div>
            <div id="py-tokens" class="pinyin-tokens"></div>
          </div>

          <div class="pinyin-plain-card">
            <div class="eyebrow">Строка пиньиня</div>
            <div id="py-plain" class="pinyin-plain-text"></div>
          </div>
        </div>
      </div>
    </section>
  `;

  return renderLayout({
    title: 'Конвертер китайских иероглифов в пиньинь с тонами и озвучкой — Лаоша',
    description: 'Бесплатный конвертер китайского текста в пиньинь: разбивка по словам, цветовые тоны, перевод HSK 1–2 и озвучка.',
    activeNav: 'tools',
    canonical: `${origin}/tools/pinyin/`,
    jsonLd: toolJsonLd(origin, {
      name: 'Конвертер иероглифов в пиньинь — Лаоша',
      description: 'Разбивка китайского текста на слова с пиньинем, цветовой подсветкой тонов и переводом.',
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
        <h1>Быстрый тест уровня китайского</h1>
        <p class="page-lead">8 коротких вопросов на иероглифы, тоны и разговорные фразы HSK 1–2. Займёт около двух минут.</p>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="quiz-shell" id="level-test-app">
          <div class="quiz-progress-bar"><div class="quiz-progress-fill" id="lt-progress" style="width:12.5%"></div></div>
          <div class="quiz-meta">
            <span id="lt-step">Вопрос 1 из 8</span>
            <span id="lt-category" class="pill pill-ink">HSK 1</span>
          </div>
          <div id="lt-stage"></div>
        </div>
      </div>
    </section>
  `;

  return renderLayout({
    title: 'Быстрый тест уровня китайского языка (HSK 1–2) — Лаоша',
    description: 'Бесплатный онлайн-тест на 8 вопросов для оценки базового уровня китайского языка: иероглифы, тоны и живые фразы.',
    activeNav: 'tools',
    canonical: `${origin}/tools/level-test/`,
    jsonLd: toolJsonLd(origin, {
      name: 'Быстрый тест уровня китайского — Лаоша',
      description: 'Интерактивный тест из 8 вопросов для оценки уровня HSK 1–2.',
      path: '/tools/level-test/',
    }),
    body,
    scripts: ['/js/tools-level-test.js'],
  });
}
