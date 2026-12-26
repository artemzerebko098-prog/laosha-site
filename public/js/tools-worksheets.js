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
