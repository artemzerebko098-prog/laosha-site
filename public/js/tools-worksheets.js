(() => {
  const input = document.getElementById('ws-input');
  const gridSelect = document.getElementById('ws-grid');
  const traceSelect = document.getElementById('ws-trace');
  const pinyinCheck = document.getElementById('ws-pinyin');
  const ruCheck = document.getElementById('ws-ru');
  const rowsEl = document.getElementById('ws-rows');
  const printBtn = document.getElementById('ws-print-btn');
  const statusEl = document.getElementById('ws-status');
  if (!input || !rowsEl) return;

  function cellSvg(char, mode, gridType) {
    const diag =
      gridType === 'mi'
        ? '<line x1="2" y1="2" x2="98" y2="98" stroke="#E5E0D6" stroke-width="1" stroke-dasharray="3 3" />' +
          '<line x1="98" y1="2" x2="2" y2="98" stroke="#E5E0D6" stroke-width="1" stroke-dasharray="3 3" />'
        : '';
    let textEl = '';
    if (mode === 'guide') {
      textEl = '<text x="50" y="72" text-anchor="middle" font-size="64" font-family="\'Noto Sans SC\', sans-serif" fill="#20232B">' + char + '</text>';
    } else if (mode === 'trace') {
      textEl = '<text x="50" y="72" text-anchor="middle" font-size="64" font-family="\'Noto Sans SC\', sans-serif" fill="#D4CFC5">' + char + '</text>';
    }
    return (
      '<svg viewBox="0 0 100 100">' +
      '<rect x="1.5" y="1.5" width="97" height="97" fill="#FFFFFF" stroke="#B8B2A6" stroke-width="1.8" />' +
      '<line x1="50" y1="1.5" x2="50" y2="98.5" stroke="#E5E0D6" stroke-width="1" stroke-dasharray="4 4" />' +
      '<line x1="1.5" y1="50" x2="98.5" y2="50" stroke="#E5E0D6" stroke-width="1" stroke-dasharray="4 4" />' +
      diag +
      textEl +
      '</svg>'
    );
  }

  let timer = null;
  async function render() {
    const raw = input.value.trim();
    const gridType = gridSelect.value;
    const traceCount = Number(traceSelect.value) || 3;
    const showPy = pinyinCheck.checked;
    const showRu = ruCheck.checked;

    const hanziChars = [...raw].filter((ch) => /\p{Script=Han}/u.test(ch));
    if (!hanziChars.length) {
      rowsEl.innerHTML = '<p class="muted">Введите хотя бы один китайский иероглиф выше.</p>';
      if (previewEl) previewEl.hidden = true;
      statusEl.textContent = 'Нет иероглифов';
      return;
    }

    statusEl.textContent = 'Обновляем лист…';
    let tokens = [];
    try {
      const res = await fetch('/api/public/pinyin?text=' + encodeURIComponent(raw));
      const data = await res.json();
      tokens = (data.tokens || []).filter((t) => t.type === 'word' || t.type === 'unknown');
    } catch {
      tokens = hanziChars.map((ch) => ({ hanzi: ch, pinyin: '', ru: '' }));
    }

    const rowEntries = [];
    for (const tok of tokens) {
      const chars = [...tok.hanzi];
      const pyParts = String(tok.pinyin || '').split(/\s+/).filter(Boolean);
      chars.forEach((ch, idx) => {
        rowEntries.push({
          char: ch,
          py: pyParts.length === chars.length ? pyParts[idx] : (idx === 0 ? tok.pinyin : ''),
          ru: idx === 0 ? tok.ru : '',
        });
      });
    }

    const limited = rowEntries.slice(0, 14);
    rowsEl.innerHTML = limited
      .map((entry) => {
        const cells = [];
        for (let i = 0; i < 10; i += 1) {
          const mode = i === 0 ? 'guide' : i <= traceCount ? 'trace' : 'blank';
          cells.push('<div class="ws-cell">' + cellSvg(entry.char, mode, gridType) + '</div>');
        }
        const head =
          showPy || showRu
            ? '<div class="ws-row-head">' +
              (showPy && entry.py ? '<span class="ws-row-py">' + entry.py + '</span>' : '') +
              (showRu && entry.ru ? '<span class="ws-row-ru">' + entry.ru + '</span>' : '') +
              '</div>'
            : '';
        return '<div class="ws-row">' + head + '<div class="ws-cells">' + cells.join('') + '</div></div>';
      })
      .join('');

    statusEl.textContent = 'Строк на листе: ' + limited.length + ' · Готово к печати А4';
    renderStrokePreview(limited);
  }

  // Экранный предпросмотр порядка черт (в печать А4 не попадает)
  const previewEl = document.getElementById('ws-stroke-preview');
  const previewChars = document.getElementById('ws-stroke-chars');
  const strokeCache = {};
  const GRID =
    '<rect x="6" y="6" width="1012" height="1012" rx="40" fill="#FFFFFF" stroke="#D8D2C5" stroke-width="12" />' +
    '<line x1="512" y1="6" x2="512" y2="1018" stroke="#E5E0D6" stroke-width="8" stroke-dasharray="36 36" />' +
    '<line x1="6" y1="512" x2="1018" y2="512" stroke="#E5E0D6" stroke-width="8" stroke-dasharray="36 36" />';
  let previewToken = 0;
  function loadStrokes(ch) {
    if (strokeCache[ch]) return strokeCache[ch];
    strokeCache[ch] = fetch('/api/strokes/' + encodeURIComponent(ch))
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    return strokeCache[ch];
  }
  function escHtml(t) {
    return String(t || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  }
  async function renderStrokePreview(entries) {
    if (!previewEl || !previewChars) return;
    const token = ++previewToken;
    const seen = new Set();
    const uniq = [];
    entries.forEach((e) => {
      if (!seen.has(e.char)) {
        seen.add(e.char);
        uniq.push(e);
      }
    });
    const loaded = await Promise.all(uniq.map((e) => loadStrokes(e.char)));
    if (token !== previewToken) return;
    const html = uniq
      .map((e, i) => {
        const d = loaded[i];
        if (!d || !d.strokes) return '';
        const tiles = d.strokes
          .map((_s, k) => {
            let paths = '';
            for (let j = 0; j <= k; j += 1) paths += '<path d="' + d.strokes[j] + '" class="' + (j === k ? 'st-current' : 'st-done') + '" />';
            return (
              '<span class="stroke-step">' +
              '<svg class="stroke-svg" viewBox="0 0 1024 1024" aria-hidden="true">' + GRID +
              '<g transform="translate(0, 900) scale(1, -1)">' + paths + '</g></svg>' +
              '<span class="stroke-step-num">' + (k + 1) + '</span></span>'
            );
          })
          .join('');
        const n = d.strokes.length;
        return (
          '<div class="ws-stroke-char"><div class="ws-stroke-char-label"><span class="zh">' + escHtml(e.char) + '</span>' +
          '<small>' + n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'черта' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'черты' : 'черт') + '</small></div>' +
          '<div class="stroke-steps">' + tiles + '</div></div>'
        );
      })
      .join('');
    previewChars.innerHTML = html;
    previewEl.hidden = !html;
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(render, 150);
  }

  [input, gridSelect, traceSelect, pinyinCheck, ruCheck].forEach((el) => {
    el.addEventListener('input', schedule);
    el.addEventListener('change', schedule);
  });

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      input.value = btn.getAttribute('data-preset');
      render();
    });
  });

  printBtn.addEventListener('click', () => window.print());
  render();
})();
