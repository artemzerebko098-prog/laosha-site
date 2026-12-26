export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatRuDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('ru-RU', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return String(iso).slice(0, 10);
  }
}

export function renderMarkdownLite(md) {
  const lines = String(md || '').split(/\r?\n/);
  const out = [];
  let inList = false;

  const inline = (txt) =>
    esc(txt)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (inList) {
        out.push('</ul>');
        inList = false;
      }
      continue;
    }
    if (line.startsWith('### ')) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h3>${inline(line.slice(4))}</h3>`);
    } else if (line.startsWith('## ')) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h2>${inline(line.slice(3))}</h2>`);
    } else if (/^[-•]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
      if (!inList) { out.push('<ul>'); inList = true; }
      const item = line.replace(/^([-•]|\d+\.)\s+/, '');
      out.push(`<li>${inline(item)}</li>`);
    } else {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<p>${inline(line)}</p>`);
    }
  }
  if (inList) out.push('</ul>');
  return out.join('\n');
}

export function renderLayout({
  title,
  description = 'Лаоша — словарь китайского языка HSK 1–2, генератор прописей PDF, конвертер пиньиня и быстрый тест уровня.',
  activeNav = '',
  canonical = '',
  jsonLd = null,
  body = '',
  scripts = [],
  noindex = false,
}) {
  const navItems = [
    { key: 'home', label: 'Лаоша', href: '/' },
    { key: 'dictionary', label: 'Словарь', href: '/dictionary/' },
    { key: 'tools', label: 'Инструменты', href: '/tools/' },
    { key: 'hsk', label: 'HSK', href: '/hsk/' },
    { key: 'journal', label: 'Журнал', href: '/journal/' },
    { key: 'decks', label: 'Наборы', href: '/decks/' },
  ];

  const ldScripts = (Array.isArray(jsonLd) ? jsonLd : jsonLd ? [jsonLd] : [])
    .map((obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`)
    .join('\n');

  const extraScripts = scripts.map((s) => `<script src="${esc(s)}" defer></script>`).join('\n');

  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  ${canonical ? `<link rel="canonical" href="${esc(canonical)}" />` : ''}
  ${noindex ? '<meta name="robots" content="noindex,nofollow" />' : ''}
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:type" content="website" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Noto+Sans+SC:wght@400;500;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/css/site.css" />
  ${ldScripts}
</head>
<body>
  <header class="site-header no-print">
    <div class="container header-inner">
      <a class="brand" href="/" aria-label="Лаоша — на главную">
        <span class="brand-mark" aria-hidden="true">老</span>
        <span class="brand-name">Лаоша</span>
      </a>
      <nav class="main-nav" aria-label="Основная навигация">
        ${navItems
          .map(
            (item) =>
              `<a class="nav-link${activeNav === item.key ? ' is-active' : ''}" href="${item.href}">${item.label}</a>`,
          )
          .join('')}
      </nav>
      <div class="header-actions">
        <a class="btn btn-primary btn-sm" href="/go/web?from=header" target="_blank" rel="noopener">Открыть тренажёр</a>
        <button class="menu-toggle" type="button" aria-label="Открыть меню" aria-expanded="false" data-menu-toggle>
          <span></span><span></span><span></span>
        </button>
      </div>
    </div>
    <div class="mobile-nav" data-mobile-nav hidden>
      <div class="container mobile-nav-inner">
        ${navItems
          .map(
            (item) =>
              `<a class="mobile-nav-link${activeNav === item.key ? ' is-active' : ''}" href="${item.href}">${item.label}</a>`,
          )
          .join('')}
        <a class="btn btn-primary" href="/go/web?from=mobile-nav" target="_blank" rel="noopener">Открыть тренажёр</a>
      </div>
    </div>
  </header>

  <main class="site-main">
    ${body}
  </main>

  <footer class="site-footer no-print">
    <div class="container footer-grid">
      <div class="footer-brand">
        <div class="brand">
          <span class="brand-mark" aria-hidden="true">老</span>
          <span class="brand-name">Лаоша</span>
        </div>
        <p class="footer-note">Спокойная русскоязычная платформа для изучения китайского языка: проверенный словарь, прописи, пиньинь и ежедневный тренажёр.</p>
      </div>
      <div>
        <div class="footer-title">Разделы</div>
        <ul class="footer-links">
          <li><a href="/dictionary/">Словарь HSK 1–2</a></li>
          <li><a href="/tools/">Бесплатные инструменты</a></li>
          <li><a href="/hsk/">Уровни HSK</a></li>
          <li><a href="/decks/">Тематические наборы</a></li>
          <li><a href="/journal/">Журнал</a></li>
        </ul>
      </div>
      <div>
        <div class="footer-title">Инструменты</div>
        <ul class="footer-links">
          <li><a href="/tools/worksheets/">Генератор прописей PDF</a></li>
          <li><a href="/tools/pinyin/">Конвертер в пиньинь</a></li>
          <li><a href="/tools/level-test/">Тест уровня китайского</a></li>
        </ul>
      </div>
      <div>
        <div class="footer-title">Тренажёр и открытые данные</div>
        <ul class="footer-links">
          <li><a href="/go/web?from=footer" target="_blank" rel="noopener">Веб-тренажёр Лаоша</a></li>
          <li><a href="/go/telegram?from=footer" target="_blank" rel="noopener">Мини-приложение в Telegram</a></li>
          <li><a href="/go/max?from=footer" target="_blank" rel="noopener">Мини-приложение в MAX</a></li>
          <li><a href="/llms.txt">llms.txt</a> · <a href="/sitemap.xml">sitemap.xml</a></li>
        </ul>
      </div>
    </div>
    <div class="container footer-bottom">
      <span>© ${new Date().getFullYear()} Лаоша</span>
      <a class="footer-admin-link" href="/admin">Панель управления</a>
    </div>
  </footer>

  <script src="/js/site.js" defer></script>
  ${extraScripts}
</body>
</html>`;
}
