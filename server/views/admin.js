import { esc, formatRuDate, renderLayout } from './layout.js';

export function renderAdminSetup({ error = '', username = '' } = {}) {
  const body = `
    <section class="section">
      <div class="container auth-container">
        <div class="auth-card">
          <div class="eyebrow">Первый вход</div>
          <h1>Создайте доступ в админку</h1>
          <p class="muted">Придумайте логин и надёжный пароль (минимум 8 символов). Они сохранятся в вашей базе — пароль хранится только в зашифрованном виде (scrypt).</p>
          ${error ? `<div class="alert alert-error">${esc(error)}</div>` : ''}
          <form method="POST" action="/admin/setup" class="stack-md">
            <div class="field">
              <label for="setup-user">Логин</label>
              <input id="setup-user" name="username" type="text" value="${esc(username)}" placeholder="artem" minlength="2" maxlength="40" pattern="[a-zA-Z0-9._-]{2,40}" required autocomplete="username" />
              <span class="field-hint">Латинские буквы, цифры, точка, дефис или _.</span>
            </div>
            <div class="field">
              <label for="pwd1">Пароль</label>
              <input id="pwd1" name="password" type="password" minlength="8" required autocomplete="new-password" />
            </div>
            <div class="field">
              <label for="pwd2">Повторите пароль</label>
              <input id="pwd2" name="password_confirm" type="password" minlength="8" required autocomplete="new-password" />
            </div>
            <button class="btn btn-primary" type="submit">Сохранить и войти в админку</button>
          </form>
        </div>
      </div>
    </section>
  `;
  return renderLayout({
    isAdmin: true,
    title: 'Первый вход — Админка Лаоши',
    noindex: true,
    body,
  });
}

export function renderAdminLogin({ error = '', username = '' } = {}) {
  const body = `
    <section class="section">
      <div class="container auth-container">
        <div class="auth-card">
          <div class="eyebrow">Панель управления</div>
          <h1>Вход в админку Лаоши</h1>
          <p class="muted">Введите ваш логин и пароль владельца — браузер сможет запомнить их автоматически.</p>
          ${error ? `<div class="alert alert-error">${esc(error)}</div>` : ''}
          <form method="POST" action="/admin/login" class="stack-md">
            <div class="field">
              <label for="login-user">Логин</label>
              <input id="login-user" name="username" type="text" value="${esc(username)}" placeholder="artem" required autocomplete="username" />
            </div>
            <div class="field">
              <label for="pwd">Пароль</label>
              <input id="pwd" name="password" type="password" required autocomplete="current-password" />
            </div>
            <button class="btn btn-primary" type="submit">Войти</button>
          </form>
        </div>
      </div>
    </section>
  `;
  return renderLayout({
    isAdmin: true,
    title: 'Вход — Админка Лаоши',
    noindex: true,
    body,
  });
}

export function renderAdminPanel({
  tab = 'dashboard',
  username = 'admin',
  dashboard,
  emptySearches = [],
  words = [],
  wordSearch = '',
  editWord = null,
  articles = [],
  editArticle = null,
  daily,
  settings,
  flash = '',
  error = '',
}) {
  const tabs = [
    { key: 'dashboard', label: 'Дашборд' },
    { key: 'empty', label: `Пустые поиски (${dashboard.emptyCount})` },
    { key: 'words', label: `Словарь (${dashboard.totalWords})` },
    { key: 'content', label: 'Журнал и Иероглиф дня' },
    { key: 'settings', label: 'Настройки' },
  ];

  const hints = {
    dashboard: 'Здесь видна живая картина сайта: сколько слов и статей опубликовано, какие страницы открывают чаще всего и сколько раз нажали переход в приложение.',
    empty: 'Слова, которые люди искали на сайте и не нашли. Нажмите «Добавить слово» — оно сразу появится в словаре и попадёт в поиск и sitemap.xml.',
    words: 'Редактор базы словаря: можно найти любое слово, поправить перевод, примеры или добавить новое без программиста.',
    content: 'Управление мини-квизом «Иероглиф дня» на главной странице и статьями в разделе «Журнал».',
    settings: 'Тексты на главной, ссылки на тренажёр (браузер, Telegram, MAX) и смена вашего логина/пароля от админки.',
  };

  let tabHtml = '';

  if (tab === 'dashboard') {
    tabHtml = `
      <div class="admin-hint">${esc(hints.dashboard)}</div>
      <div class="admin-kpi-grid">
        <div class="kpi-card"><div class="kpi-val">${dashboard.stats.words}</div><div class="kpi-lbl">Опубликованных слов</div></div>
        <div class="kpi-card"><div class="kpi-val">${dashboard.totalPageviews}</div><div class="kpi-lbl">Просмотров страниц</div></div>
        <div class="kpi-card"><div class="kpi-val">${dashboard.clicks.web + dashboard.clicks.telegram + dashboard.clicks.max}</div><div class="kpi-lbl">Переходов в тренажёр</div></div>
        <div class="kpi-card"><div class="kpi-val">${dashboard.emptyCount}</div><div class="kpi-lbl">Пустых поисков в очереди</div></div>
      </div>

      <div class="split-2" style="margin-top:1.5rem;">
        <div class="admin-card">
          <h2>Переходы в приложение по каналам</h2>
          <table class="admin-table">
            <tbody>
              <tr><td>Веб-тренажёр</td><td><strong>${dashboard.clicks.web}</strong></td></tr>
              <tr><td>Telegram Mini App</td><td><strong>${dashboard.clicks.telegram}</strong></td></tr>
              <tr><td>MAX Mini App</td><td><strong>${dashboard.clicks.max}</strong></td></tr>
            </tbody>
          </table>
        </div>
        <div class="admin-card">
          <h2>Популярные страницы</h2>
          ${
            dashboard.topPages.length
              ? `<table class="admin-table">
                  <thead><tr><th>Путь</th><th>Просмотры</th></tr></thead>
                  <tbody>
                    ${dashboard.topPages.map((p) => `<tr><td><code>${esc(p.path)}</code></td><td><strong>${p.c}</strong></td></tr>`).join('')}
                  </tbody>
                </table>`
              : '<p class="muted">Пока нет просмотров.</p>'
          }
        </div>
      </div>
    `;
  } else if (tab === 'empty') {
    tabHtml = `
      <div class="admin-hint">${esc(hints.empty)}</div>
      <div class="admin-card">
        <h2>Что люди искали и не нашли</h2>
        ${
          emptySearches.length
            ? `<div class="table-scroll"><table class="admin-table">
                <thead><tr><th>Запрос</th><th>Сколько раз</th><th>Последний раз</th><th>Действия</th></tr></thead>
                <tbody>
                  ${emptySearches
                    .map(
                      (row) => `<tr>
                        <td><strong>${esc(row.query)}</strong></td>
                        <td>${row.count}</td>
                        <td>${formatRuDate(row.last_searched_at)}</td>
                        <td class="table-actions">
                          <a class="btn btn-primary btn-sm" href="/admin?tab=words&prefill=${encodeURIComponent(row.query)}">Добавить слово</a>
                          <form method="POST" action="/admin/empty/hide" style="display:inline;">
                            <input type="hidden" name="id" value="${row.id}" />
                            <button class="btn btn-outline btn-sm" type="submit">Скрыть</button>
                          </form>
                        </td>
                      </tr>`,
                    )
                    .join('')}
                </tbody>
              </table></div>`
            : '<p class="muted">Очередь пустых поисков чиста — все запросы пользователей нашлись в словаре.</p>'
        }
      </div>
    `;
  } else if (tab === 'words') {
    const w = editWord || { id: '', slug: '', hanzi: '', pinyin: '', ru: '', hsk: 1, pos: 'слово', examples: [], notes: '', verified: 1, published: 1 };
    const exText = (w.examples || []).map((e) => `${e.zh} | ${e.py} | ${e.ru}`).join('\n');
    tabHtml = `
      <div class="admin-hint">${esc(hints.words)}</div>
      <div class="split-2-wide">
        <div class="admin-card">
          <h2>${w.id ? `Редактирование слова: ${esc(w.hanzi)}` : 'Добавить новое слово в словарь'}</h2>
          <form method="POST" action="/admin/words/save" class="stack-md">
            ${w.id ? `<input type="hidden" name="id" value="${w.id}" />` : ''}
            <div class="controls-grid">
              <div class="field">
                <label>Иероглиф *</label>
                <input name="hanzi" value="${esc(w.hanzi)}" required placeholder="Например: 想念" />
              </div>
              <div class="field">
                <label>Пиньинь с тонами *</label>
                <input name="pinyin" value="${esc(w.pinyin)}" required placeholder="Например: xiǎngniàn" />
              </div>
            </div>
            <div class="field">
              <label>Русский перевод *</label>
              <input name="ru" value="${esc(w.ru)}" required placeholder="Например: скучать по кому-либо" />
            </div>
            <div class="controls-grid">
              <div class="field">
                <label>Уровень HSK</label>
                <select name="hsk">
                  ${[1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}"${Number(w.hsk) === n ? ' selected' : ''}>HSK ${n}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label>Часть речи</label>
                <input name="pos" value="${esc(w.pos)}" placeholder="глагол / фраза / существительное" />
              </div>
              <div class="field">
                <label>URL slug (опционально)</label>
                <input name="slug" value="${esc(w.slug)}" placeholder="авто из пиньиня" />
              </div>
            </div>
            <div class="field">
              <label>Примеры (по одному на строку: Китайский | Пиньинь | Перевод)</label>
              <textarea name="examples" rows="3" placeholder="我很想你。 | Wǒ hěn xiǎng nǐ. | Я очень по тебе скучаю.">${esc(exText)}</textarea>
            </div>
            <div class="field">
              <label>Заметка редакции (опционально)</label>
              <textarea name="notes" rows="2" placeholder="Частые ошибки или культурный контекст">${esc(w.notes)}</textarea>
            </div>
            <div class="controls-grid">
              <label class="checkbox-field"><input type="checkbox" name="verified" value="1"${w.verified ? ' checked' : ''} /><span>Проверено редакцией</span></label>
              <label class="checkbox-field"><input type="checkbox" name="published" value="1"${w.published ? ' checked' : ''} /><span>Опубликовано (попадает в sitemap.xml)</span></label>
              <div class="field"><label>Показать не раньше (UTC, необязательно)</label><input type="datetime-local" name="publish_at" value="${esc((w.publish_at || '').slice(0, 16))}" /></div>
            </div>
            <div class="tool-actions">
              <button class="btn btn-primary" type="submit">${w.id ? 'Сохранить изменения' : 'Добавить слово'}</button>
              ${w.id ? '<a class="btn btn-outline" href="/admin?tab=words">Отмена</a>' : ''}
            </div>
          </form>
        </div>

        <div class="admin-card">
          <h2>Слова в базе</h2>
          <form method="GET" action="/admin" class="inline-search" style="margin-bottom:1rem;">
            <input type="hidden" name="tab" value="words" />
            <input type="search" name="q" value="${esc(wordSearch)}" placeholder="Поиск по иероглифу, пиньиню или переводу..." />
            <button class="btn btn-outline btn-sm" type="submit">Найти</button>
          </form>
          <div class="admin-list">
            ${words
              .map(
                (item) => `<div class="admin-list-row">
                  <div>
                    <strong class="zh">${esc(item.hanzi)}</strong>
                    <span>${esc(item.pinyin)}</span> —
                    <span class="muted">${esc(item.ru)}</span>
                    <span class="badge-hsk">HSK ${item.hsk}</span>
                    ${item.published ? '' : '<span class="pill pill-coral">Скрыто</span>'}
                  </div>
                  <div class="table-actions">
                    <a class="btn btn-outline btn-sm" href="/admin?tab=words&edit=${item.id}">Править</a>
                    <a class="btn btn-outline btn-sm" href="/dictionary/${encodeURIComponent(item.slug)}" target="_blank">↗</a>
                  </div>
                </div>`,
              )
              .join('')}
          </div>
        </div>
      </div>
    `;
  } else if (tab === 'content') {
    const a = editArticle || { id: '', slug: '', title: '', excerpt: '', tag: 'Журнал', read_minutes: 4, body: '', verified: 1, published: 1 };
    tabHtml = `
      <div class="admin-hint">${esc(hints.content)}</div>
      <div class="stack-lg">
        <div class="admin-card">
          <h2>Иероглиф дня на главной</h2>
          <form method="POST" action="/admin/daily/save" class="stack-md">
            <div class="controls-grid">
              <div class="field"><label>Иероглиф / слово</label><input name="hanzi" value="${esc(daily.hanzi)}" required /></div>
              <div class="field"><label>Пиньинь</label><input name="pinyin" value="${esc(daily.pinyin)}" required /></div>
            </div>
            <div class="field"><label>Вопрос для читателя</label><input name="question" value="${esc(daily.question)}" required /></div>
            <div class="controls-grid">
              <div class="field"><label>Вариант 1</label><input name="opt0" value="${esc(daily.options[0] || '')}" required /></div>
              <div class="field"><label>Вариант 2</label><input name="opt1" value="${esc(daily.options[1] || '')}" required /></div>
              <div class="field"><label>Вариант 3</label><input name="opt2" value="${esc(daily.options[2] || '')}" required /></div>
              <div class="field">
                <label>Правильный вариант</label>
                <select name="correct_index">
                  <option value="0"${daily.correct_index === 0 ? ' selected' : ''}>Вариант 1</option>
                  <option value="1"${daily.correct_index === 1 ? ' selected' : ''}>Вариант 2</option>
                  <option value="2"${daily.correct_index === 2 ? ' selected' : ''}>Вариант 3</option>
                </select>
              </div>
            </div>
            <div class="field"><label>Пояснение после ответа</label><textarea name="explanation" rows="2" required>${esc(daily.explanation)}</textarea></div>
            <div><button class="btn btn-primary" type="submit">Обновить «Иероглиф дня»</button></div>
          </form>
        </div>

        <div class="split-2-wide">
          <div class="admin-card">
            <h2>${a.id ? 'Редактировать статью' : 'Новая статья в журнал'}</h2>
            <form method="POST" action="/admin/articles/save" class="stack-md">
              ${a.id ? `<input type="hidden" name="id" value="${a.id}" />` : ''}
              <div class="field"><label>Заголовок *</label><input name="title" value="${esc(a.title)}" required /></div>
              <div class="controls-grid">
                <div class="field"><label>Slug (латиница)</label><input name="slug" value="${esc(a.slug)}" placeholder="my-article-slug" /></div>
                <div class="field"><label>Рубрика</label><input name="tag" value="${esc(a.tag)}" /></div>
                <div class="field"><label>Минут чтения</label><input name="read_minutes" type="number" min="1" value="${a.read_minutes}" /></div>
              </div>
              <div class="field"><label>Короткий анонс</label><textarea name="excerpt" rows="2">${esc(a.excerpt)}</textarea></div>
              <div class="field"><label>Текст (поддерживаются ## заголовки, **жирный**, списки -)</label><textarea name="body" rows="8" required>${esc(a.body)}</textarea></div>
              <div class="controls-grid">
                <label class="checkbox-field"><input type="checkbox" name="verified" value="1"${a.verified ? ' checked' : ''} /><span>Проверено редакцией</span></label>
                <label class="checkbox-field"><input type="checkbox" name="published" value="1"${a.published ? ' checked' : ''} /><span>Опубликовано</span></label>
                <div class="field"><label>Показать не раньше (UTC, необязательно)</label><input type="datetime-local" name="publish_at" value="${esc((a.publish_at || '').slice(0, 16))}" /></div>
              </div>
              <div class="tool-actions">
                <button class="btn btn-primary" type="submit">Сохранить статью</button>
                ${a.id ? '<a class="btn btn-outline" href="/admin?tab=content">Новая статья</a>' : ''}
              </div>
            </form>
          </div>

          <div class="admin-card">
            <h2>Статьи журнала (${articles.length})</h2>
            <div class="admin-list">
              ${articles
                .map(
                  (art) => `<div class="admin-list-row">
                    <div>
                      <strong>${esc(art.title)}</strong>
                      <div class="muted">${esc(art.tag)} · ${art.published ? 'Опубликовано' : 'Черновик'}</div>
                    </div>
                    <div class="table-actions">
                      <a class="btn btn-outline btn-sm" href="/admin?tab=content&editArticle=${art.id}">Править</a>
                      <a class="btn btn-outline btn-sm" href="/journal/${encodeURIComponent(art.slug)}" target="_blank">↗</a>
                    </div>
                  </div>`,
                )
                .join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  } else if (tab === 'settings') {
    tabHtml = `
      <div class="admin-hint">${esc(hints.settings)}</div>
      <div class="split-2">
        <div class="admin-card">
          <h2>Настройки сайта и ссылок</h2>
          <form method="POST" action="/admin/settings/save" class="stack-md">
            <div class="field"><label>Заголовок на главной</label><input name="hero_title" value="${esc(settings.hero_title)}" required /></div>
            <div class="field"><label>Подзаголовок на главной</label><textarea name="hero_subtitle" rows="3" required>${esc(settings.hero_subtitle)}</textarea></div>
            <div class="field"><label>Ссылка на веб-тренажёр</label><input name="app_web_url" value="${esc(settings.app_web_url)}" required /></div>
            <div class="field"><label>Ссылка на Telegram Mini App</label><input name="app_tg_url" value="${esc(settings.app_tg_url)}" required /></div>
            <div class="field"><label>Ссылка на MAX Mini App</label><input name="app_max_url" value="${esc(settings.app_max_url)}" required /></div>
            <div class="field"><label>Telegram-канал</label><input name="tg_channel_url" value="${esc(settings.tg_channel_url)}" /></div>
            <div><button class="btn btn-primary" type="submit">Сохранить настройки</button></div>
          </form>
        </div>

        <div class="admin-card">
          <h2>Сменить логин и пароль</h2>
          <p class="muted" style="margin-top:0;">Текущий логин: <strong>${esc(username)}</strong>. Оставьте поля нового пароля пустыми, если хотите поменять только логин.</p>
          <form method="POST" action="/admin/credentials" class="stack-md">
            <div class="field">
              <label for="cred-cur">Текущий пароль *</label>
              <input id="cred-cur" name="current_password" type="password" required autocomplete="current-password" />
            </div>
            <div class="field">
              <label for="cred-user">Новый логин</label>
              <input id="cred-user" name="new_username" type="text" value="${esc(username)}" minlength="2" maxlength="40" pattern="[a-zA-Z0-9._-]{2,40}" required autocomplete="username" />
            </div>
            <div class="field">
              <label for="cred-pwd">Новый пароль (опционально, от 8 символов)</label>
              <input id="cred-pwd" name="new_password" type="password" minlength="8" autocomplete="new-password" />
            </div>
            <div class="field">
              <label for="cred-pwd2">Повторите новый пароль</label>
              <input id="cred-pwd2" name="new_password_confirm" type="password" minlength="8" autocomplete="new-password" />
            </div>
            <div><button class="btn btn-outline" type="submit">Обновить доступ</button></div>
          </form>
        </div>
      </div>
    `;
  }

  const body = `
    <section class="page-head">
      <div class="container admin-head-row">
        <div>
          <div class="eyebrow">Панель управления Лаоши · вход: ${esc(username)}</div>
          <h1>Админка сайта</h1>
        </div>
        <div class="table-actions">
          <a class="btn btn-outline btn-sm" href="/" target="_blank">Открыть сайт ↗</a>
          <form method="POST" action="/admin/logout" style="display:inline;">
            <button class="btn btn-outline btn-sm" type="submit">Выйти</button>
          </form>
        </div>
      </div>
      <div class="container">
        <div class="admin-tabs">
          ${tabs
            .map(
              (t) => `<a class="admin-tab${tab === t.key ? ' is-active' : ''}" href="/admin?tab=${t.key}">${esc(t.label)}</a>`,
            )
            .join('')}
        </div>
        ${flash ? `<div class="alert alert-ok">${esc(flash)}</div>` : ''}
        ${error ? `<div class="alert alert-error">${esc(error)}</div>` : ''}
      </div>
    </section>

    <section class="section">
      <div class="container">
        ${tabHtml}
      </div>
    </section>
  `;

  return renderLayout({
    isAdmin: true,
    title: 'Админка — Лаоша',
    noindex: true,
    body,
  });
}
