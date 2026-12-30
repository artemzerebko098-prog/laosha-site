import { esc, renderLayout, renderMaxInvite } from './layout.js';
import { readings } from '../../data/readings.js';

function annotateReading(text, annotate) {
  if (typeof annotate !== 'function') return esc(text).replace(/\n/g, '<br>');
  return String(text || '')
    .split('\n')
    .map((line) =>
      annotate(line)
        .map((part) => {
          if (part.type !== 'word') return esc(part.text || '');
          const attrs = ` class="zh-tap" data-zh="${esc(part.hanzi)}" data-py="${esc(part.pinyin)}" data-ru="${esc(part.ru)}" data-slug="${esc(part.slug || '')}"`;
          if (part.slug) return `<a href="/dictionary/${encodeURIComponent(part.slug)}"${attrs}>${esc(part.hanzi)}</a>`;
          return `<span${attrs}>${esc(part.hanzi)}</span>`;
        })
        .join(''),
    )
    .join('<br>');
}

function collectWords(text, annotate) {
  if (typeof annotate !== 'function') return [];
  const seen = new Set();
  const words = [];
  for (const part of annotate(text)) {
    if (part.type !== 'word' || !part.ru || seen.has(part.hanzi)) continue;
    seen.add(part.hanzi);
    words.push({ hanzi: part.hanzi, pinyin: part.pinyin, ru: part.ru, slug: part.slug || '' });
  }
  return words;
}

export function renderReadingIndex({ origin }) {
  const body = `
    <section class="page-head">
      <div class="container">
        <div class="eyebrow">Чтение HSK 1–2</div>
        <h1>Короткие тексты на китайском</h1>
        <p class="page-lead">Шесть коротких историй и диалогов. Нажми на слово — увидишь пиньинь и перевод, сможешь сохранить его и пройти короткий квиз.</p>
      </div>
    </section>
    <section class="section">
      <div class="container grid-3">
        ${readings
          .map(
            (r) => `<a class="article-card" href="/reading/${encodeURIComponent(r.slug)}/">
              <span class="pill pill-ink">HSK ${r.level} · ${esc(r.kind)}</span>
              <h2>${esc(r.title)}</h2>
              <p lang="zh-CN">${esc(r.text.split('\n')[0])}</p>
            </a>`,
          )
          .join('')}
      </div>
    </section>
  `;
  return renderLayout({
    title: 'Чтение на китайском HSK 1–2 — Лаоша',
    description: 'Шесть коротких текстов для начинающих: диалоги, истории и бытовые ситуации с пиньинем, переводом и квизом.',
    activeNav: 'reading',
    canonical: `${origin}/reading/`,
    body,
  });
}

export function renderReadingStory({ origin, story, annotate }) {
  const next = readings[(readings.indexOf(story) + 1) % readings.length];
  const words = collectWords(story.text, annotate);
  const payload = JSON.stringify({
    words,
    questions: story.questions,
  }).replace(/</g, '\\u003c');

  const body = `
    <section class="page-head">
      <div class="container">
        <nav class="breadcrumbs"><a href="/">Лаоша</a> / <a href="/reading/">Чтение</a> / <span>${esc(story.title)}</span></nav>
        <div class="eyebrow">HSK ${story.level} · ${esc(story.kind)}</div>
        <h1>${esc(story.title)}</h1>
        <p class="page-lead">Читай вслух, нажимай на незнакомые слова и в конце ответь на два вопроса.</p>
      </div>
    </section>
    <section class="section">
      <div class="container reading-body">
        <div class="reading-zh zh" lang="zh-CN">${annotateReading(story.text, annotate)}</div>
        <details class="reading-help">
          <summary>Показать пиньинь</summary>
          <p class="reading-py">${esc(story.pinyin).replace(/\n/g, '<br>')}</p>
        </details>
        <details class="reading-help">
          <summary>Показать перевод</summary>
          <p>${esc(story.translation).replace(/\n/g, '<br>')}</p>
        </details>
        <div class="tool-actions">
          <button type="button" class="btn btn-outline" data-speak="${esc(story.text.replace(/\n/g, ''))}">Послушать текст</button>
          <a class="btn btn-outline" href="/saved/">Сохранённые слова</a>
        </div>
        ${
          words.length
            ? `<div class="article-practice">
                <h2>Слова из текста</h2>
                <ul class="article-word-list">
                  ${words
                    .map(
                      (w) => `<li>
                        <button type="button" class="btn-audio" data-speak="${esc(w.hanzi)}">▶</button>
                        <span class="zh">${esc(w.hanzi)}</span>
                        <span>${esc(w.pinyin)}</span>
                        <span>${esc(w.ru)}</span>
                        ${w.slug ? `<a href="/dictionary/${encodeURIComponent(w.slug)}">карточка</a>` : ''}
                        <button type="button" class="btn btn-outline btn-sm" data-keep-word data-zh="${esc(w.hanzi)}" data-py="${esc(w.pinyin)}" data-ru="${esc(w.ru)}" data-slug="${esc(w.slug)}">Сохранить</button>
                      </li>`,
                    )
                    .join('')}
                </ul>
                <a class="btn btn-outline" href="/tools/worksheets/?words=${encodeURIComponent(words.map((w) => w.hanzi).join(' '))}">Прописи из этих слов</a>
              </div>`
            : ''
        }
        <div class="article-quiz" data-reading-quiz>
          <h2>Два вопроса по тексту</h2>
          <div data-reading-quiz-box></div>
        </div>
        <script type="application/json" data-reading-data>${payload}</script>
        ${renderMaxInvite({ place: 'reading', text: 'Если хочется ещё одну короткую фразу или вечерний квиз — они выходят в канале.' })}
        <p><a class="section-link" href="/reading/${encodeURIComponent(next.slug)}/">Дальше: ${esc(next.title)} →</a></p>
      </div>
    </section>
  `;

  return renderLayout({
    title: `${story.title} — чтение HSK ${story.level} | Лаоша`,
    description: story.translation.replace(/\n/g, ' '),
    activeNav: 'reading',
    canonical: `${origin}/reading/${encodeURIComponent(story.slug)}/`,
    body,
    scripts: ['/js/laosha-learn.js', '/js/reading.js'],
  });
}
