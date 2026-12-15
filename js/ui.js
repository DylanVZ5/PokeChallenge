import { SHOWDOWN_AVATARS, getAvatarUrl, formatLocalTournamentDate } from './mockData.js';
import {
  loadInitialCatalogs,
  getInstantItemsList,
  fetchPokemonDetailsEs,
  resolveItemFromShowdownName,
  toSlug,
  NATURES_ES,
  NATURE_EN_TO_ES,
  DAMAGE_CLASS_INFO
} from './pokeApi.js';

let cachedCatalogs = null;

async function getCatalogs(externalCatalogs) {
  if (externalCatalogs?.pokemonList?.length && externalCatalogs?.itemsList?.length) {
    cachedCatalogs = externalCatalogs;
    return cachedCatalogs;
  }
  if (cachedCatalogs?.pokemonList?.length && cachedCatalogs?.itemsList?.length) {
    return cachedCatalogs;
  }
  cachedCatalogs = await loadInitialCatalogs();
  return cachedCatalogs;
}

export function renderTournamentsList(tournaments, onSelectTournament) {
  const grid = document.getElementById('tournaments-grid');
  if (!grid) return;
  grid.innerHTML = '';

  tournaments.forEach(t => {
    const isFinished = !!t.champion;
    const badgeClass = isFinished
      ? 'badge-finished'
      : (t.status === 'open' ? 'badge-open' : 'badge-active');
    const badgeText = isFinished
      ? 'Finalizado'
      : (t.status === 'open' ? 'Abierto' : 'En Curso');

    const card = document.createElement('div');
    card.className = 'tournament-card';
    card.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 1rem;">
        <span class="badge ${badgeClass}">${badgeText}</span>
        <span class="subtitle" style="font-size: 0.82rem;">${formatLocalTournamentDate(t.startTimestamp)}</span>
      </div>
      <h3 style="margin: 0 0 0.35rem 0; font-size: 1.25rem;">${t.title}</h3>
      <p class="subtitle" style="font-size: 0.9rem; margin: 0 0 1.15rem 0;">${t.description}</p>
      ${isFinished ? `<div style="font-size: 0.82rem; color: var(--accent-primary); margin-bottom: 0.85rem;">Campeón: <strong>${t.champion.user}</strong></div>` : ''}
      <div style="border-top: 1px solid var(--border-subtle); padding-top: 0.9rem; display: flex; justify-content: space-between; align-items: center; gap: 0.75rem;">
        <span style="border: 1px solid var(--border-subtle); border-radius: 6px; padding: 0.25rem 0.65rem; font-size: 0.78rem; color: var(--text-muted);">${t.format}</span>
        <span style="color: var(--accent-primary); font-weight: 600; font-size: 0.86rem;">${(t.participants || []).length} Inscritos →</span>
      </div>
    `;
    card.onclick = () => onSelectTournament(t.id);
    grid.appendChild(card);
  });
}

export function renderRegisteredPlayers(participants, onSelectTeam) {
  const grid = document.getElementById('registered-players-grid');
  if (!grid) return;
  grid.innerHTML = '';

  if (!participants || participants.length === 0) {
    grid.innerHTML = '<p class="subtitle">Aún no hay entrenadores registrados en este torneo.</p>';
    return;
  }

  participants.forEach((player, idx) => {
    const card = document.createElement('div');
    card.className = 'registered-card';
    card.innerHTML = `
      <div class="reg-card-left">
        <span class="seed-tag">#${idx + 1}</span>
        <img class="trainer-avatar-sm" src="${getAvatarUrl(player.avatar)}" alt="${player.user}">
        <div>
          <div class="reg-player-name">${player.user}</div>
          <div class="reg-player-ign">IGN: ${player.ign}</div>
        </div>
      </div>
      <div class="reg-card-right">
        <span class="status-pill ${player.checkedIn ? 'ready' : ''}">${player.checkedIn ? 'Listo' : 'Pendiente'}</span>
        <button class="team-circle-btn" title="Ver equipo de ${player.user}">◉</button>
      </div>
    `;
    card.querySelector('.team-circle-btn').onclick = () => onSelectTeam(player);
    grid.appendChild(card);
  });
}

export function renderBracket(rounds, isAdmin, status, onSelectTeam, onDeclareWinner, onSwapSlots, champion = null) {
  const section = document.getElementById('bracket-section');
  const container = document.getElementById('bracket-container');

  if (!isAdmin && status === 'open') {
    if (section) section.classList.add('hidden');
    return;
  }
  if (section) section.classList.remove('hidden');
  if (!container) return;
  container.innerHTML = '';

  if (!rounds || rounds.length === 0) {
    container.innerHTML = '<p class="subtitle">Las llaves aún no se han generado.</p>';
    return;
  }

  const hasStarted = status !== 'open';
  const normalizedRounds = rounds.map(r => Array.isArray(r) ? r : (r.items || r.matches || []));
  const totalRound1Slots = (normalizedRounds[0]?.length || 0) * 2;

  normalizedRounds.forEach((matches, roundIdx) => {
    const isLastRound = roundIdx === normalizedRounds.length - 1;
    const col = document.createElement('div');
    col.className = `round-column ${isLastRound ? 'final-round' : ''}`;

    const header = document.createElement('div');
    header.className = 'round-title';
    if (isLastRound) header.textContent = 'Gran Final';
    else if (roundIdx === normalizedRounds.length - 2 && normalizedRounds.length > 2) header.textContent = 'Semifinales';
    else header.textContent = `Ronda ${roundIdx + 1}`;
    col.appendChild(header);

    const matchesList = document.createElement('div');
    matchesList.className = 'round-matches';

    matches.forEach((match, matchIdx) => {
      const matchWrapper = document.createElement('div');
      matchWrapper.className = 'match-node-wrapper';

      const card = document.createElement('div');
      card.className = 'match-card';

      const isByeMatch = roundIdx === 0 && ((match.p1 && !match.p2) || (!match.p1 && match.p2));

      [match.p1, match.p2].forEach((player, slotOffset) => {
        const flatIdx = matchIdx * 2 + slotOffset;
        const slot = document.createElement('div');
        const isWinner = hasStarted && match.winner && player && match.winner.id === player.id;
        slot.className = `player-slot ${isWinner ? 'winner' : ''} ${!player ? 'empty-slot' : ''}`;

        if (!player) {
          slot.innerHTML = `<span class="slot-placeholder">${isByeMatch ? 'Pase directo (BYE)' : 'Por definir'}</span>`;
          if (isAdmin && roundIdx === 0 && onSwapSlots) {
            const moveBox = document.createElement('div');
            moveBox.className = 'slot-actions';
            if (flatIdx > 0) {
              const upBtn = document.createElement('button');
              upBtn.className = 'btn btn-outline btn-sm';
              upBtn.textContent = '↑';
              upBtn.title = 'Subir posición';
              upBtn.onclick = () => onSwapSlots(flatIdx, flatIdx - 1);
              moveBox.appendChild(upBtn);
            }
            if (flatIdx < totalRound1Slots - 1) {
              const downBtn = document.createElement('button');
              downBtn.className = 'btn btn-outline btn-sm';
              downBtn.textContent = '↓';
              downBtn.title = 'Bajar posición';
              downBtn.onclick = () => onSwapSlots(flatIdx, flatIdx + 1);
              moveBox.appendChild(downBtn);
            }
            slot.appendChild(moveBox);
          }
        } else {
          const info = document.createElement('div');
          info.className = 'player-info';

          const avatarImg = document.createElement('img');
          avatarImg.className = 'trainer-avatar-sm';
          avatarImg.src = getAvatarUrl(player.avatar);
          avatarImg.alt = player.user;

          const nameBlock = document.createElement('div');
          nameBlock.className = 'player-name-block';
          nameBlock.innerHTML = `
            <span class="player-name">${player.user}</span>
            ${isByeMatch ? '<span class="bye-tag">Avance automático</span>' : ''}
            ${isWinner ? '<span class="winner-pill">Ganador</span>' : ''}
          `;

          const circleBtn = document.createElement('button');
          circleBtn.className = 'team-circle-btn';
          circleBtn.title = 'Ver equipo Pokémon';
          circleBtn.textContent = '◉';
          circleBtn.onclick = () => onSelectTeam(player);

          info.append(avatarImg, nameBlock);
          const actions = document.createElement('div');
          actions.className = 'slot-actions';
          actions.appendChild(circleBtn);

          if (isAdmin && roundIdx === 0 && onSwapSlots) {
            if (flatIdx > 0) {
              const upBtn = document.createElement('button');
              upBtn.className = 'btn btn-outline btn-sm';
              upBtn.textContent = '↑';
              upBtn.title = 'Subir posición';
              upBtn.onclick = () => onSwapSlots(flatIdx, flatIdx - 1);
              actions.appendChild(upBtn);
            }
            if (flatIdx < totalRound1Slots - 1) {
              const downBtn = document.createElement('button');
              downBtn.className = 'btn btn-outline btn-sm';
              downBtn.textContent = '↓';
              downBtn.title = 'Bajar posición';
              downBtn.onclick = () => onSwapSlots(flatIdx, flatIdx + 1);
              actions.appendChild(downBtn);
            }
          }

          if (isAdmin && status === 'active' && match.p1 && match.p2 && onDeclareWinner) {
            const winBtn = document.createElement('button');
            winBtn.className = 'win-btn';
            winBtn.textContent = isWinner ? 'Ganador' : 'Avanzar';
            winBtn.onclick = () => onDeclareWinner(roundIdx, matchIdx, player);
            actions.appendChild(winBtn);
          }

          slot.append(info, actions);
        }
        card.appendChild(slot);
      });

      matchWrapper.appendChild(card);

      if (!isLastRound) {
        const connector = document.createElement('div');
        connector.className = `bracket-connector ${matchIdx % 2 === 0 ? 'top-branch' : 'bottom-branch'}`;
        matchWrapper.appendChild(connector);
      }

      matchesList.appendChild(matchWrapper);
    });

    col.appendChild(matchesList);
    container.appendChild(col);
  });

  const finalRoundMatches = normalizedRounds[normalizedRounds.length - 1] || [];
  const finalWinner = hasStarted ? (champion || finalRoundMatches[0]?.winner || null) : null;

  if (finalWinner) {
    const champCol = document.createElement('div');
    champCol.className = 'round-column final-round';

    const champHeader = document.createElement('div');
    champHeader.className = 'round-title';
    champHeader.style.color = 'var(--accent-primary)';
    champHeader.textContent = 'GANADOR';
    champCol.appendChild(champHeader);

    const champList = document.createElement('div');
    champList.className = 'round-matches';

    const champCard = document.createElement('div');
    champCard.className = 'match-card champion-bracket-card';
    champCard.innerHTML = `
      <div class="player-slot winner">
        <div class="player-info">
          <img class="trainer-avatar-sm" src="${getAvatarUrl(finalWinner.avatar)}" alt="${finalWinner.user}">
          <div class="player-name-block">
            <span class="player-name">${finalWinner.user}</span>
            <span class="winner-pill">Ganador</span>
          </div>
        </div>
        <div class="slot-actions">
          <button class="team-circle-btn" title="Ver equipo ganador">◉</button>
        </div>
      </div>
    `;
    champCard.querySelector('.team-circle-btn').onclick = () => onSelectTeam(finalWinner);

    champList.appendChild(champCard);
    champCol.appendChild(champList);
    container.appendChild(champCol);
  }
}

export function renderAdminPanels(t, onRestorePlayer, onDqPlayer, onForceCheckin) {
  const activeContainer = document.getElementById('admin-active-players');
  const elimContainer = document.getElementById('admin-eliminated-players');
  const logEl = document.getElementById('audit-log-list');
  const logBadge = document.getElementById('logs-count-badge');

  if (activeContainer) {
    const participants = t?.participants || [];
    if (participants.length === 0) {
      activeContainer.innerHTML = '<span class="subtitle">Sin participantes activos.</span>';
    } else {
      activeContainer.innerHTML = '';
      participants.forEach(p => {
        const row = document.createElement('div');
        row.className = 'admin-player-row';
        row.innerHTML = `
          <div style="display:flex; align-items:center; gap:0.6rem;">
            <img class="trainer-avatar-sm" src="${getAvatarUrl(p.avatar)}" alt="${p.user}">
            <div>
              <strong>${p.user}</strong>
              <span class="subtitle" style="display:block; font-size:0.78rem;">IGN: ${p.ign} • ${p.checkedIn ? 'Check-in OK' : 'Sin Check-in'}</span>
            </div>
          </div>
          <div style="display:flex; gap:0.4rem;">
            ${!p.checkedIn ? '<button class="btn btn-outline btn-sm btn-force-ci">Check-in</button>' : ''}
            <button class="btn btn-danger btn-sm btn-dq-player">DQ</button>
          </div>
        `;
        row.querySelector('.btn-force-ci')?.addEventListener('click', () => onForceCheckin(p.id));
        row.querySelector('.btn-dq-player')?.addEventListener('click', () => onDqPlayer(p.id));
        activeContainer.appendChild(row);
      });
    }
  }

  if (elimContainer) {
    const eliminated = t?.eliminated || [];
    if (eliminated.length === 0) {
      elimContainer.innerHTML = '<span class="subtitle">No hay jugadores eliminados.</span>';
    } else {
      elimContainer.innerHTML = '';
      eliminated.forEach(p => {
        const row = document.createElement('div');
        row.className = 'admin-player-row';
        row.innerHTML = `
          <div style="display:flex; align-items:center; gap:0.6rem;">
            <img class="trainer-avatar-sm" src="${getAvatarUrl(p.avatar)}" alt="${p.user}">
            <div>
              <strong>${p.user}</strong>
              <span class="subtitle" style="display:block; font-size:0.78rem;">${p.reason || 'Eliminado'}</span>
            </div>
          </div>
          <button class="btn btn-outline btn-sm btn-restore-player">Reintegrar</button>
        `;
        row.querySelector('.btn-restore-player').onclick = () => onRestorePlayer(p.id);
        elimContainer.appendChild(row);
      });
    }
  }

  const logs = Array.isArray(t?.auditLog) ? t.auditLog : (Array.isArray(t?.logs) ? t.logs : []);
  if (logBadge) {
    logBadge.textContent = `${logs.length} ${logs.length === 1 ? 'Evento' : 'Eventos'}`;
  }

  if (logEl) {
    if (logs.length === 0) {
      logEl.innerHTML = '<span class="subtitle">Sin registros de actividad todavía.</span>';
    } else {
      logEl.innerHTML = logs.map(item => {
        if (typeof item === 'string') {
          return `<div class="log-entry">${item}</div>`;
        }
        return `
          <div class="log-entry">
            <span class="log-time">[${item.time || '--:--:--'}]</span>
            <span>${item.message || item.text || ''}</span>
          </div>
        `;
      }).join('');
    }
  }
}

export function openTeamModal(player) {
  const avatarEl = document.getElementById('modal-player-avatar');
  const nameEl = document.getElementById('modal-player-name');
  const ignEl = document.getElementById('modal-game-nick');
  const grid = document.getElementById('modal-team-grid');

  if (avatarEl) avatarEl.src = getAvatarUrl(player.avatar);
  if (nameEl) nameEl.textContent = player.user;
  if (ignEl) {
    const rentalText = player.rentalCode ? ` • Código Rental: ${player.rentalCode}` : '';
    ignEl.textContent = `Nombre en Pokémon Champions: ${player.ign}${rentalText}`;
  }

  if (grid) {
    grid.className = 'team-grid';
    grid.innerHTML = '';
    (player.team || []).forEach(p => {
      const spriteUrl = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${p.spriteId || 25}.png`;
      const itemIconUrl = p.itemSlug
        ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${p.itemSlug}.png`
        : '';

      const movesHtml = (p.moves || []).map(m => {
        const moveName = typeof m === 'string' ? m : m.name;
        const moveCat = typeof m === 'string' ? 'physical' : (m.damageClass || 'physical');
        const clsInfo = DAMAGE_CLASS_INFO[moveCat] || DAMAGE_CLASS_INFO.physical;
        return `
          <li class="move-pill">
            <span>${moveName}</span>
            <span class="move-class-tag" title="${clsInfo.label}" style="color:${clsInfo.color}; border-color:${clsInfo.color}45; background:${clsInfo.color}18;">${clsInfo.symbol}</span>
          </li>
        `;
      }).join('');

      const card = document.createElement('div');
      card.className = 'poke-card';
      card.innerHTML = `
        <div class="poke-card-header">
          <img class="poke-sprite" src="${spriteUrl}" alt="${p.pokemon}">
          <h4>${p.pokemon}</h4>
        </div>
        <div class="item-row">
          ${itemIconUrl ? `<img class="item-sprite" src="${itemIconUrl}" alt="" onerror="this.style.display='none'">` : ''}
          <span>${p.item || 'Sin objeto'}</span>
        </div>
        <div class="poke-meta">
          <div><strong>Habilidad:</strong> ${p.ability}</div>
          <div><strong>Naturaleza:</strong> ${p.nature}</div>
        </div>
        <ul class="poke-moves">${movesHtml}</ul>
      `;
      grid.appendChild(card);
    });
  }

  document.getElementById('team-modal')?.classList.remove('hidden');
}

export async function buildTeamFormInputs(catalogs) {
  const avatarSelect = document.getElementById('reg-avatar');
  const previewImg = document.getElementById('preview-avatar');
  if (avatarSelect) {
    avatarSelect.innerHTML = SHOWDOWN_AVATARS.map(a => `<option value="${a.id}">${a.name}</option>`).join('');
    avatarSelect.addEventListener('change', (e) => {
      if (previewImg) previewImg.src = getAvatarUrl(e.target.value);
    });
  }

  const container = document.getElementById('team-builder-inputs');
  if (!container) return;
  container.innerHTML = '';

  const importBar = document.createElement('div');
  importBar.style.cssText = 'grid-column: 1 / -1; background: rgba(15, 23, 42, 0.75); border: 1px solid var(--border-subtle); border-radius: 12px; padding: 1rem; margin-bottom: 0.5rem;';
  importBar.innerHTML = `
    <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:0.75rem;">
      <div>
        <strong style="color:var(--text-main); font-size:0.95rem;">Importar Equipo Rápido (Showdown / Pokepaste o Código Rental)</strong>
        <span class="subtitle" style="display:block; font-size:0.8rem;">Pega tu equipo en formato Showdown o ingresa un Código Rental de Silph Scope para rellenar los 6 Pokémon automáticamente.</span>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:0.5rem;">
        <button type="button" id="toggle-paste-box-btn" class="btn btn-outline btn-sm">📋 Pegar Showdown / Pokepaste</button>
        <button type="button" id="toggle-rental-box-btn" class="btn btn-outline btn-sm">🔑 Código Rental Champions</button>
      </div>
    </div>

    <div id="rental-code-panel" class="hidden" style="margin-top:0.85rem; padding-top:0.85rem; border-top:1px solid var(--border-subtle);">
      <label style="font-size:0.8rem; color:var(--text-muted); display:block; margin-bottom:0.35rem;">Código de Equipo de Alquiler (Silph Scope / Pokémon Champions)</label>
      <div style="display:flex; flex-wrap:wrap; gap:0.5rem; align-items:center;">
        <input type="text" id="reg-rental-code" name="rental-code" maxlength="16" placeholder="Ej: SW4HJ4JLHC" style="max-width:220px; text-transform:uppercase; font-family:monospace; letter-spacing:1px;">
        <button type="button" id="import-rental-code-btn" class="btn btn-primary btn-sm">Importar Equipo desde Código</button>
        <a id="silph-scope-link" href="https://silph-scope.com/rentals" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">Ver en Silph Scope ↗</a>
      </div>
      <span id="rental-import-status" class="subtitle" style="display:block; font-size:0.8rem; margin-top:0.45rem;"></span>
    </div>

    <div id="showdown-paste-panel" class="hidden" style="margin-top:0.85rem; padding-top:0.85rem; border-top:1px solid var(--border-subtle);">
      <textarea id="showdown-paste-textarea" rows="8" placeholder="Gengar @ Gengarite&#10;Ability: Cursed Body&#10;Modest Nature&#10;- Protect&#10;- Perish Song&#10;- Shadow Ball&#10;- Sludge Bomb" style="width:100%; background:var(--bg-input, #0b1120); color:var(--text-main); border:1px solid var(--border-subtle); border-radius:8px; padding:0.65rem; font-family:monospace; font-size:0.82rem; resize:vertical;"></textarea>
      <div style="display:flex; justify-content:space-between; align-items:center; gap:0.75rem; margin-top:0.5rem;">
        <span id="paste-import-status" class="subtitle" style="font-size:0.8rem;"></span>
        <button type="button" id="apply-showdown-paste-btn" class="btn btn-primary btn-sm">Autocompletar 6 Pokémon</button>
      </div>
    </div>
  `;
  container.appendChild(importBar);

  const slotControllers = [];
  const natureOptions = NATURES_ES.map(n => `<option value="${n}">${n}</option>`).join('');

  for (let i = 0; i < 6; i++) {
    const slot = document.createElement('div');
    slot.className = 'slot-box';
    slot.innerHTML = `
      <div class="slot-visual-header">
        <img id="slot-sprite-${i}" class="poke-sprite-sm" src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png" alt="">
        <img id="slot-item-sprite-${i}" class="item-sprite-sm hidden" src="" alt="">
        <h5>Pokémon #${i + 1}</h5>
      </div>

      <div class="ac-wrapper">
        <label style="font-size:0.8rem; color:var(--text-muted); display:block; margin-bottom:0.25rem;">Especie</label>
        <input type="text" name="poke-${i}" class="poke-input" data-slot="${i}" placeholder="Elige un Pokémon..." required autocomplete="off" autocorrect="off" spellcheck="false">
        <input type="hidden" name="poke-id-${i}" id="poke-id-${i}" value="">
        <div class="ac-dropdown hidden" id="poke-list-${i}"></div>
      </div>

      <div class="ac-wrapper">
        <label style="font-size:0.8rem; color:var(--text-muted); display:block; margin-bottom:0.25rem;">Objeto</label>
        <input type="text" name="item-${i}" class="item-input" data-slot="${i}" placeholder="Sin objeto (opcional)" autocomplete="off" autocorrect="off" spellcheck="false">
        <input type="hidden" name="item-slug-${i}" id="item-slug-${i}" value="">
        <div class="ac-dropdown hidden" id="item-list-${i}"></div>
      </div>

      <div>
        <label style="font-size:0.8rem; color:var(--text-muted); display:block; margin-bottom:0.25rem;">Naturaleza</label>
        <select name="nature-${i}">${natureOptions}</select>
      </div>

      <div>
        <label style="font-size:0.8rem; color:var(--text-muted); display:block; margin-bottom:0.25rem;">Habilidad</label>
        <select name="ability-${i}" id="ability-select-${i}" required disabled>
          <option value="">Selecciona primero un Pokémon</option>
        </select>
      </div>

      <div class="moves-inputs-stack">
        <label style="font-size:0.8rem; color:var(--text-muted);">Movimientos (4)</label>
        ${[1, 2, 3, 4].map(m => `
          <div class="ac-wrapper">
            <input type="text" name="move${m}-${i}" class="move-input" data-slot="${i}" data-move="${m}" placeholder="Ataque #${m}" required disabled autocomplete="off" autocorrect="off" spellcheck="false">
            <div class="ac-dropdown hidden" id="move-list-${i}-${m}"></div>
          </div>
        `).join('')}
      </div>
    `;
    container.appendChild(slot);
    slotControllers.push(setupSlotAutocomplete(i, catalogs));
  }

  const pastePanel = document.getElementById('showdown-paste-panel');
  const rentalPanel = document.getElementById('rental-code-panel');
  document.getElementById('toggle-paste-box-btn')?.addEventListener('click', () => {
    pastePanel?.classList.toggle('hidden');
  });
  document.getElementById('toggle-rental-box-btn')?.addEventListener('click', () => {
    rentalPanel?.classList.toggle('hidden');
  });

  const rentalInput = document.getElementById('reg-rental-code');
  const silphLink = document.getElementById('silph-scope-link');
  rentalInput?.addEventListener('input', () => {
    const code = rentalInput.value.trim().toUpperCase();
    rentalInput.value = code;
    if (silphLink) {
      silphLink.href = code
        ? `https://silph-scope.com/rentals/${encodeURIComponent(code)}`
        : 'https://silph-scope.com/rentals';
    }
  });

  async function applyBlocksToForm(blocks, statusEl) {
    if (!blocks.length) {
      if (statusEl) statusEl.textContent = 'No se detectó ningún Pokémon válido.';
      return;
    }
    if (statusEl) statusEl.textContent = `Importando ${Math.min(blocks.length, 6)} Pokémon y traduciendo datos...`;
    const activeCatalogs = await getCatalogs(catalogs);

    for (let i = 0; i < Math.min(blocks.length, 6); i++) {
      await slotControllers[i].importFromShowdownBlock(blocks[i], activeCatalogs);
    }

    if (statusEl) statusEl.textContent = `¡Listo! Se rellenaron ${Math.min(blocks.length, 6)} Pokémon correctamente.`;
  }

  document.getElementById('apply-showdown-paste-btn')?.addEventListener('click', async () => {
    const raw = document.getElementById('showdown-paste-textarea')?.value || '';
    const statusEl = document.getElementById('paste-import-status');
    const blocks = parseShowdownTeam(raw);
    await applyBlocksToForm(blocks, statusEl);
  });

  document.getElementById('import-rental-code-btn')?.addEventListener('click', async () => {
    const code = (rentalInput?.value || '').trim().toUpperCase();
    const statusEl = document.getElementById('rental-import-status');
    if (!code) {
      if (statusEl) statusEl.textContent = 'Escribe un código Rental primero (ej: SW4HJ4JLHC).';
      return;
    }
    if (statusEl) statusEl.textContent = `Consultando código ${code} en Silph Scope...`;

    try {
      const blocks = await fetchSilphScopeRentalTeam(code);
      if (!blocks || !blocks.length) {
        if (statusEl) {
          statusEl.textContent = 'No se pudo extraer automáticamente este código (puede ser privado o requerir copia manual desde Silph Scope). Ábrelo con "Ver en Silph Scope ↗" y pega su Showdown Paste.';
        }
        return;
      }
      await applyBlocksToForm(blocks, statusEl);
    } catch {
      if (statusEl) {
        statusEl.textContent = 'Error de conexión al consultar Silph Scope. Ábrelo con "Ver en Silph Scope ↗" y pega su Showdown Paste.';
      }
    }
  });

  getCatalogs(catalogs).catch(() => {});
}

async function fetchWithCorsProxy(targetUrl) {
  const proxies = [
    `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`,
    `https://corsproxy.io/?url=${encodeURIComponent(targetUrl)}`,
    `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(targetUrl)}`
  ];

  for (const proxyUrl of proxies) {
    try {
      const res = await fetch(proxyUrl);
      if (res.ok) {
        const text = await res.text();
        if (text && text.length > 50) return text;
      }
    } catch {
      // Probar siguiente proxy
    }
  }
  return '';
}

function normalizeSilphPokemon(mon) {
  if (!mon || typeof mon !== 'object') return null;
  const species = mon.species || mon.pokemon || mon.name || mon.slug || '';
  if (!species) return null;

  const item = mon.item || mon.heldItem || mon.held_item || '';
  const ability = mon.ability || '';
  const nature = String(mon.nature || '').toLowerCase();
  const rawMoves = Array.isArray(mon.moves) ? mon.moves : [];
  const moves = rawMoves
    .map(m => (typeof m === 'string' ? m : (m?.name || m?.move || '')))
    .filter(Boolean)
    .slice(0, 4);

  return { species, item, ability, nature, moves };
}

function extractTeamFromSilphPayload(data, targetCode) {
  if (!data) return [];

  // Si es un array de rentals, buscar el que coincide con el código
  if (Array.isArray(data)) {
    const match = data.find(r =>
      String(r?.code || r?.rentalCode || r?.id || '').toUpperCase() === targetCode
    );
    if (match) return extractTeamFromSilphPayload(match, targetCode);

    // Si es directamente el array de 6 Pokémon
    const mons = data.map(normalizeSilphPokemon).filter(Boolean);
    if (mons.length > 0 && mons[0].moves.length > 0) return mons.slice(0, 6);
    return [];
  }

  if (typeof data === 'object') {
    const candidateArrays = [data.team, data.pokemon, data.pokemons, data.roster, data.members, data.slots];
    for (const arr of candidateArrays) {
      if (Array.isArray(arr) && arr.length) {
        const mons = arr.map(normalizeSilphPokemon).filter(Boolean);
        if (mons.length) return mons.slice(0, 6);
      }
    }
    if (data.rental) return extractTeamFromSilphPayload(data.rental, targetCode);
    if (data.data) return extractTeamFromSilphPayload(data.data, targetCode);
    if (data.rentals) return extractTeamFromSilphPayload(data.rentals, targetCode);
  }

  return [];
}

async function fetchSilphScopeRentalTeam(code) {
  const cleanCode = code.trim().toUpperCase();

  // 1. Intentar endpoints JSON habituales de Silph Scope
  const apiCandidates = [
    `https://silph-scope.com/api/rentals/${encodeURIComponent(cleanCode)}`,
    `https://silph-scope.com/api/rentals?code=${encodeURIComponent(cleanCode)}`,
    `https://silph-scope.com/api/rentals`
  ];

  for (const apiUrl of apiCandidates) {
    const raw = await fetchWithCorsProxy(apiUrl);
    if (!raw) continue;
    try {
      const json = JSON.parse(raw);
      const team = extractTeamFromSilphPayload(json, cleanCode);
      if (team.length) return team;
    } catch {
      // No era JSON válido, continuar
    }
  }

  // 2. Fallback: descargar el HTML de la página del rental y extraer el JSON de Next.js (__NEXT_DATA__ o RSC payload)
  const html = await fetchWithCorsProxy(`https://silph-scope.com/rentals/${encodeURIComponent(cleanCode)}`);
  if (!html) return [];

  const doc = new DOMParser().parseFromString(html, 'text/html');
  const nextDataEl = doc.getElementById('__NEXT_DATA__');
  if (nextDataEl?.textContent) {
    try {
      const nextJson = JSON.parse(nextDataEl.textContent);
      const team = extractTeamFromSilphPayload(nextJson?.props?.pageProps, cleanCode);
      if (team.length) return team;
    } catch {
      // Continuar con scripts RSC
    }
  }

  // 3. Buscar bloques JSON serializados dentro de los scripts de la página que contengan el código
  const scriptsText = Array.from(doc.querySelectorAll('script'))
    .map(s => s.textContent || '')
    .join('\n');

  const codeIdx = scriptsText.indexOf(cleanCode);
  if (codeIdx !== -1) {
    const slice = scriptsText.slice(Math.max(0, codeIdx - 500), codeIdx + 4000)
      .replace(/\\"/g, '"')
      .replace(/\\n/g, '\n');

    const pasteMatch = slice.match(/([A-Z][a-zA-Z0-9-]+(?:\s*@\s*[^\n"]+)?\nAbility:\s*[^\n"]+(?:\n[^\n"]+)+)/);
    if (pasteMatch) {
      return parseShowdownTeam(pasteMatch[1]);
    }
  }

  return [];
}

function parseShowdownTeam(rawText) {
  const blocks = rawText
    .trim()
    .split(/\n\s*\n/)
    .map(b => b.trim())
    .filter(Boolean);

  return blocks.slice(0, 6).map(block => {
    const lines = block.split('\n').map(l => l.trim()).filter(Boolean);
    const firstLine = lines[0] || '';
    const [leftSide, itemPart] = firstLine.split('@').map(s => s.trim());

    let speciesRaw = leftSide.replace(/\s*\([MF]\)\s*$/i, '').trim();
    const parenMatch = speciesRaw.match(/\(([^()]+)\)$/);
    if (parenMatch) {
      speciesRaw = parenMatch[1].trim();
    }

    let abilityRaw = '';
    let natureRaw = '';
    const movesRaw = [];

    lines.slice(1).forEach(line => {
      if (/^Ability:/i.test(line)) {
        abilityRaw = line.replace(/^Ability:/i, '').trim();
      } else if (/Nature$/i.test(line)) {
        natureRaw = line.replace(/Nature$/i, '').trim().toLowerCase();
      } else if (line.startsWith('-')) {
        movesRaw.push(line.replace(/^-+\s*/, '').trim());
      }
    });

    return {
      species: speciesRaw,
      item: itemPart || '',
      ability: abilityRaw,
      nature: natureRaw,
      moves: movesRaw.slice(0, 4)
    };
  });
}

function closeAllDropdowns() {
  document.querySelectorAll('.ac-dropdown').forEach(el => el.classList.add('hidden'));
}

function setupSlotAutocomplete(slotIdx, catalogs) {
  const pokeInput = document.querySelector(`input[name="poke-${slotIdx}"]`);
  const pokeList = document.getElementById(`poke-list-${slotIdx}`);
  const pokeIdHidden = document.getElementById(`poke-id-${slotIdx}`);
  const slotSprite = document.getElementById(`slot-sprite-${slotIdx}`);
  const natureSelect = document.querySelector(`select[name="nature-${slotIdx}"]`);
  const abilitySelect = document.getElementById(`ability-select-${slotIdx}`);
  const moveInputs = [1, 2, 3, 4].map(m => document.querySelector(`input[name="move${m}-${slotIdx}"]`));

  let selectedPokemon = null;
  let selectedItem = null;
  let currentLegalMoves = [];
  let currentAbilities = [];

  function resetPokemonSelection() {
    selectedPokemon = null;
    pokeIdHidden.value = '';
    slotSprite.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png';
    currentLegalMoves = [];
    currentAbilities = [];
    abilitySelect.disabled = true;
    abilitySelect.innerHTML = '<option value="">Selecciona primero un Pokémon</option>';
    moveInputs.forEach(inp => {
      inp.value = '';
      inp.disabled = true;
      inp.setCustomValidity('');
      delete inp.dataset.slug;
    });
  }

  async function selectPokemon(pokeEntry) {
    selectedPokemon = pokeEntry;
    pokeInput.value = pokeEntry.label;
    pokeInput.setCustomValidity('');
    pokeIdHidden.value = pokeEntry.id;
    slotSprite.src = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${pokeEntry.id}.png`;
    pokeList.classList.add('hidden');

    abilitySelect.disabled = true;
    abilitySelect.innerHTML = '<option value="">Cargando habilidades y ataques...</option>';
    moveInputs.forEach(inp => {
      inp.value = '';
      inp.disabled = true;
      inp.placeholder = 'Cargando ataques...';
      delete inp.dataset.slug;
    });

    const details = await fetchPokemonDetailsEs(pokeEntry.slug || pokeEntry.id);
    currentLegalMoves = details?.moves || [];
    currentAbilities = details?.abilities || [];

    abilitySelect.disabled = false;
    abilitySelect.innerHTML = currentAbilities
      .map(ab => `<option value="${ab.name}">${ab.name}${ab.isHidden ? ' (Oculta)' : ''}</option>`)
      .join('');

    moveInputs.forEach((inp, idx) => {
      inp.disabled = false;
      inp.placeholder = `Elige ataque #${idx + 1}`;
    });

    return details;
  }

  async function renderPokeDropdown(filterText = '') {
    closeAllDropdowns();
    pokeList.innerHTML = '<div class="ac-empty">Cargando Pokémon...</div>';
    pokeList.classList.remove('hidden');

    const activeCatalogs = await getCatalogs(catalogs);
    const pokemonList = activeCatalogs?.pokemonList || [];
    const q = filterText.trim().toLowerCase();
    const matches = q
      ? pokemonList.filter(p => p.label.toLowerCase().includes(q) || p.slug.includes(q))
      : pokemonList;

    pokeList.innerHTML = '';
    if (!matches.length) {
      pokeList.innerHTML = '<div class="ac-empty">Pokémon no encontrado</div>';
      return;
    }

    matches.forEach(m => {
      const div = document.createElement('div');
      div.className = 'ac-option';
      div.innerHTML = `${m.iconHtml || `<img class="ac-sprite" src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${m.id}.png" alt="">`} <span>${m.label}</span>`;
      div.onmousedown = (e) => {
        e.preventDefault();
        selectPokemon(m);
      };
      pokeList.appendChild(div);
    });
  }

  pokeInput.addEventListener('focus', () => renderPokeDropdown(''));
  pokeInput.addEventListener('input', () => {
    if (selectedPokemon && pokeInput.value.trim().toLowerCase() !== selectedPokemon.label.toLowerCase()) {
      resetPokemonSelection();
    }
    renderPokeDropdown(pokeInput.value);
  });
  pokeInput.addEventListener('blur', async () => {
    setTimeout(async () => {
      pokeList.classList.add('hidden');
      const val = pokeInput.value.trim();
      if (!val) {
        resetPokemonSelection();
        pokeInput.setCustomValidity('Debes seleccionar un Pokémon válido de la lista.');
        return;
      }
      if (selectedPokemon && val.toLowerCase() === selectedPokemon.label.toLowerCase()) {
        pokeInput.value = selectedPokemon.label;
        pokeInput.setCustomValidity('');
        return;
      }
      const activeCatalogs = await getCatalogs(catalogs);
      const exact = (activeCatalogs?.pokemonList || []).find(
        p => p.label.toLowerCase() === val.toLowerCase() || p.slug.toLowerCase() === val.toLowerCase()
      );
      if (exact) {
        await selectPokemon(exact);
      } else {
        pokeInput.value = '';
        resetPokemonSelection();
        pokeInput.setCustomValidity('Pokémon no válido. Selecciona uno de la lista.');
      }
    }, 150);
  });

  // --- OBJETO ---
  const itemInput = document.querySelector(`input[name="item-${slotIdx}"]`);
  const itemList = document.getElementById(`item-list-${slotIdx}`);
  const itemSlugHidden = document.getElementById(`item-slug-${slotIdx}`);
  const itemSprite = document.getElementById(`slot-item-sprite-${slotIdx}`);

  function resetItemSelection() {
    selectedItem = null;
    itemSlugHidden.value = '';
    itemSprite.src = '';
    itemSprite.classList.add('hidden');
  }

  function applyItemSelection(it) {
    selectedItem = it;
    itemInput.value = it.label;
    itemInput.setCustomValidity('');
    itemSlugHidden.value = it.slug;
    itemSprite.src = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${it.slug}.png`;
    itemSprite.classList.remove('hidden');
    itemList.classList.add('hidden');
  }

  async function renderItemDropdown(filterText = '') {
    closeAllDropdowns();
    let itemsList = cachedCatalogs?.itemsList?.length
      ? cachedCatalogs.itemsList
      : getInstantItemsList();

    getCatalogs(catalogs).then(cat => {
      if (cat?.itemsList?.length) itemsList = cat.itemsList;
    }).catch(() => {});

    const q = filterText.trim().toLowerCase();
    const matches = q
      ? itemsList.filter(it => it.label.toLowerCase().includes(q) || it.slug.includes(q))
      : itemsList;

    itemList.innerHTML = '';
    if (!matches.length) {
      itemList.innerHTML = '<div class="ac-empty">Objeto no encontrado</div>';
    } else {
      matches.forEach(it => {
        const div = document.createElement('div');
        div.className = 'ac-option';
        div.innerHTML = `${it.iconHtml || `<img class="ac-item-sprite" src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${it.slug}.png" alt="">`} <span>${it.label}</span>`;
        div.onmousedown = (e) => {
          e.preventDefault();
          applyItemSelection(it);
        };
        itemList.appendChild(div);
      });
    }
    itemList.classList.remove('hidden');
  }

  itemInput.addEventListener('focus', () => renderItemDropdown(''));
  itemInput.addEventListener('input', () => {
    if (selectedItem && itemInput.value.trim().toLowerCase() !== selectedItem.label.toLowerCase()) {
      resetItemSelection();
    }
    renderItemDropdown(itemInput.value);
  });
  itemInput.addEventListener('blur', () => {
    setTimeout(() => {
      itemList.classList.add('hidden');
      const val = itemInput.value.trim();
      if (!val) {
        resetItemSelection();
        itemInput.setCustomValidity('');
        return;
      }
      if (selectedItem && val.toLowerCase() === selectedItem.label.toLowerCase()) {
        itemInput.value = selectedItem.label;
        itemInput.setCustomValidity('');
        return;
      }
      const allItems = cachedCatalogs?.itemsList?.length ? cachedCatalogs.itemsList : getInstantItemsList();
      const exact = allItems.find(it => it.label.toLowerCase() === val.toLowerCase() || it.slug.toLowerCase() === val.toLowerCase());
      if (exact) {
        applyItemSelection(exact);
      } else {
        itemInput.value = '';
        resetItemSelection();
      }
    }, 150);
  });

  // --- MOVIMIENTOS (4) ---
  const moveControllers = [1, 2, 3, 4].map(mNum => {
    const moveInp = document.querySelector(`input[name="move${mNum}-${slotIdx}"]`);
    const moveList = document.getElementById(`move-list-${slotIdx}-${mNum}`);
    let selectedMove = null;

    function applyMoveSelection(mv) {
      selectedMove = mv;
      moveInp.value = mv.label;
      moveInp.setCustomValidity('');
      moveInp.dataset.slug = mv.slug;
      moveInp.dataset.type = mv.type || 'normal';
      moveInp.dataset.damageClass = mv.damageClass || 'physical';
      moveList.classList.add('hidden');
    }

    function renderMoveDropdown(filterText = '') {
      closeAllDropdowns();
      moveList.innerHTML = '';
      if (!currentLegalMoves.length) {
        moveList.innerHTML = '<div class="ac-empty">Selecciona primero un Pokémon</div>';
        moveList.classList.remove('hidden');
        return;
      }

      const q = filterText.trim().toLowerCase();
      const matches = q
        ? currentLegalMoves.filter(mv =>
            mv.label.toLowerCase().includes(q) ||
            (mv.enLabel && mv.enLabel.toLowerCase().includes(q)) ||
            mv.slug.includes(q)
          )
        : currentLegalMoves;

      if (!matches.length) {
        moveList.innerHTML = '<div class="ac-empty">Ataque no válido para este Pokémon</div>';
      } else {
        matches.forEach(mv => {
          const div = document.createElement('div');
          div.className = 'ac-option';
          div.innerHTML = `${mv.iconHtml || ''} <span>${mv.label}</span> ${mv.badgeHtml || ''}`;
          div.onmousedown = (e) => {
            e.preventDefault();
            applyMoveSelection(mv);
          };
          moveList.appendChild(div);
        });
      }
      moveList.classList.remove('hidden');
    }

    moveInp.addEventListener('focus', () => renderMoveDropdown(''));
    moveInp.addEventListener('input', () => {
      if (selectedMove && moveInp.value.trim().toLowerCase() !== selectedMove.label.toLowerCase()) {
        selectedMove = null;
        delete moveInp.dataset.slug;
      }
      renderMoveDropdown(moveInp.value);
    });
    moveInp.addEventListener('blur', () => {
      setTimeout(() => {
        moveList.classList.add('hidden');
        const val = moveInp.value.trim();
        if (!val) {
          selectedMove = null;
          delete moveInp.dataset.slug;
          moveInp.setCustomValidity('Debes elegir un ataque válido de la lista.');
          return;
        }
        if (selectedMove && val.toLowerCase() === selectedMove.label.toLowerCase()) {
          moveInp.value = selectedMove.label;
          moveInp.setCustomValidity('');
          return;
        }
        const exact = currentLegalMoves.find(
          mv => mv.label.toLowerCase() === val.toLowerCase() || (mv.enLabel && mv.enLabel.toLowerCase() === val.toLowerCase())
        );
        if (exact) {
          applyMoveSelection(exact);
        } else {
          moveInp.value = '';
          selectedMove = null;
          delete moveInp.dataset.slug;
          moveInp.setCustomValidity('Ataque inválido. Elige uno legal de este Pokémon.');
        }
      }, 150);
    });

    return { applyMoveSelection };
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.ac-wrapper')) {
      closeAllDropdowns();
    }
  });

  async function importFromShowdownBlock(block, activeCatalogs) {
    const pokemonList = activeCatalogs?.pokemonList || [];
    const itemsList = activeCatalogs?.itemsList || [];
    const targetSlug = toSlug(block.species);
    const baseSpeciesSlug = targetSlug.split('-')[0];

    // 1. Coincidencia exacta -> 2. Subforma -> 3. Especie base (para variantes cosméticas como Vivillon-Marine, Alcremie-*, Florges-*, etc.)
    const pokeEntry =
      pokemonList.find(p => p.slug === targetSlug || p.label.toLowerCase() === block.species.toLowerCase()) ||
      pokemonList.find(p => p.slug.startsWith(`${targetSlug}-`)) ||
      pokemonList.find(p => p.slug === baseSpeciesSlug);

    if (!pokeEntry) return;

    await selectPokemon(pokeEntry);

    if (block.nature && NATURE_EN_TO_ES[block.nature] && natureSelect) {
      natureSelect.value = NATURE_EN_TO_ES[block.nature];
    }

    if (block.ability && currentAbilities.length) {
      const abSlug = toSlug(block.ability);
      const matchedAb = currentAbilities.find(
        ab => ab.slug === abSlug || ab.name.toLowerCase() === block.ability.toLowerCase()
      );
      if (matchedAb) {
        abilitySelect.value = matchedAb.name;
      }
    }

    if (block.item) {
      const resolvedItem = await resolveItemFromShowdownName(block.item, itemsList);
      if (resolvedItem) {
        applyItemSelection(resolvedItem);
      }
    } else {
      itemInput.value = '';
      resetItemSelection();
    }

    block.moves.forEach((mvText, idx) => {
      if (idx >= 4) return;
      const mvSlug = toSlug(mvText);
      const matchedMove = currentLegalMoves.find(
        mv => mv.slug === mvSlug ||
              (mv.enLabel && mv.enLabel.toLowerCase() === mvText.toLowerCase()) ||
              mv.label.toLowerCase() === mvText.toLowerCase()
      );
      if (matchedMove) {
        moveControllers[idx].applyMoveSelection(matchedMove);
      }
    });
  }

  return { importFromShowdownBlock };
}

let confettiAnimId = null;

export function showChampionCelebration(champion) {
  if (!champion) return;
  const overlay = document.getElementById('champion-overlay');
  const sprite = document.getElementById('champion-sprite');
  const nameEl = document.getElementById('champion-name');
  const ignEl = document.getElementById('champion-ign');
  const canvas = document.getElementById('confetti-canvas');
  if (!overlay || !canvas) return;

  if (sprite) sprite.src = getAvatarUrl(champion.avatar);
  if (nameEl) nameEl.textContent = champion.user;
  if (ignEl) ignEl.textContent = `IGN: ${champion.ign}`;
  overlay.classList.remove('hidden');

  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const colors = ['#38BDF8', '#10B981', '#F59E0B', '#F43F5E', '#A855F7', '#FACC15'];
  const particles = Array.from({ length: 140 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height - canvas.height,
    w: Math.random() * 10 + 5,
    h: Math.random() * 6 + 4,
    color: colors[Math.floor(Math.random() * colors.length)],
    vx: (Math.random() - 0.5) * 3,
    vy: Math.random() * 3.5 + 2,
    rot: Math.random() * Math.PI * 2,
    vRot: (Math.random() - 0.5) * 0.12
  }));

  function animateConfetti() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vRot;
      if (p.y > canvas.height + 20) {
        p.y = -15;
        p.x = Math.random() * canvas.width;
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    });
    confettiAnimId = requestAnimationFrame(animateConfetti);
  }

  if (confettiAnimId) cancelAnimationFrame(confettiAnimId);
  animateConfetti();

  overlay.onclick = () => {
    overlay.classList.add('hidden');
    if (confettiAnimId) cancelAnimationFrame(confettiAnimId);
  };
}