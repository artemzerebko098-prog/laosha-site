import { esc, renderLayout } from './layout.js';
import { MARATHON_LEVELS, getMarathonLevel } from '../../shared/marathon.js';

export function renderMarathonPage({
  origin,
  words = [],
  challengeLevel = null,
  challengeScore = null,
  challengeTotal = null,
}) {
  const hasChallenge = Number.isInteger(challengeLevel) && challengeLevel >= 1 && challengeLevel <= 10;
  const challengeLvl = hasChallenge ? getMarathonLevel(challengeLevel) : null;

  const title = hasChallenge
    ? `Мой Лаоша дошёл до ${challengeLvl.level} уровня — «${challengeLvl.rank}» | Марафон китайского воина`
    : 'Марафон китайского воина — 10 уровней китайского на время | Лаоша';

  const description = hasChallenge
    ? `10 уровней китайского на время: от чахлого новичка до легендарного воина. Друг дошёл до ${challengeLvl.level} уровня — сможешь обогнать?`
    : 'Проверь словарный запас китайского (HSK 1–2) в 10-уровневом марафоне с таймером: каждый пройденный уровень одевает и прокачивает Лаошу в настоящего воина.';

  const ogImage = hasChallenge
    ? `${origin}${challengeLvl.img}`
    : `${origin}/img/warrior-10.webp`;

  const compactWords = words.map((w) => ({
    hanzi: w.hanzi,
    pinyin: w.pinyin,
    ru: w.ru,
    slug: w.slug || '',
    hsk: Number(w.hsk) || 1,
  }));

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'Марафон китайского воина — Лаоша',
    description,
    url: `${origin}/marathon/`,
    applicationCategory: 'EducationalApplication',
    operatingSystem: 'All',
    inLanguage: ['ru', 'zh'],
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'RUB' },
  };

  const challengeBanner = hasChallenge
    ? `
      <section class="marathon-challenge-banner" aria-label="Вызов от друга">
        <img class="marathon-challenge-img" src="${challengeLvl.img}" alt="Лаоша — ${esc(challengeLvl.rank)}" width="96" height="96" />
        <div class="marathon-challenge-body">
          <span class="marathon-challenge-tag">Вызов от друга</span>
          <h2>Друг прокачал Лаошу до ${challengeLvl.level} уровня — «${esc(challengeLvl.rank)}»</h2>
          <p>${challengeScore && challengeTotal ? `Результат: ${challengeScore} из ${challengeTotal}. ` : ''}Сможешь дойти выше? 10 уровней на время, без регистрации.</p>
        </div>
        <button class="btn btn-primary" type="button" id="marathon-accept-challenge">Принять вызов →</button>
      </section>`
    : '';

  const body = `
    <section class="page-head marathon-page-head">
      <div class="container">
        <div class="eyebrow">Мини-игра и режим заучивания · 10 уровней</div>
        <h1>Марафон китайского воина</h1>
        <p class="page-lead">Пройди 10 уровней сложности на время и прокачай Лаошу от чахлого новичка до легендарного воина Поднебесной. Бесплатно и без регистрации.</p>
      </div>
    </section>

    <section class="section marathon-section">
      <div class="container marathon-container">
        ${challengeBanner}
        <div id="marathon-app" data-origin="${esc(origin)}" data-challenge-level="${hasChallenge ? challengeLvl.level : ''}">
          <div class="marathon-loading">Загружаем арену марафона…</div>
        </div>
      </div>
    </section>

    <section class="section section-soft">
      <div class="container">
        <div class="section-head">
          <h2>Как устроен марафон</h2>
          <p>С каждым уровнем растёт словарный запас, сокращается таймер и исчезают подсказки пиньиня.</p>
        </div>
        <div class="marathon-tiers-grid">
          <div class="card">
            <h3>Уровни 1–2 · Разминка</h3>
            <p>15 базовых слов HSK 1, 12 секунд на ответ, иероглиф вместе с пиньинем. Идеально, чтобы расправить перья.</p>
          </div>
          <div class="card">
            <h3>Уровни 3–5 · Додзё</h3>
            <p>16–18 вопросов, 9–10 секунд, добавляются задания на чистый пиньинь и первые слова из HSK 2.</p>
          </div>
          <div class="card">
            <h3>Уровни 6–8 · Боевой строй</h3>
            <p>Чистые иероглифы без подсказки пиньиня, 8–9 секунд на вопрос и полный словарь HSK 1–2.</p>
          </div>
          <div class="card">
            <h3>Уровни 9–10 · Легенда</h3>
            <p>20 вопросов, 6–7 секунд на ответ и хитрые варианты-ловушки. Доходят только настоящие мастера.</p>
          </div>
        </div>

        <div class="marathon-cta-box">
          <div>
            <h3>Хочешь выучить слова, на которых споткнулся?</h3>
            <p>В тренажёре Лаоши есть умные карточки с интервальным повторением, озвучка, прописи и ещё 3 мини-игры.</p>
          </div>
          <div class="marathon-cta-btns">
            <a class="btn btn-primary" href="/go/web?from=marathon" target="_blank" rel="noopener">Открыть тренажёр</a>
            <a class="btn btn-outline" href="/dictionary/">Открыть словарь</a>
          </div>
        </div>
      </div>
    </section>

    <script id="marathon-words-data" type="application/json">${JSON.stringify(compactWords).replace(/</g, '\\u003c')}</script>
  `;

  return renderLayout({
    title,
    description,
    activeNav: 'marathon',
    canonical: `${origin}/marathon/`,
    ogImage,
    jsonLd,
    body,
    moduleScripts: ['/js/marathon-site.js'],
  });
}
