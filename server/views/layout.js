export function pluralRu(n, one, few, many) {
  const abs = Math.abs(Number(n) || 0);
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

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
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\[([^\]\n]+?)\]\((\/(?!\/)[^\s)]*|https:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>');

  for (const raw of lines) {
    const line = raw.trim();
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
    } else if (line.startsWith('- ') || /^\d+\.\s+/.test(line)) {
      if (!inList) { out.push('<ul>'); inList = true; }
      const item = line.replace(/^(?:-|\d+\.)\s+/, '');
      out.push(`<li>${inline(item)}</li>`);
    } else {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<p>${inline(line)}</p>`);
    }
  }
  if (inList) out.push('</ul>');
  return out.join('\n');
}

export const MAX_CHANNEL_URL = 'https://max.ru/channel_Laosha_cn';
export const TELEGRAM_CHANNEL_URL = 'https://t.me/laosha_cn';

export function renderMaxInvite({ place, text }) {
  return `<p class="channel-invite">${esc(text)} <a href="${MAX_CHANNEL_URL}" target="_blank" rel="noopener" data-channel-place="${esc(place)}">Канал в MAX</a></p>`;
}

const yandexHead = `<meta name="yandex-verification" content="c9902b616c3292c5" />
<meta name="yandex-verification" content="1c734cebc350c04d" />
<!-- Yandex.Metrika counter -->
<script type="text/javascript">
    (function(m,e,t,r,i,k,a){
        m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
        m[i].l=1*new Date();
        for (var j = 0; j < document.scripts.length; j++) {if (document.scripts[j].src === r) { return; }}
        k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)
    })(window, document,'script','https://mc.yandex.ru/metrika/tag.js?id=115994115', 'ym');

    ym(115994115, 'init', {ssr:true, webvisor:true, clickmap:true, ecommerce:"dataLayer", referrer: document.referrer, url: location.href, accurateTrackBounce:true, trackLinks:true});
</script>
<noscript><div><img src="https://mc.yandex.ru/watch/115994115" style="position:absolute; left:-9999px;" alt="" /></div></noscript>
<!-- /Yandex.Metrika counter -->`;

export function renderLayout({
  title,
  description = 'Лаоша — словарь китайского, генератор прописей PDF, конвертер пиньиня, тест уровня и тренажёр.',
  activeNav = '',
  canonical = '',
  ogImage = '',
  noindex = false,
  jsonLd = null,
  body = '',
  scripts = [],
  moduleScripts = [],
  isAdmin = false,
}) {
  const navItems = [
    { key: 'hsk', href: '/hsk/', label: 'Обучение' },
    { key: 'dictionary', href: '/dictionary/', label: 'Словарь' },
    { key: 'marathon', href: '/marathon/', label: 'Марафон' },
    { key: 'tools', href: '/tools/', label: 'Инструменты' },
    { key: 'decks', href: '/decks/', label: 'Наборы' },
    { key: 'reading', href: '/reading/', label: 'Чтение' },
    { key: 'journal', href: '/journal/', label: 'Журнал' },
  ];

  const ldScripts = [];
  if (jsonLd) {
    const arr = Array.isArray(jsonLd) ? jsonLd : [jsonLd];
    for (const obj of arr) {
      ldScripts.push(`<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`);
    }
  }

  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  ${canonical ? `<link rel="canonical" href="${esc(canonical)}" />` : ''}
  ${noindex ? '<meta name="robots" content="noindex, nofollow" />' : ''}
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:type" content="website" />
  <meta property="og:locale" content="ru_RU" />
  ${canonical ? `<meta property="og:url" content="${esc(canonical)}" />` : ''}
  ${ogImage ? `<meta property="og:image" content="${esc(ogImage)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:image" content="${esc(ogImage)}" />` : ''}
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Noto+Sans+SC:wght@400;500;700&display=swap" rel="stylesheet" />
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
  <link rel="icon" type="image/png" sizes="120x120" href="/favicon-120x120.png">
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
  <link rel="stylesheet" href="/css/site.css?v=20261231-dictionary" />
  ${ldScripts.join('\n  ')}
  ${isAdmin ? '' : yandexHead}
</head>
<body>
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="/">
        <span class="brand-mark" aria-hidden="true">老</span>
        <span class="brand-name">Лаоша</span>
      </a>

      <nav class="main-nav" id="main-nav" aria-label="Основная навигация">
        ${navItems
          .map(
            (n) => `<a class="nav-link${activeNav === n.key ? ' is-active' : ''}" href="${n.href}">${esc(n.label)}</a>`,
          )
          .join('')}
        <a class="nav-link nav-saved-mobile" href="/saved/" data-saved-link>
          <span class="saved-heart" aria-hidden="true">♡</span>
          <span>Мои слова</span>
          <span class="saved-count" data-saved-count hidden></span>
        </a>
        <div class="mobile-nav-cta">
          <a class="btn btn-primary" href="/go/web?from=header-mobile" target="_blank" rel="noopener">Открыть тренажёр</a>
        </div>
      </nav>

      <div class="header-actions">
        <a class="header-saved" href="/saved/" data-saved-link>
          <span class="saved-heart" aria-hidden="true">♡</span>
          <span class="header-saved-label">Мои слова</span>
          <span class="saved-count" data-saved-count hidden></span>
        </a>
        <a class="btn btn-primary btn-sm header-cta-desktop" href="/go/web?from=header" target="_blank" rel="noopener">Тренажёр</a>
        <button class="menu-toggle" type="button" aria-label="Открыть меню" aria-controls="main-nav" aria-expanded="false" data-menu-toggle>
          <span></span><span></span><span></span>
        </button>
      </div>
    </div>
  </header>

  <main class="site-main">
    ${body}
  </main>

  <footer class="site-footer">
    <div class="container footer-grid">
      <div>
        <div class="brand footer-brand">
          <span class="brand-mark" aria-hidden="true">老</span>
          <span class="brand-name">Лаоша</span>
        </div>
        <p class="footer-note">Образовательная платформа и публичный словарь китайского языка с живой речью, прописями и тренажёром.</p>
      </div>
      <div>
        <div class="footer-title">Разделы</div>
        <ul class="footer-links">
          <li><a href="/hsk/">Обучение и HSK 1–2</a></li>
          <li><a href="/dictionary/">Словарь</a></li>
          <li><a href="/tools/worksheets/">Генератор прописей PDF</a></li>
          <li><a href="/tools/pinyin/">Конвертер пиньиня</a></li>
          <li><a href="/marathon/">Марафон китайского воина</a></li>
          <li><a href="/tools/level-test/">Экспресс-тест уровня</a></li>
        </ul>
      </div>
      <div>
        <div class="footer-title">Материалы</div>
        <ul class="footer-links">
          <li><a href="/decks/">Тематические наборы</a></li>
          <li><a href="/decks/first-trip-china/">Первая поездка в Китай</a></li>
          <li><a href="/decks/chinese-cafe/">В китайском кафе</a></li>
          <li><a href="/reading/">Чтение HSK 1–2</a></li>
          <li><a href="/journal/">Журнал Лаоши</a></li>
          <li><a href="/saved/">Сохранённые слова</a></li>
          <li><a href="https://max.ru/channel_Laosha_cn" target="_blank" rel="noopener" data-channel-place="footer">Канал в MAX</a></li>
        </ul>
      </div>
      <div>
        <div class="footer-title">Тренажёр Лаоша</div>
        <ul class="footer-links">
          <li><a href="/go/web?from=footer" target="_blank" rel="noopener">Открыть в браузере</a></li>
          <li><a href="/go/telegram?from=footer" target="_blank" rel="noopener">Telegram Mini App</a></li>
          <li><a href="/go/max?from=footer" target="_blank" rel="noopener">MAX Mini App</a></li>
        </ul>
      </div>
    </div>
    <div class="container footer-bottom">
      <span>© ${new Date().getFullYear()} Лаоша — китайский, который ты поймёшь</span>
    </div>
  </footer>

  <script src="/js/site.js" defer></script>
  ${scripts.map((s) => `<script src="${esc(s)}" defer></script>`).join('\n  ')}
  ${moduleScripts.map((s) => `<script type="module" src="${esc(s)}"></script>`).join('\n  ')}
</body>
</html>`;
}
