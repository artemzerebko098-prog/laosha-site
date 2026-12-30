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
  let goalTimer = null;
  let lastGoalText = '';
  const goal = (name, params) => {
    try {
      if (typeof window.laoshaGoal === 'function') window.laoshaGoal(name, params);
    } catch {}
  };

  function scheduleConvertGoal() {
    clearTimeout(goalTimer);
    goalTimer = setTimeout(() => {
      const text = input.value.trim();
      if (!text || text === lastGoalText) return;
      lastGoalText = text;
      const n = [...text].length;
      const bucket = n <= 5 ? '1-5' : n <= 20 ? '6-20' : n <= 50 ? '21-50' : '51+';
      goal('pinyin_convert', { length: bucket });
    }, 1500);
  }

  function escHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderWordCards(words) {
    return (words || [])
      .map((w) => {
        const tag = w.slug ? 'a' : 'span';
        const href = w.slug ? ' href="/dictionary/' + encodeURIComponent(w.slug) + '"' : '';
        return (
          '<' + tag + ' class="py-token"' + href + '>' +
          '<span class="py-token-py">' + escHtml(w.pinyin || '') + '</span>' +
          '<span class="py-token-zh zh">' + escHtml(w.hanzi || '') + '</span>' +
          (w.ru ? '<span class="py-token-ru">' + escHtml(w.ru) + '</span>' : '') +
          '</' + tag + '>'
        );
      })
      .join('');
  }

  async function convert() {
    const text = input.value.trim();
    if (!text) {
      tokensEl.innerHTML = '<span class="muted">Введи иероглифы, пиньинь или русское слово.</span>';
      plainEl.textContent = '';
      if (warnEl) warnEl.hidden = true;
      lastPlain = '';
      return;
    }
    try {
      const res = await fetch('/api/public/pinyin?text=' + encodeURIComponent(text));
      const data = await res.json();
      const useColors = colorsCheck.checked;
      const rec = data.recognition || {};

      if (data.kind === 'ru' || data.kind === 'pinyin' || data.kind === 'mixed') {
        const words = rec.words || [];
        const amb = rec.ambiguous || [];
        if (amb.length) {
          tokensEl.innerHTML = amb
            .map((item) => {
              const flat = Array.isArray(item.candidates) && item.candidates[0] && item.candidates[0].hanzi
                ? item.candidates
                : [].concat(...(item.candidates || []));
              return '<div class="ws-ambig"><p>Для «' + escHtml(item.input) + '» есть несколько вариантов:</p>' + renderWordCards(flat) + '</div>';
            })
            .join('');
          lastPlain = data.marked || data.plain || '';
          plainEl.textContent = lastPlain;
        } else if (words.length) {
          tokensEl.innerHTML = renderWordCards(words);
          lastPlain = words.map((w) => w.pinyin).join(' ');
          plainEl.textContent = data.kind === 'pinyin' ? (data.marked || lastPlain) : lastPlain;
        } else {
          tokensEl.innerHTML = '<span class="muted">Не нашли китайское соответствие. Проверь написание или открой словарь.</span>';
          lastPlain = data.marked || '';
          plainEl.textContent = lastPlain;
        }
        if (warnEl) {
          if (rec.unrecognized && rec.unrecognized.length) {
            warnEl.hidden = false;
            warnEl.textContent = 'Не распознали: ' + rec.unrecognized.join(', ');
          } else warnEl.hidden = true;
        }
        return;
      }

      if (data.kind === 'unknown') {
        tokensEl.innerHTML = '<span class="muted">' + escHtml(data.message || 'Не получилось разобрать этот ввод.') + '</span>';
        plainEl.textContent = '';
        lastPlain = '';
        return;
      }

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
        const missing = (data.tokens || []).filter((t) => t.type === 'word' && t.hanzi && t.hanzi.length > 1 && !t.ru).map((t) => t.hanzi);
        if (unknownChars.length > 0) {
          warnEl.textContent = 'Не удалось определить пиньинь для редких знаков: ' + [...new Set(unknownChars)].join(', ') + '. Проверь написание.';
          warnEl.hidden = false;
        } else if (missing.length) {
          warnEl.textContent = 'Для некоторых слов нет проверенного перевода: ' + missing.join(', ') + '.';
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

  input.addEventListener('input', () => {
    schedule();
    scheduleConvertGoal();
  });
  colorsCheck.addEventListener('change', convert);

  document.querySelectorAll('[data-py-sample]').forEach((btn) => {
    btn.addEventListener('click', () => {
      input.value = btn.getAttribute('data-py-sample');
      convert();
      scheduleConvertGoal();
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
  if (input.value.trim() && /[?&](text|q)=/.test(window.location.search)) scheduleConvertGoal();

  convert();
})();
