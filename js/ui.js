import { SHOWDOWN_AVATARS, getAvatarUrl, formatLocalTournamentDate } from './mockData.js';
import * as pokeApi from './pokeApi.js';

const { fetchPokemonDetailsEs } = pokeApi;

const NATURES_ES = [
  "Fuerte (Neutra)", "Osada (+Def, -Atk)", "Modesta (+SpA, -Atk)", "Serena (+SpD, -Atk)", "Miedosa (+Spe, -Atk)",
  "Huraña (+Atk, -Def)", "Dócil (Neutra)", "Afable (+SpA, -Def)", "Amable (+SpD, -Def)", "Activa (+Spe, -Def)",
  "Firme (+Atk, -SpA)", "Agitada (+Def, -SpA)", "Tímida (Neutra)", "Cauta (+SpD, -SpA)", "Alegre (+Spe, -SpA)",
  "Pícara (+Atk, -SpD)", "Floja (+Def, -SpD)", "Alocada (+SpA, -SpD)", "Rara (Neutra)", "Ingenua (+Spe, -SpD)",
  "Audaz (+Atk, -Spe)", "Plácida (+Def, -Spe)", "Mansa (+SpA, -Spe)", "Grosera (+SpD, -Spe)", "Seria (Neutra)"
];

let cachedCatalogs = { pokemon: [], items: [] };

async function ensureCatalogs(externalCatalogs) {
  if (externalCatalogs?.pokemon?.length && externalCatalogs?.items?.length) {
    cachedCatalogs = externalCatalogs;
    return cachedCatalogs;
  }
  if (cachedCatalogs.pokemon.length && cachedCatalogs.items.length) {
    return cachedCatalogs;
  }

  // Busca dinámicamente cualquier función de carga en pokeApi.js
  const loaderFn =
    pokeApi.loadPokeCatalogsEs ||
    pokeApi.loadPokemonCatalogs ||
    pokeApi.fetchCatalogsEs ||
    pokeApi.initPokeApi;

  if (typeof loaderFn === 'function') {
    const loaded = await loaderFn();
    if (loaded?.pokemon) cachedCatalogs.pokemon = loaded.pokemon;
    if (loaded?.items) cachedCatalogs.items = loaded.items;
  }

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
        const isWinner = match.winner && player && match.winner.id === player.id;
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
  const finalWinner = champion || finalRoundMatches[0]?.winner || null;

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
  if (ignEl) ignEl.textContent = `Nombre en Pokémon Champions: ${player.ign}`;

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
        return `
          <li class="move-pill">
            <span>${moveName}</span>
            <span class="move-class-tag">${moveCat === 'special' ? 'ESP' : moveCat === 'status' ? 'EST' : 'FÍS'}</span>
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
  const resolvedCatalogs = await ensureCatalogs(catalogs);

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
        <input type="text" name="poke-${i}" class="poke-input" data-slot="${i}" required autocomplete="new-password" autocorrect="off" spellcheck="false">
        <input type="hidden" name="poke-id-${i}" id="poke-id-${i}" value="25">
        <div class="ac-dropdown hidden" id="poke-list-${i}"></div>
      </div>

      <div class="ac-wrapper">
        <label style="font-size:0.8rem; color:var(--text-muted); display:block; margin-bottom:0.25rem;">Objeto</label>
        <input type="text" name="item-${i}" class="item-input" data-slot="${i}" autocomplete="new-password" autocorrect="off" spellcheck="false">
        <input type="hidden" name="item-slug-${i}" id="item-slug-${i}" value="">
        <div class="ac-dropdown hidden" id="item-list-${i}"></div>
      </div>

      <div>
        <label style="font-size:0.8rem; color:var(--text-muted); display:block; margin-bottom:0.25rem;">Naturaleza</label>
        <select name="nature-${i}">${natureOptions}</select>
      </div>

      <div>
        <label style="font-size:0.8rem; color:var(--text-muted); display:block; margin-bottom:0.25rem;">Habilidad</label>
        <select name="ability-${i}" id="ability-select-${i}" required>
          <option value="">Selecciona primero un Pokémon</option>
        </select>
      </div>

      <div class="moves-inputs-stack">
        <label style="font-size:0.8rem; color:var(--text-muted);">Movimientos (4)</label>
        ${[1, 2, 3, 4].map(m => `
          <div class="ac-wrapper">
            <input type="text" name="move${m}-${i}" class="move-input" data-slot="${i}" data-move="${m}" required autocomplete="new-password" autocorrect="off" spellcheck="false">
            <div class="ac-dropdown hidden" id="move-list-${i}-${m}"></div>
          </div>
        `).join('')}
      </div>
    `;
    container.appendChild(slot);
    setupSlotAutocomplete(i, resolvedCatalogs);
  }
}

function setupSlotAutocomplete(slotIdx, catalogs) {
  const pokeInput = document.querySelector(`input[name="poke-${slotIdx}"]`);
  const pokeList = document.getElementById(`poke-list-${slotIdx}`);
  const pokeIdHidden = document.getElementById(`poke-id-${slotIdx}`);
  const slotSprite = document.getElementById(`slot-sprite-${slotIdx}`);
  const abilitySelect = document.getElementById(`ability-select-${slotIdx}`);

  let currentLegalMoves = [];

  async function selectPokemon(pokeEntry) {
    pokeInput.value = pokeEntry.name;
    pokeIdHidden.value = pokeEntry.id;
    slotSprite.src = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${pokeEntry.id}.png`;
    pokeList.classList.add('hidden');

    abilitySelect.innerHTML = '<option value="">Cargando habilidades...</option>';
    const details = await fetchPokemonDetailsEs(pokeEntry.id);
    currentLegalMoves = details?.moves || [];

    abilitySelect.innerHTML = (details?.abilities || [])
      .map(ab => `<option value="${ab.name}">${ab.name}${ab.isHidden ? ' (Oculta)' : ''}</option>`)
      .join('');
  }

  pokeInput.addEventListener('input', async () => {
    const q = pokeInput.value.trim().toLowerCase();
    pokeList.innerHTML = '';
    if (q.length < 2) return pokeList.classList.add('hidden');

    const activeCatalogs = await ensureCatalogs(catalogs);
    const pokemonList = activeCatalogs?.pokemon || [];
    const matches = pokemonList.filter(p => p.name.toLowerCase().includes(q)).slice(0, 8);
    if (!matches.length) return pokeList.classList.add('hidden');

    matches.forEach(m => {
      const div = document.createElement('div');
      div.className = 'ac-option';
      div.innerHTML = `<img class="ac-sprite" src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${m.id}.png" alt=""> <span>${m.name}</span>`;
      div.onclick = () => selectPokemon(m);
      pokeList.appendChild(div);
    });
    pokeList.classList.remove('hidden');
  });

  const itemInput = document.querySelector(`input[name="item-${slotIdx}"]`);
  const itemList = document.getElementById(`item-list-${slotIdx}`);
  const itemSlugHidden = document.getElementById(`item-slug-${slotIdx}`);
  const itemSprite = document.getElementById(`slot-item-sprite-${slotIdx}`);

  itemInput.addEventListener('input', async () => {
    const q = itemInput.value.trim().toLowerCase();
    itemList.innerHTML = '';
    if (q.length < 2) return itemList.classList.add('hidden');

    const activeCatalogs = await ensureCatalogs(catalogs);
    const itemsList = activeCatalogs?.items || [];
    const matches = itemsList.filter(it => it.name.toLowerCase().includes(q)).slice(0, 8);
    if (!matches.length) return itemList.classList.add('hidden');

    matches.forEach(it => {
      const div = document.createElement('div');
      div.className = 'ac-option';
      div.innerHTML = `<img class="ac-item-sprite" src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${it.slug}.png" alt="" onerror="this.style.display='none'"> <span>${it.name}</span>`;
      div.onclick = () => {
        itemInput.value = it.name;
        itemList.classList.add('hidden');
        itemSlugHidden.value = it.slug;
        itemSprite.src = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${it.slug}.png`;
        itemSprite.classList.remove('hidden');
      };
      itemList.appendChild(div);
    });
    itemList.classList.remove('hidden');
  });

  [1, 2, 3, 4].forEach(mNum => {
    const moveInp = document.querySelector(`input[name="move${mNum}-${slotIdx}"]`);
    const moveList = document.getElementById(`move-list-${slotIdx}-${mNum}`);

    moveInp.addEventListener('input', () => {
      const q = moveInp.value.trim().toLowerCase();
      moveList.innerHTML = '';
      if (q.length < 2 || !currentLegalMoves.length) return moveList.classList.add('hidden');

      const matches = currentLegalMoves.filter(mv => mv.name.toLowerCase().includes(q)).slice(0, 8);
      if (!matches.length) return moveList.classList.add('hidden');

      matches.forEach(mv => {
        const div = document.createElement('div');
        div.className = 'ac-option';
        div.innerHTML = `<span>${mv.name}</span> <span class="move-class-tag" style="margin-left:auto;">${mv.damageClass === 'special' ? 'ESP' : mv.damageClass === 'status' ? 'EST' : 'FÍS'}</span>`;
        div.onclick = () => {
          moveInp.value = mv.name;
          moveInp.dataset.slug = mv.slug;
          moveInp.dataset.type = mv.type || 'normal';
          moveInp.dataset.damageClass = mv.damageClass || 'physical';
          moveList.classList.add('hidden');
        };
        moveList.appendChild(div);
      });
      moveList.classList.remove('hidden');
    });
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.ac-wrapper')) {
      pokeList.classList.add('hidden');
      itemList.classList.add('hidden');
      [1, 2, 3, 4].forEach(m => document.getElementById(`move-list-${slotIdx}-${m}`)?.classList.add('hidden'));
    }
  });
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