import { INITIAL_TOURNAMENTS, TIMEZONES_LIST, formatLocalTournamentDate } from './mockData.js';
import { generateBracketRounds, propagateWinner } from './bracketLogic.js';
import { renderTournamentsList, renderRegisteredPlayers, renderBracket, openTeamModal, buildTeamFormInputs, renderAdminPanels, showChampionCelebration } from './ui.js';
import { loadInitialCatalogs, fetchMoveInfoEs } from './pokeApi.js';

const STORAGE_KEY = 'pokechallenge_v6_state';
const isAdminPage = document.body.dataset.page === 'admin';
const TEN_MINUTES_MS = 10 * 60 * 1000;

// --- Sistema de Alarma Sonora Constante (Web Audio API) ---
let alarmInterval = null;
let alarmMuted = false;

function playChimePulse() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // Re5
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.15); // La5
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // El navegador bloqueó audio sin interacción previa
  }
}

function startContinuousAlarm() {
  if (alarmInterval || alarmMuted) return;
  playChimePulse();
  alarmInterval = setInterval(playChimePulse, 2500);
  const muteBtn = document.getElementById('btn-mute-alarm');
  if (muteBtn) muteBtn.classList.remove('hidden');
}

function stopContinuousAlarm() {
  if (alarmInterval) {
    clearInterval(alarmInterval);
    alarmInterval = null;
  }
  const muteBtn = document.getElementById('btn-mute-alarm');
  if (muteBtn) muteBtn.classList.add('hidden');
}

// --- Utilidades de Estado y Auditoría ---
function nowTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function addAuditLog(tournament, message) {
  if (!tournament.auditLog) tournament.auditLog = [];
  tournament.auditLog.unshift({ time: nowTime(), message });
}

function sendBrowserNotification(tournamentId, tag, title, body) {
  const notifKey = `pokechallenge_notif_${tournamentId}_${tag}`;
  if (sessionStorage.getItem(notifKey)) return;

  if ('Notification' in window && Notification.permission === 'granted') {
    const notif = new Notification(title, {
      body,
      requireInteraction: true,
      icon: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'
    });
    notif.onclick = () => {
      window.focus();
      stopContinuousAlarm();
      notif.close();
    };
    sessionStorage.setItem(notifKey, '1');
  }
}

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) return JSON.parse(saved);

  const tournaments = structuredClone(INITIAL_TOURNAMENTS);
  tournaments.forEach(t => {
    t.checkinAutoProcessed = false;
    t.eliminated = t.eliminated || [];
    t.auditLog = [{ time: nowTime(), message: `Torneo "${t.title}" publicado.` }];
    t.rounds = generateBracketRounds(t.participants, false);
  });

  return { tournaments, activeTournamentId: tournaments[0].id };
}

let state = loadState();
let currentView = 'list';

function getActiveTournament() {
  return state.tournaments.find(t => t.id === state.activeTournamentId) || state.tournaments[0];
}

function evaluateTournamentClock(t) {
  if (!t || !t.startTimestamp) return 'scheduled';
  const now = Date.now();
  const start = t.startTimestamp;
  const warningStart = start - TEN_MINUTES_MS;
  const checkinEnd = start + TEN_MINUTES_MS;

  if (now < warningStart) {
    stopContinuousAlarm();
    return 'scheduled';
  }

  if (now >= warningStart && now < start) {
    sendBrowserNotification(t.id, 'warn10', `${t.title} comienza en 10 min`, 'Entra a PokeChallenge y confirma tu Check-in.');
    if (!isAdminPage) startContinuousAlarm();
    return 'warning_10m';
  }

  if (now >= start && now < checkinEnd) {
    sendBrowserNotification(t.id, 'start10', `¡${t.title} ha comenzado!`, 'Tienes 10 minutos máximos para hacer Check-in antes de ser eliminado.');
    if (!isAdminPage) startContinuousAlarm();
    return 'started_10m';
  }

  stopContinuousAlarm();

  if (now >= checkinEnd && !t.checkinAutoProcessed && t.participants.length > 0) {
    t.checkinAutoProcessed = true;
    const present = [];
    const absent = [];

    t.participants.forEach(p => {
      if (p.checkedIn) present.push(p);
      else absent.push({ ...p, reason: 'Eliminado automáticamente por ausencia en Check-in' });
    });

    if (absent.length > 0) {
      t.eliminated.push(...absent);
      t.participants = present;
      absent.forEach(p => addAuditLog(t, `${p.user} eliminado automáticamente por no confirmar Check-in a tiempo.`));
      t.rounds = generateBracketRounds(t.participants, t.status === 'active');
      addAuditLog(t, `Llaves ajustadas automáticamente con ${t.participants.length} jugadores confirmados.`);
    }
    saveAndRender();
  }
  return 'closed';
}

function saveAndRender() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

  if (!isAdminPage) {
    const listSection = document.getElementById('view-tournaments');
    const detailSection = document.getElementById('view-bracket');
    const btnBack = document.getElementById('btn-back-list');
    const btnReg = document.getElementById('btn-open-register');
    const banner = document.getElementById('checkin-banner');

    if (currentView === 'list') {
      listSection.classList.remove('hidden');
      detailSection.classList.add('hidden');
      btnBack.classList.add('hidden');
      btnReg.classList.add('hidden');
      banner.classList.add('hidden');
      renderTournamentsList(state.tournaments, (tournamentId) => {
        state.activeTournamentId = tournamentId;
        currentView = 'detail';
        saveAndRender();
      });
      return;
    }

    listSection.classList.add('hidden');
    detailSection.classList.remove('hidden');
    btnBack.classList.remove('hidden');
    btnReg.classList.remove('hidden');

    const t = getActiveTournament();
    const phase = evaluateTournamentClock(t);

    document.getElementById('tournament-title').textContent = t.title;
    document.getElementById('tournament-desc').textContent = t.description;
    const formatEl = document.getElementById('detail-format-pill') || document.getElementById('detail-format');
    if (formatEl) formatEl.textContent = t.format;

    document.getElementById('detail-date').textContent = formatLocalTournamentDate(t.startTimestamp);
    document.getElementById('participant-counter').textContent = t.participants.length;
    document.getElementById('detail-status-badge').textContent =
      t.status === 'open' ? 'Inscripciones Abiertas' : 'Torneo en Curso';

    btnReg.disabled = t.status !== 'open' || phase === 'closed';

    if (phase === 'warning_10m' || phase === 'started_10m') {
      banner.classList.remove('hidden');
      banner.classList.toggle('urgent', phase === 'started_10m');
      document.getElementById('checkin-alert-title').textContent =
        phase === 'warning_10m'
          ? 'Aviso: El torneo comienza en menos de 10 minutos'
          : 'Torneo iniciado: Tienes 10 minutos máximos para hacer Check-in';
      document.getElementById('checkin-alert-msg').textContent =
        'Confirma tu asistencia ahora o serás eliminado automáticamente.';

      const sel = document.getElementById('checkin-player-select');
      const unconfirmed = t.participants.filter(p => !p.checkedIn);
      sel.innerHTML = unconfirmed.length
        ? unconfirmed.map(p => `<option value="${p.id}">${p.user}</option>`).join('')
        : '<option value="">Todos confirmados</option>';
      document.getElementById('btn-do-checkin').disabled = unconfirmed.length === 0;
      if (unconfirmed.length === 0) stopContinuousAlarm();
    } else {
      banner.classList.add('hidden');
    }

    renderRegisteredPlayers(t.participants, (player) => openTeamModal(player));
    renderBracket(t.rounds, false, t.status, (player) => openTeamModal(player), null);
  } else {
    const select = document.getElementById('admin-tournament-select');
    select.innerHTML = state.tournaments.map(t =>
      `<option value="${t.id}" ${t.id === state.activeTournamentId ? 'selected' : ''}>${t.title}</option>`
    ).join('');

    const t = getActiveTournament();
    const phase = evaluateTournamentClock(t);

    document.getElementById('admin-selected-title').textContent = t.title;
    document.getElementById('tournament-status-badge').textContent =
      t.status === 'open' ? 'Inscripciones Abiertas' : 'Torneo en Curso';

    const clockInfo = document.getElementById('admin-clock-info');
    if (clockInfo) {
      clockInfo.textContent = `Inicio: ${formatLocalTournamentDate(t.startTimestamp)} • Estado reloj: ${phase}`;
    }

    renderBracket(
      t.rounds,
      true,
      t.status,
      (player) => openTeamModal(player),
      (roundIdx, matchIdx, winner) => {
        propagateWinner(t.rounds, roundIdx, matchIdx, winner);
        addAuditLog(t, `${winner.user} avanzó de ronda.`);
        if (roundIdx === t.rounds.length - 1) {
          t.champion = winner;
          addAuditLog(t, `${winner.user} se coronó campeón del torneo.`);
          showChampionCelebration(winner);
        }
        saveAndRender();
      }
    );

    renderAdminPanels(
      t,
      // Reintegrar
      (playerId) => {
        const idx = t.eliminated.findIndex(p => p.id === playerId);
        if (idx === -1) return;
        const [restored] = t.eliminated.splice(idx, 1);
        restored.checkedIn = true;
        delete restored.reason;
        t.participants.push(restored);
        t.rounds = generateBracketRounds(t.participants, t.status === 'active');
        addAuditLog(t, `Administrador reintegró a ${restored.user} al torneo.`);
        saveAndRender();
      },
      // Descalificación Manual (DQ)
      (playerId) => {
        const idx = t.participants.findIndex(p => p.id === playerId);
        if (idx === -1) return;
        const reason = prompt('Motivo de la descalificación (DQ):', 'Descalificado por administración');
        if (reason === null) return;
        const [dqPlayer] = t.participants.splice(idx, 1);
        dqPlayer.reason = reason || 'DQ manual';
        t.eliminated.push(dqPlayer);
        t.rounds = generateBracketRounds(t.participants, t.status === 'active');
        addAuditLog(t, `Administrador descalificó (DQ) a ${dqPlayer.user}. Motivo: ${dqPlayer.reason}`);
        saveAndRender();
      },
      // Check-in Manual
      (playerId) => {
        const p = t.participants.find(x => x.id === playerId);
        if (!p) return;
        p.checkedIn = true;
        addAuditLog(t, `Administrador validó el Check-in de ${p.user} manualmente.`);
        saveAndRender();
      }
    );
  }
}

setInterval(() => {
  const t = getActiveTournament();
  if (!t || !t.startTimestamp) return;
  const phase = evaluateTournamentClock(t);
  const timerEl = document.getElementById('checkin-timer');

  if (timerEl && (phase === 'warning_10m' || phase === 'started_10m')) {
    const target = phase === 'warning_10m' ? t.startTimestamp : t.startTimestamp + TEN_MINUTES_MS;
    const remaining = Math.max(0, target - Date.now());
    const mins = Math.floor(remaining / 60000);
    const secs = Math.floor((remaining % 60000) / 1000);
    timerEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
}, 1000);

document.addEventListener('DOMContentLoaded', async () => {
  saveAndRender();

  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) {
      const prevChampionId = getActiveTournament()?.champion?.id;
      state = loadState();
      saveAndRender();
      const newChampion = getActiveTournament()?.champion;
      if (newChampion && newChampion.id !== prevChampionId) {
        showChampionCelebration(newChampion);
      }
    }
  });

  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById(btn.dataset.close).classList.add('hidden');
    });
  });

  if (!isAdminPage) {
    const catalogs = await loadInitialCatalogs();
    buildTeamFormInputs(catalogs);

    const goHome = () => { currentView = 'list'; saveAndRender(); };
    document.getElementById('btn-home').addEventListener('click', goHome);
    document.getElementById('btn-back-list').addEventListener('click', goHome);

    document.getElementById('btn-open-register').addEventListener('click', () => {
      document.getElementById('register-modal').classList.remove('hidden');
    });

    document.getElementById('btn-mute-alarm').addEventListener('click', () => {
      alarmMuted = true;
      stopContinuousAlarm();
    });

    document.getElementById('btn-do-checkin').addEventListener('click', () => {
      const t = getActiveTournament();
      const playerId = document.getElementById('checkin-player-select').value;
      const player = t.participants.find(p => p.id === playerId);
      if (player) {
        player.checkedIn = true;
        stopContinuousAlarm();
        addAuditLog(t, `${player.user} confirmó su Check-in.`);
        saveAndRender();
      }
    });

    // Flujo del Modal de Inscripción Exitosa y Permisos de Notificación
    const successModal = document.getElementById('registration-success-modal');
    const step1 = document.getElementById('notif-step-1');
    const step2 = document.getElementById('notif-step-2');

    const handleAcceptNotifications = async () => {
      if ('Notification' in window) {
        await Notification.requestPermission();
      }
      successModal.classList.add('hidden');
    };

    document.getElementById('btn-notif-yes').addEventListener('click', handleAcceptNotifications);
    document.getElementById('btn-notif-reconsider').addEventListener('click', handleAcceptNotifications);

    document.getElementById('btn-notif-no').addEventListener('click', () => {
      step1.classList.add('hidden');
      step2.classList.remove('hidden');
    });

    document.getElementById('btn-notif-confirm-deny').addEventListener('click', () => {
      successModal.classList.add('hidden');
    });

    document.getElementById('register-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = e.target.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Validando equipo...';

      const formData = new FormData(e.target);
      const speciesSet = new Set();
      const itemsSet = new Set();

      for (let i = 0; i < 6; i++) {
        const pokeName = formData.get(`poke-${i}`).trim().toLowerCase();
        const itemName = formData.get(`item-${i}`).trim().toLowerCase();

        if (speciesSet.has(pokeName)) {
          alert(`Species Clause: No puedes repetir a ${formData.get(`poke-${i}`)} en el equipo.`);
          submitBtn.disabled = false;
          submitBtn.textContent = 'Confirmar Inscripción';
          return;
        }
        speciesSet.add(pokeName);

        if (itemName) {
          if (itemsSet.has(itemName)) {
            alert(`Item Clause: No puedes repetir "${formData.get(`item-${i}`)}" en el equipo.`);
            submitBtn.disabled = false;
            submitBtn.textContent = 'Confirmar Inscripción';
            return;
          }
          itemsSet.add(itemName);
        }

        const moveNames = [1, 2, 3, 4].map(n => formData.get(`move${n}-${i}`).trim().toLowerCase());
        if (new Set(moveNames).size !== 4) {
          alert(`El Pokémon #${i + 1} (${formData.get(`poke-${i}`)}) tiene movimientos repetidos.`);
          submitBtn.disabled = false;
          submitBtn.textContent = 'Confirmar Inscripción';
          return;
        }
      }

      const team = [];
      for (let i = 0; i < 6; i++) {
        const moveInputs = [1, 2, 3, 4].map(n => e.target.querySelector(`[name="move${n}-${i}"]`));
        const resolvedMoves = await Promise.all(moveInputs.map(async (inp) => {
          if (inp.dataset.slug) {
            return { name: inp.value, type: inp.dataset.type, damageClass: inp.dataset.damageClass };
          }
          return await fetchMoveInfoEs(inp.value);
        }));

        team.push({
          pokemon: formData.get(`poke-${i}`),
          spriteId: Number(formData.get(`poke-id-${i}`)) || 25,
          item: formData.get(`item-${i}`),
          itemSlug: formData.get(`item-slug-${i}`),
          nature: formData.get(`nature-${i}`),
          ability: formData.get(`ability-${i}`),
          moves: resolvedMoves
        });
      }

      const t = getActiveTournament();
      const userVal = document.getElementById('reg-user').value;
      const ignVal = document.getElementById('reg-ign').value;

      const newPlayer = {
        id: `p-${Date.now()}`,
        user: userVal,
        ign: ignVal,
        avatar: document.getElementById('reg-avatar').value,
        checkedIn: false,
        team
      };

      t.participants.push(newPlayer);
      t.rounds = generateBracketRounds(t.participants, false);
      addAuditLog(t, `${newPlayer.user} se inscribió al torneo.`);

      document.getElementById('register-modal').classList.add('hidden');
      e.target.reset();
      submitBtn.disabled = false;
      submitBtn.textContent = 'Confirmar Inscripción';
      saveAndRender();

      // Mostrar Modal de Confirmación con resumen de registro y pregunta de notificaciones
      document.getElementById('reg-summary-box').innerHTML = `
        <div><strong>Torneo:</strong> ${t.title}</div>
        <div><strong>Entrenador:</strong> ${userVal} (IGN: ${ignVal})</div>
        <div><strong>Equipo:</strong> ${team.map(p => p.pokemon).join(' • ')}</div>
      `;
      step1.classList.remove('hidden');
      step2.classList.add('hidden');
      successModal.classList.remove('hidden');
    });
  }

  if (isAdminPage) {
    const tzSelect = document.getElementById('new-t-timezone');
    tzSelect.innerHTML = TIMEZONES_LIST.map(tz => `<option value="${tz.offset}">${tz.label}</option>`).join('');

    document.getElementById('btn-open-create-tournament').addEventListener('click', () => {
      document.getElementById('create-tournament-modal').classList.remove('hidden');
    });

    document.getElementById('create-tournament-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const dateVal = document.getElementById('new-t-date').value;
      const timeVal = document.getElementById('new-t-time').value;
      const offsetVal = document.getElementById('new-t-timezone').value;

      const isoString = `${dateVal}T${timeVal}:00${offsetVal}`;
      const startTimestamp = new Date(isoString).getTime();

      const newTournament = {
        id: `t-${Date.now()}`,
        title: document.getElementById('new-t-title').value,
        description: document.getElementById('new-t-desc').value,
        format: document.getElementById('new-t-format').value,
        startTimestamp,
        status: 'open',
        checkinAutoProcessed: false,
        participants: [],
        eliminated: [],
        auditLog: [{ time: nowTime(), message: 'Torneo creado y publicado.' }],
        rounds: []
      };

      state.tournaments.unshift(newTournament);
      state.activeTournamentId = newTournament.id;
      document.getElementById('create-tournament-modal').classList.add('hidden');
      e.target.reset();
      saveAndRender();
    });

    document.getElementById('admin-tournament-select').addEventListener('change', (e) => {
      state.activeTournamentId = e.target.value;
      saveAndRender();
    });

    document.getElementById('btn-delay-15m').addEventListener('click', () => {
      const t = getActiveTournament();
      t.startTimestamp += 15 * 60 * 1000;
      t.checkinAutoProcessed = false;
      addAuditLog(t, 'Administrador aplazó el inicio del torneo +15 minutos.');
      saveAndRender();
    });

    document.getElementById('btn-set-soon').addEventListener('click', () => {
      const t = getActiveTournament();
      t.startTimestamp = Date.now() + 9 * 60 * 1000;
      t.checkinAutoProcessed = false;
      saveAndRender();
    });

    document.getElementById('btn-set-now').addEventListener('click', () => {
      const t = getActiveTournament();
      t.startTimestamp = Date.now();
      t.checkinAutoProcessed = false;
      saveAndRender();
    });

    document.getElementById('btn-start-tournament').addEventListener('click', () => {
      const t = getActiveTournament();
      if (t.participants.length < 2) return alert('Necesitas al menos 2 jugadores.');
      t.status = 'active';
      t.rounds = generateBracketRounds(t.participants, true);
      addAuditLog(t, 'Brackets randomizados y torneo iniciado.');
      saveAndRender();
    });

    document.getElementById('btn-export-ots').addEventListener('click', () => {
      const t = getActiveTournament();
      const text = t.participants.map(p => {
        const teamTxt = p.team.map(pk => `${pk.pokemon} @ ${pk.item || 'Sin objeto'} | ${pk.ability} | ${pk.moves.map(m => m.name).join(', ')}`).join('\n  ');
        return `=== ${p.user} (IGN: ${p.ign}) ===\n  ${teamTxt}`;
      }).join('\n\n');
      navigator.clipboard.writeText(text);
      alert('Equipos (Open Team Sheets) copiados al portapapeles.');
    });

    document.getElementById('btn-delete-tournament').addEventListener('click', () => {
      if (state.tournaments.length <= 1) return alert('Debe quedar al menos un torneo activo.');
      const t = getActiveTournament();
      if (!confirm(`¿Seguro que deseas eliminar "${t.title}"?`)) return;
      state.tournaments = state.tournaments.filter(x => x.id !== t.id);
      state.activeTournamentId = state.tournaments[0].id;
      saveAndRender();
    });

    document.getElementById('btn-reset-tournament').addEventListener('click', () => {
      localStorage.removeItem(STORAGE_KEY);
      state = loadState();
      saveAndRender();
    });
  }
});