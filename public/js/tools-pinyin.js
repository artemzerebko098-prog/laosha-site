(() => {
  const input = document.getElementById('py-input');
  const colorsCheck = document.getElementById('py-colors');
  const tokensEl = document.getElementById('py-tokens');
  const plainEl = document.getElementById('py-plain');
  const speakBtn = document.getElementById('py-speak-btn');
  const copyBtn = document.getElementById('py-copy-btn');
  if (!input || !tokensEl) return;

  let lastPlain = '';
  let timer = null;

  async function convert() {
    const text = input.value.trim();
    if (!text) {
      tokensEl.innerHTML = '<span class="muted">Введите китайский текст выше.</span>';
      plainEl.textContent = '';
      lastPlain = '';
      return;
    }
    try {
      const res = await fetch('/api/public/pinyin?text=' + encodeURIComponent(text));
      const data = await res.json();
      const useColors = colorsCheck.checked;
      const plainParts = [];

      tokensEl.innerHTML = (data.tokens || [])
        .map((t) => {
          if (t.type === 'punct') {
            plainParts.push(t.text);
            return '<span class="py-punct">' + t.text + '</span>';
          }
          const tone = (t.tones && t.tones[0]) || 0;
          const toneClass = useColors ? ' tone-' + tone : '';
          plainParts.push(t.pinyin !== '—' ? t.pinyin : t.hanzi);
          const tag = t.slug ? 'a' : 'span';
          const href = t.slug ? ' href="/dictionary/' + encodeURIComponent(t.slug) + '"' : '';
          return (
            '<' + tag + ' class="py-token"' + href + '>' +
            '<span class="py-token-py' + toneClass + '">' + t.pinyin + '</span>' +
            '<span class="py-token-zh zh">' + t.hanzi + '</span>' +
            (t.ru ? '<span class="py-token-ru">' + t.ru + '</span>' : '') +
            '</' + tag + '>'
          );
        })
        .join('');

      lastPlain = plainParts.join(' ').replace(/\s+([，。！？,.!?])/g, '$1').trim();
      plainEl.textContent = lastPlain;
    } catch {
      tokensEl.innerHTML = '<span class="muted">Не удалось разобрать текст.</span>';
    }
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(convert, 180);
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

  convert();
})();
