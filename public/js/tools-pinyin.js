(() => {
  const input = document.getElementById('py-input');
  const colorsCheck = document.getElementById('py-colors');
  const tokensEl = document.getElementById('py-tokens');
  const plainEl = document.getElementById('py-plain');
  const warnEl = document.getElementById('py-warning');
  const speakBtn = document.getElementById('py-speak-btn');
  const copyBtn = document.getElementById('py-copy-btn');
  if (!input || !tokensEl) return;

  let lastPlain = '';
  let timer = null;

  function escHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function convert() {
    const text = input.value.trim();
    if (!text) {
      tokensEl.innerHTML = '<span class="muted">Введи китайский текст выше.</span>';
      plainEl.textContent = '';
      if (warnEl) warnEl.hidden = true;
      lastPlain = '';
      return;
    }
    try {
      const res = await fetch('/api/public/pinyin?text=' + encodeURIComponent(text));
      const data = await res.json();
      const useColors = colorsCheck.checked;
      const plainParts = [];
      const unknownChars = [];

      tokensEl.innerHTML = (data.tokens || [])
        .map((t) => {
          if (t.type === 'punct') {
            plainParts.push(t.text);
            return '<span class="py-punct">' + escHtml(t.text) + '</span>';
          }
          if (t.type === 'unknown') {
            unknownChars.push(t.hanzi);
          }
          const syls = (t.syllables && t.syllables.length)
            ? t.syllables
            : [{ py: t.pinyin, tone: (t.tones && t.tones[0]) || 0 }];

          const pyHtml = syls
            .map((s) => {
              const cls = useColors ? ' tone-' + (s.tone || 0) : '';
              return '<span class="py-syl' + cls + '">' + escHtml(s.py) + '</span>';
            })
            .join(' ');

          plainParts.push(t.pinyin && t.pinyin !== '—' ? t.pinyin : t.hanzi);
          const tag = t.slug ? 'a' : 'span';
          const href = t.slug ? ' href="/dictionary/' + encodeURIComponent(t.slug) + '"' : '';
          const unkCls = t.type === 'unknown' ? ' is-unknown' : '';
          return (
            '<' + tag + ' class="py-token' + unkCls + '"' + href + '>' +
            '<span class="py-token-py">' + pyHtml + '</span>' +
            '<span class="py-token-zh zh">' + escHtml(t.hanzi) + '</span>' +
            (t.ru ? '<span class="py-token-ru">' + escHtml(t.ru) + '</span>' : '') +
            '</' + tag + '>'
          );
        })
        .join('');

      lastPlain = (data.plain || plainParts.join(' '))
        .replace(/\s+([，。！？,.!?；;：:])/g, '$1')
        .replace(/\s{2,}/g, ' ')
        .trim();
      plainEl.textContent = lastPlain;

      if (warnEl) {
        if (unknownChars.length > 0) {
          warnEl.textContent = 'Не удалось определить пиньинь для редких знаков: ' + [...new Set(unknownChars)].join(', ') + '. Проверь написание.';
          warnEl.hidden = false;
        } else {
          warnEl.hidden = true;
        }
      }
    } catch {
      tokensEl.innerHTML = '<span class="muted">Не удалось разобрать текст.</span>';
    }
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(convert, 160);
  }

  input.addEventListener('input', schedule);
  colorsCheck.addEventListener('change', convert);

  document.querySelectorAll('[data-py-sample]').forEach((btn) => {
    btn.addEventListener('click', () => {
      input.value = btn.getAttribute('data-py-sample');
      convert();
    });
  });

  speakBtn.addEventListener('click', () => {
    if (window.laoshaSpeak) window.laoshaSpeak(input.value.trim());
  });

  copyBtn.addEventListener('click', async () => {
    if (!lastPlain) return;
    try {
      await navigator.clipboard.writeText(lastPlain);
      copyBtn.textContent = 'Скопировано ✓';
      setTimeout(() => (copyBtn.textContent = 'Скопировать пиньинь'), 1600);
    } catch {}
  });

  try {
    const params = new URLSearchParams(window.location.search);
    const qText = params.get('text') || params.get('q');
    if (qText && qText.trim()) input.value = qText.trim();
  } catch {}

  convert();
})();
