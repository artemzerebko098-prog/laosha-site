import { esc, renderLayout } from './layout.js';
import { readings } from '../../data/readings.js';

export function readingPage(origin, story, widget) {
  const title = story ? story.title : 'Чтение на китайском для начинающих';
  const next = readings[(readings.indexOf(story)+1)%readings.length];
  const body = `<section class="page-head"><div class="container">
    <a href="/journal/">Журнал</a> / <a href="/reading/">Чтение</a>
    <h1>${esc(title)}</h1>
    <p>${story ? `HSK ${story.level} · ${story.kind}` : 'Выберите текст, разберите слова и ответьте на два вопроса.'}</p>
    </div></section>` + (story ? `<section class="section"><div class="container reading-body">
    <div class="prose" lang="zh-CN"><p>${esc(story.text)}</p></div>
    <details><summary>Показать перевод</summary><p>${esc(story.translation)}</p></details>
    ${widget}
    <a class="section-link" href="/reading/${next.slug}/">Дальше · ${esc(next.title)} →</a>
    </div></section>` : `<section class="section"><div class="container grid-3">
    ${readings.map(r=>`<a class="article-card" href="/reading/${r.slug}/">
      <span class="pill pill-ink">HSK ${r.level} · ${r.kind}</span>
      <h2>${esc(r.title)}</h2><p lang="zh-CN">${esc(r.text.split('\n')[0])}</p></a>`).join('')}
    </div></section>`);
  return renderLayout({title:title+' — Лаоша', description:story?.translation || title,
    activeNav:'journal', canonical:origin+'/reading/'+(story?story.slug+'/':''), body,
    scripts:story?['/js/reading.js']:[]});
}

export function reader(text, segment, questions) {
  const runs = {};
  for (const part of new Set(text.match(/\p{Script=Han}+/gu))) {
    if (part.length <= 600) runs[part] = segment(part).tokens.map(({hanzi,pinyin,ru})=>({hanzi,pinyin,ru}));
  }
  const data = JSON.stringify({runs,questions}).replaceAll('<','\\u003c');
  return `<div id="practice">
    <dialog id="word-dialog" aria-labelledby="read-word">
      <h2 id="read-word" lang="zh-CN"></h2><p id="read-meaning"></p>
      <div class="tool-actions"><button class="btn btn-outline" id="read-audio">Послушать</button>
      <button class="btn btn-primary" id="read-save"></button>
      <button class="btn btn-outline" id="read-close">Закрыть</button></div>
      <p role="status" id="read-status"></p>
    </dialog>
    <details id="read-saved" hidden><summary>Мои слова на этом устройстве</summary>
      <div class="tool-actions"></div><a class="section-link">В прописи →</a></details>
    <div id="read-quiz"></div>
    <script type="application/json" id="read-data">${data}</script>
    <p class="muted">Еще немного практики? <a data-placement="${questions?'reading':'journal'}" href="https://max.ru/channel_Laosha_cn" target="_blank" rel="noopener">Короткие разборы и вечерний квиз в MAX →</a></p>
    ${questions?'':'<a class="section-link" href="/reading/">Почитать тексты HSK 1–2 →</a>'}
  </div>`;
}
