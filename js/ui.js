import { getAvatarUrl, SHOWDOWN_AVATARS, formatLocalTournamentDate } from './mockData.js';
import { getPokemonSprite, getItemSprite, fetchPokemonDetailsEs, NATURES_ES, TYPE_COLORS, DAMAGE_CLASS_INFO } from './pokeApi.js';
import { attachVisualAutocomplete } from './customSelect.js';

export function renderTournamentsList(tournaments, onSelectTournament) {
  const grid = document.getElementById('tournaments-grid');
  if (!grid) return;
  grid.innerHTML = '';

  tournaments.forEach(t => {
    const isOpen = t.status === 'open';
    const card = document.createElement('div');
    card.className = 'tournament-card';
    card.innerHTML = `
      <div class="t-card-top">
        <span class="badge ${isOpen ? 'badge-open' : 'badge-active'}">
          ${isOpen ? 'Inscripciones Abiertas' : 'En Curso'}
        </span>
        <span class="t-date-tag">${formatLocalTournamentDate(t.startTimestamp)}</span>
      </div>
      <div class="t-card-body">
        <h3>${t.title}</h3>
        <p class="subtitle">${t.description}</p>
      </div>
      <div class="t-card-footer">
        <span class="meta-chip">${t.format}</span>
        <strong class="t-cta">${t.participants.length} Inscritos →</strong>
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

  if (participants.length === 0) {
    grid.innerHTML = '<p class="subtitle">Aún no hay entrenadores registrados en este torneo.</p>';
    return;
  }

  participants.forEach((player, index) => {
    const card = document.createElement('div');
    card.className = 'registered-card';
    card.innerHTML = `
      <div class="reg-card-left">
        <span class="seed-tag">#${index + 1}</span>
        <img class="trainer-avatar-sm" src="${getAvatarUrl(player.avatar)}" alt="${player.user}">
        <div>
          <div class="reg-player-name">${player.user}</div>
          <div class="reg-player-ign">IGN: ${player.ign}</div>
        </div>
      </div>
      <div class="reg-card-right">
        <span class="status-pill ${player.checkedIn ? 'ready' : ''}">
          ${player.checkedIn ? 'Listo' : 'Inscrito'}
        </span>
        <button class="team-circle-btn" title="Inspeccionar equipo">◉</button>
      </div>
    `;
    card.querySelector('.team-circle-btn').onclick = () => onSelectTeam(player);
    grid.appendChild(card);
  });
}

export function renderBracket(rounds, isAdmin, status, onSelectTeam, onDeclareWinner) {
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
    container.innerHTML = '<p class="subtitle">No hay enfrentamientos generados.</p>';
    return;
  }

  rounds.forEach((matches, roundIdx) => {
    const isLastRound = roundIdx === rounds.length - 1;
    const col = document.createElement('div');
    col.className = `round-column ${isLastRound ? 'final-round' : ''}`;

    const header = document.createElement('div');
    header.className = 'round-title';
    if (isLastRound) header.textContent = 'Gran Final';
    else if (roundIdx === rounds.length - 2 && rounds.length > 2) header.textContent = 'Semifinales';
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

      [match.p1, match.p2].forEach((player) => {
        const slot = document.createElement('div');
        const isWinner = match.winner && player && match.winner.id === player.id;
        slot.className = `player-slot ${isWinner ? 'winner' : ''} ${!player ? 'empty-slot' : ''}`;

        if (!player) {
          slot.innerHTML = `<span class="slot-placeholder">${isByeMatch ? 'Pase directo (BYE)' : 'Por definir'}</span>`;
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

          if (isAdmin && status === 'active' && match.p1 && match.p2) {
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
}

export function openTeamModal(player) {
  document.getElementById('modal-player-name').textContent = player.user;
  document.getElementById('modal-game-nick').textContent = `Nick en Pokémon Champions: ${player.ign}`;
  document.getElementById('modal-player-avatar').src = getAvatarUrl(player.avatar);

  const grid = document.getElementById('modal-team-grid');
  grid.innerHTML = '';

  player.team.forEach(poke => {
    const itemIcon = poke.itemSlug
      ? `<img class="item-sprite" src="${getItemSprite(poke.itemSlug)}" alt="${poke.item}">`
      : '';

    const movesHtml = (poke.moves || []).map(m => {
      const color = TYPE_COLORS[m.type] || '#94A3B8';
      const cls = DAMAGE_CLASS_INFO[m.damageClass] || DAMAGE_CLASS_INFO.status;
      return `
        <li class="move-pill" style="border-left: 4px solid ${color};">
          <span>${m.name}</span>
          <span class="move-class-tag" title="${cls.label}">${cls.label}</span>
        </li>`;
    }).join('');

    const card = document.createElement('div');
    card.className = 'poke-card';
    card.innerHTML = `
      <div class="poke-card-header">
        <img class="poke-sprite" src="${getPokemonSprite(poke.spriteId)}" alt="${poke.pokemon}">
        <div>
          <strong>${poke.pokemon}</strong>
          <div class="poke-meta item-row">${itemIcon} <span>${poke.item || 'Sin objeto'}</span></div>
        </div>
      </div>
      <div class="poke-meta">
        <div><strong>Habilidad:</strong> ${poke.ability}</div>
        <div><strong>Naturaleza:</strong> ${poke.nature}</div>
      </div>
      <ul class="poke-moves">${movesHtml}</ul>
    `;
    grid.appendChild(card);
  });

  document.getElementById('team-modal').classList.remove('hidden');
}

export function buildTeamFormInputs(catalogs) {
  const avatarSelect = document.getElementById('reg-avatar');
  const avatarPreview = document.getElementById('preview-avatar');
  avatarSelect.innerHTML = SHOWDOWN_AVATARS.map(a => `<option value="${a.id}">${a.name}</option>`).join('');
  avatarSelect.addEventListener('change', (e) => {
    avatarPreview.src = getAvatarUrl(e.target.value);
  });

  const natureOptions = NATURES_ES.map(n => `<option value="${n}">${n}</option>`).join('');
  const container = document.getElementById('team-builder-inputs');
  container.innerHTML = '';

  for (let i = 0; i < 6; i++) {
    let availableMoves = [];

    const box = document.createElement('div');
    box.className = 'slot-box';
    box.innerHTML = `
      <div class="slot-visual-header">
        <img id="preview-poke-${i}" class="poke-sprite-sm" src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/0.png" alt="">
        <img id="preview-item-${i}" class="item-sprite-sm hidden" src="" alt="">
        <strong>Pokémon #${i + 1}</strong>
      </div>

      <label style="font-size:0.75rem; color:var(--text-muted);">Especie</label>
      <input type="text" name="poke-${i}" required autocomplete="off">
      <input type="hidden" name="poke-id-${i}" id="poke-id-${i}">

      <label style="font-size:0.75rem; color:var(--text-muted);">Objeto</label>
      <input type="text" name="item-${i}" autocomplete="off">
      <input type="hidden" name="item-slug-${i}" id="item-slug-${i}">

      <label style="font-size:0.75rem; color:var(--text-muted);">Naturaleza</label>
      <select name="nature-${i}">${natureOptions}</select>

      <label style="font-size:0.75rem; color:var(--text-muted);">Habilidad</label>
      <select name="ability-${i}" id="ability-${i}" disabled required>
        <option value=""></option>
      </select>

      <label style="font-size:0.75rem; color:var(--text-muted);">Movimientos (4)</label>
      <div class="moves-inputs-stack">
        <input type="text" name="move1-${i}" disabled required autocomplete="off">
        <input type="text" name="move2-${i}" disabled required autocomplete="off">
        <input type="text" name="move3-${i}" disabled required autocomplete="off">
        <input type="text" name="move4-${i}" disabled required autocomplete="off">
      </div>
    `;

    const pokeInput = box.querySelector(`[name="poke-${i}"]`);
    const itemInput = box.querySelector(`[name="item-${i}"]`);
    const moveInputs = Array.from(box.querySelectorAll(`[name^="move"]`));

    attachVisualAutocomplete(
      pokeInput,
      () => {
        const chosenPokes = Array.from(document.querySelectorAll('[name^="poke-"]:not([type="hidden"])'))
          .filter(inp => inp !== pokeInput)
          .map(inp => inp.value.trim().toLowerCase());
        return catalogs.pokemonList.filter(p => !chosenPokes.includes(p.label.toLowerCase()));
      },
      async (selectedPoke) => {
        document.getElementById(`preview-poke-${i}`).src = getPokemonSprite(selectedPoke.id);
        document.getElementById(`poke-id-${i}`).value = selectedPoke.id;

        const abilitySelect = document.getElementById(`ability-${i}`);
        abilitySelect.innerHTML = '<option value="">Cargando...</option>';
        abilitySelect.disabled = true;
        moveInputs.forEach(inp => {
          inp.disabled = true;
          inp.value = '';
          delete inp.dataset.slug;
          inp.style.borderLeft = '';
        });

        const details = await fetchPokemonDetailsEs(selectedPoke.slug);
        availableMoves = details.moves;

        abilitySelect.innerHTML = details.abilities
          .map(ab => `<option value="${ab.name}">${ab.name}${ab.isHidden ? ' (Oculta)' : ''}</option>`)
          .join('');
        abilitySelect.disabled = false;

        moveInputs.forEach(inp => {
          inp.disabled = false;
        });
      }
    );

    attachVisualAutocomplete(
      itemInput,
      () => {
        const chosenItems = Array.from(document.querySelectorAll('[name^="item-"]:not([type="hidden"])'))
          .filter(inp => inp !== itemInput)
          .map(inp => inp.value.trim().toLowerCase());
        return catalogs.itemsList.filter(it => !chosenItems.includes(it.label.toLowerCase()));
      },
      (selectedItem) => {
        const itemImg = document.getElementById(`preview-item-${i}`);
        itemImg.src = getItemSprite(selectedItem.slug);
        itemImg.classList.remove('hidden');
        document.getElementById(`item-slug-${i}`).value = selectedItem.slug;
      }
    );

    moveInputs.forEach(mInput => {
      attachVisualAutocomplete(
        mInput,
        () => {
          const selectedInOtherSlots = moveInputs
            .filter(other => other !== mInput)
            .map(other => other.value.trim().toLowerCase())
            .filter(Boolean);

          return availableMoves.filter(m => !selectedInOtherSlots.includes(m.label.toLowerCase()));
        },
        (selectedMove) => {
          mInput.dataset.slug = selectedMove.slug;
          mInput.dataset.type = selectedMove.type;
          mInput.dataset.damageClass = selectedMove.damageClass;
          mInput.style.borderLeft = `4px solid ${TYPE_COLORS[selectedMove.type] || '#38BDF8'}`;
        }
      );
    });

    container.appendChild(box);
  }
}

export function renderAdminPanels(tournament, onReinstatePlayer, onDisqualifyPlayer, onManualCheckin) {
  const activeList = document.getElementById('admin-active-players-list');
  const elimList = document.getElementById('eliminated-list');
  const logList = document.getElementById('audit-log-list');
  if (!elimList || !logList) return;

  // Jugadores activos
  if (activeList) {
    const activePlayers = tournament.participants || [];
    if (activePlayers.length === 0) {
      activeList.innerHTML = '<span class="subtitle">Sin participantes activos.</span>';
    } else {
      activeList.innerHTML = '';
      activePlayers.forEach(p => {
        const row = document.createElement('div');
        row.className = 'eliminated-row';
        row.innerHTML = `
          <div>
            <strong>${p.user}</strong>
            <span class="subtitle">(${p.checkedIn ? 'Check-in OK' : 'Pendiente'})</span>
          </div>
          <div style="display:flex; gap:0.4rem;">
            ${!p.checkedIn ? `<button class="btn btn-outline btn-sm btn-check">Check-in</button>` : ''}
            <button class="btn btn-danger btn-sm btn-dq">DQ</button>
          </div>
        `;
        const checkBtn = row.querySelector('.btn-check');
        if (checkBtn) checkBtn.onclick = () => onManualCheckin(p.id);
        row.querySelector('.btn-dq').onclick = () => onDisqualifyPlayer(p.id);
        activeList.appendChild(row);
      });
    }
  }

  // Jugadores eliminados
  const eliminated = tournament.eliminated || [];
  if (eliminated.length === 0) {
    elimList.innerHTML = '<span class="subtitle">No hay jugadores eliminados.</span>';
  } else {
    elimList.innerHTML = '';
    eliminated.forEach(p => {
      const row = document.createElement('div');
      row.className = 'eliminated-row';
      row.innerHTML = `
        <div>
          <strong>${p.user}</strong> <span class="subtitle">(${p.reason || 'Sin Check-in'})</span>
        </div>
      `;
      const btn = document.createElement('button');
      btn.className = 'btn btn-outline btn-sm';
      btn.textContent = 'Reintegrar';
      btn.onclick = () => onReinstatePlayer(p.id);
      row.appendChild(btn);
      elimList.appendChild(row);
    });
  }

  // Bitácora
  const logs = tournament.auditLog || [];
  logList.innerHTML = logs.length === 0
    ? '<li class="subtitle">Sin registros aún.</li>'
    : logs.map(entry => `<li><span class="log-time">[${entry.time}]</span> ${entry.message}</li>`).join('');
}

export function showChampionCelebration(player) {
  const overlay = document.getElementById('champion-overlay');
  const canvas = document.getElementById('confetti-canvas');
  if (!overlay || !canvas || !player) return;

  document.getElementById('champion-sprite').src = getAvatarUrl(player.avatar);
  document.getElementById('champion-name').textContent = player.user;
  document.getElementById('champion-ign').textContent = `Nick en Pokémon Champions: ${player.ign}`;
  overlay.classList.remove('hidden');

  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const colors = ['#38BDF8', '#10B981', '#FACC15', '#F472B6', '#818CF8', '#F97316'];
  const pieces = Array.from({ length: 130 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height - canvas.height,
    w: Math.random() * 10 + 6,
    h: Math.random() * 6 + 4,
    color: colors[Math.floor(Math.random() * colors.length)],
    speedY: Math.random() * 3.5 + 2,
    speedX: Math.random() * 2 - 1,
    angle: Math.random() * 360,
    spin: Math.random() * 8 - 4
  }));

  let animId;
  function renderConfetti() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pieces.forEach(p => {
      p.y += p.speedY;
      p.x += p.speedX;
      p.angle += p.spin;
      if (p.y > canvas.height) {
        p.y = -15;
        p.x = Math.random() * canvas.width;
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((p.angle * Math.PI) / 180);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    });
    animId = requestAnimationFrame(renderConfetti);
  }
  renderConfetti();

  const closeCelebration = () => {
    cancelAnimationFrame(animId);
    overlay.classList.add('hidden');
    overlay.removeEventListener('click', closeCelebration);
  };
  overlay.addEventListener('click', closeCelebration);
}