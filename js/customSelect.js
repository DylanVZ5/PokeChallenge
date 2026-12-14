// Búsqueda difusa (fuzzy) tolerante a errores tipográficos
function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

function fuzzyFilter(items, query) {
  const q = query.trim().toLowerCase();
  if (!q) return items.slice(0, 60); // Muestra lista completa inicial al abrir

  return items
    .map(item => {
      const text = item.label.toLowerCase();
      if (text.startsWith(q)) return { item, score: 0 };
      if (text.includes(q)) return { item, score: 1 };
      const dist = levenshtein(q, text.slice(0, Math.max(q.length, 4)));
      return { item, score: dist <= 2 ? 2 + dist : 99 };
    })
    .filter(x => x.score < 99)
    .sort((a, b) => a.score - b.score)
    .slice(0, 40)
    .map(x => x.item);
}

/**
 * Crea un buscador visual con sprites/insignias dentro del desplegable
 */
export function attachVisualAutocomplete(inputEl, getItemsFn, onSelect) {
  const wrapper = document.createElement('div');
  wrapper.className = 'ac-wrapper';
  inputEl.parentNode.insertBefore(wrapper, inputEl);
  wrapper.appendChild(inputEl);

  const dropdown = document.createElement('div');
  dropdown.className = 'ac-dropdown hidden';
  wrapper.appendChild(dropdown);

  function renderList(query = '') {
    const items = getItemsFn();
    const filtered = fuzzyFilter(items, query);
    dropdown.innerHTML = '';

    if (filtered.length === 0) {
      dropdown.innerHTML = `<div class="ac-empty">Sin coincidencias</div>`;
    } else {
      filtered.forEach(item => {
        const row = document.createElement('div');
        row.className = 'ac-option';
        row.innerHTML = `
          ${item.iconHtml || ''}
          <span>${item.label}</span>
          ${item.badgeHtml || ''}
        `;
        row.addEventListener('mousedown', (e) => {
          e.preventDefault();
          inputEl.value = item.label;
          dropdown.classList.add('hidden');
          onSelect(item);
        });
        dropdown.appendChild(row);
      });
    }
    dropdown.classList.remove('hidden');
  }

  inputEl.addEventListener('focus', () => {
    if (!inputEl.disabled) renderList(inputEl.value);
  });
  inputEl.addEventListener('click', () => {
    if (!inputEl.disabled) renderList(inputEl.value);
  });
  inputEl.addEventListener('input', () => {
    if (!inputEl.disabled) renderList(inputEl.value);
  });
  inputEl.addEventListener('blur', () => {
    setTimeout(() => dropdown.classList.add('hidden'), 150);
  });
}