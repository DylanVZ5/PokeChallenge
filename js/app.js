import { TIMEZONES_LIST, formatLocalTournamentDate } from './mockData.js';
import { generateBracketRounds, propagateWinner } from './bracketLogic.js';
import { renderTournamentsList, renderRegisteredPlayers, renderBracket, openTeamModal, buildTeamFormInputs, renderAdminPanels, showChampionCelebration } from './ui.js';
import { loadInitialCatalogs, fetchMoveInfoEs } from './pokeApi.js';
import {
  watchAdminAuth, loginAdmin, logoutAdmin,
  subscribeToTournaments, createTournamentInDb, updateTournamentInDb, deleteTournamentInDb
} from './firebaseService.js';

const isAdminPage = document.body.dataset.page === 'admin';
const TEN_MINUTES_MS = 10 * 60 * 1000;

// --- Alarma Sonora Constante ---
let alarmInterval = null;
let alarmMuted = false;

function playChimePulse() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {}
}

function startContinuousAlarm() {
  if (alarmInterval || alarmMuted) return;
  playChimePulse();
  alarmInterval = setInterval(playChimePulse, 2500);
  document.getElementById('btn-mute-alarm')?.classList.remove('hidden');
}

function stopContinuousAlarm() {
  if (alarmInterval) {
    clearInterval(alarmInterval);
    alarmInterval = null;
  }
  document.getElementById('btn-mute-alarm')?.classList.add('hidden');
}

// --- Estado Global Sincronizado ---
let tournaments = [];
let activeTournamentId = null;
let currentView = 'list';
let lastCelebratedChampionId = null;

function nowTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function buildLogEntry(message) {
  return { time: nowTime(), message };
}

function getActiveTournament() {
  return tournaments.find(t => t.id === activeTournamentId) || tournaments[0] || null;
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

async function evaluateTournamentClock(t) {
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

  if (now >= checkinEnd && !t.checkinAutoProcessed && (t.participants || []).length > 0) {
    const present = [];
    const absent = [];
    t.participants.forEach(p => {
      if (p.checkedIn) present.push(p);
      else absent.push({ ...p, reason: 'Eliminado automáticamente por ausencia en Check-in' });
    });

    const newLogs = [...(t.auditLog || [])];
    if (absent.length > 0) {
      absent.forEach(p => newLogs.unshift(buildLogEntry(`${p.user} eliminado automáticamente por no confirmar Check-in.`)));
      newLogs.unshift(buildLogEntry(`Llaves ajustadas con ${present.length} jugadores confirmados.`));
    }

    await updateTournamentInDb(t.id, {
      checkinAutoProcessed: true,
      participants: present,
      eliminated: [...(t.eliminated || []), ...absent],
      rounds: generateBracketRounds(present, t.status === 'active'),
      auditLog: newLogs
    });
  }
  return 'closed';
}

function renderApp() {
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

      if (tournaments.length === 0) {
        document.getElementById('tournaments-grid').innerHTML =
          '<p class="subtitle">No hay torneos activos publicados en este momento.</p>';
        return;
      }

      renderTournamentsList(tournaments, (tournamentId) => {
        activeTournamentId = tournamentId;
        currentView = 'detail';
        renderApp();
      });
      return;
    }

    const t = getActiveTournament();
    if (!t) {
      currentView = 'list';
      renderApp();
      return;
    }

    listSection.classList.add('hidden');
    detailSection.classList.remove('hidden');
    btnBack.classList.remove('hidden');
    btnReg.classList.remove('hidden');

    evaluateTournamentClock(t).then(phase => {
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
        const unconfirmed = (t.participants || []).filter(p => !p.checkedIn);
        sel.innerHTML = unconfirmed.length
          ? unconfirmed.map(p => `<option value="${p.id}">${p.user}</option>`).join('')
          : '<option value="">Todos confirmados</option>';
        document.getElementById('btn-do-checkin').disabled = unconfirmed.length === 0;
        if (unconfirmed.length === 0) stopContinuousAlarm();
      } else {
        banner.classList.add('hidden');
      }
    });

    document.getElementById('tournament-title').textContent = t.title;
    document.getElementById('tournament-desc').textContent = t.description;
    const formatEl = document.getElementById('detail-format-pill');
    if (formatEl) formatEl.textContent = t.format;

    document.getElementById('detail-date').textContent = formatLocalTournamentDate(t.startTimestamp);
    document.getElementById('participant-counter').textContent = (t.participants || []).length;
    document.getElementById('detail-status-badge').textContent =
      t.status === 'open' ? 'Inscripciones Abiertas' : 'Torneo en Curso';

    if (t.champion && t.champion.id !== lastCelebratedChampionId) {
      lastCelebratedChampionId = t.champion.id;
      showChampionCelebration(t.champion);
    }

    renderRegisteredPlayers(t.participants || [], (player) => openTeamModal(player));
    renderBracket(t.rounds || [], false, t.status, (player) => openTeamModal(player), null);
  } else {
    // Vista Admin
    const select = document.getElementById('admin-tournament-select');
    select.innerHTML = tournaments.length
      ? tournaments.map(t => `<option value="${t.id}" ${t.id === activeTournamentId ? 'selected' : ''}>${t.title}</option>`).join('')
      : '<option value="">Sin torneos creados</option>';

    const t = getActiveTournament();
    if (!t) {
      document.getElementById('admin-selected-title').textContent = 'Crea tu primer torneo';
      document.getElementById('bracket-container').innerHTML = '';
      return;
    }

    activeTournamentId = t.id;
    evaluateTournamentClock(t);

    document.getElementById('admin-selected-title').textContent = t.title;
    document.getElementById('tournament-status-badge').textContent =
      t.status === 'open' ? 'Inscripciones Abiertas' : 'Torneo en Curso';

    const clockInfo = document.getElementById('admin-clock-info');
    if (clockInfo) {
      clockInfo.textContent = `Inicio programado: ${formatLocalTournamentDate(t.startTimestamp)}`;
    }

    renderBracket(
      t.rounds || [],
      true,
      t.status,
      (player) => openTeamModal(player),
      async (roundIdx, matchIdx, winner) => {
        const updatedRounds = structuredClone(t.rounds);
        propagateWinner(updatedRounds, roundIdx, matchIdx, winner);
        const newLogs = [buildLogEntry(`${winner.user} avanzó de ronda.`), ...(t.auditLog || [])];
        const updates = { rounds: updatedRounds, auditLog: newLogs };

        if (roundIdx === updatedRounds.length - 1) {
          updates.champion = winner;
          newLogs.unshift(buildLogEntry(`${winner.user} se coronó campeón del torneo.`));
          showChampionCelebration(winner);
        }
        await updateTournamentInDb(t.id, updates);
      }
    );

    renderAdminPanels(
      t,
      async (playerId) => {
        const eliminated = [...(t.eliminated || [])];
        const idx = eliminated.findIndex(p => p.id === playerId);
        if (idx === -1) return;
        const [restored] = eliminated.splice(idx, 1);
        restored.checkedIn = true;
        delete restored.reason;
        const participants = [...(t.participants || []), restored];

        await updateTournamentInDb(t.id, {
          eliminated,
          participants,
          rounds: generateBracketRounds(participants, t.status === 'active'),
          auditLog: [buildLogEntry(`Administrador reintegró a ${restored.user}.`), ...(t.auditLog || [])]
        });
      },
      async (playerId) => {
        const participants = [...(t.participants || [])];
        const idx = participants.findIndex(p => p.id === playerId);
        if (idx === -1) return;
        const reason = prompt('Motivo de la descalificación (DQ):', 'Descalificado por administración');
        if (reason === null) return;
        const [dqPlayer] = participants.splice(idx, 1);
        dqPlayer.reason = reason || 'DQ manual';

        await updateTournamentInDb(t.id, {
          participants,
          eliminated: [...(t.eliminated || []), dqPlayer],
          rounds: generateBracketRounds(participants, t.status === 'active'),
          auditLog: [buildLogEntry(`Administrador descalificó (DQ) a ${dqPlayer.user}: ${dqPlayer.reason}`), ...(t.auditLog || [])]
        });
      },
      async (playerId) => {
        const participants = (t.participants || []).map(p => p.id === playerId ? { ...p, checkedIn: true } : p);
        const target = participants.find(p => p.id === playerId);
        await updateTournamentInDb(t.id, {
          participants,
          auditLog: [buildLogEntry(`Administrador validó Check-in de ${target?.user}.`), ...(t.auditLog || [])]
        });
      }
    );
  }
}

setInterval(() => {
  const t = getActiveTournament();
  if (!t || !t.startTimestamp) return;
  const now = Date.now();
  const timerEl = document.getElementById('checkin-timer');
  if (!timerEl) return;

  if (now >= t.startTimestamp - TEN_MINUTES_MS && now < t.startTimestamp + TEN_MINUTES_MS) {
    const target = now < t.startTimestamp ? t.startTimestamp : t.startTimestamp + TEN_MINUTES_MS;
    const remaining = Math.max(0, target - now);
    const mins = Math.floor(remaining / 60000);
    const secs = Math.floor((remaining % 60000) / 1000);
    timerEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
}, 1000);

document.addEventListener('DOMContentLoaded', async () => {
  // Escuchar cambios en tiempo real desde Firestore
  subscribeToTournaments((dbTournaments) => {
    tournaments = dbTournaments;
    if (!activeTournamentId && tournaments.length > 0) {
      activeTournamentId = tournaments[0].id;
    }
    renderApp();
  });

  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById(btn.dataset.close).classList.add('hidden');
    });
  });

  if (!isAdminPage) {
    const catalogs = await loadInitialCatalogs();
    buildTeamFormInputs(catalogs);

    const goHome = () => { currentView = 'list'; renderApp(); };
    document.getElementById('btn-home').addEventListener('click', goHome);
    document.getElementById('btn-back-list').addEventListener('click', goHome);

    document.getElementById('btn-open-register').addEventListener('click', () => {
      document.getElementById('register-modal').classList.remove('hidden');
    });

    document.getElementById('btn-mute-alarm').addEventListener('click', () => {
      alarmMuted = true;
      stopContinuousAlarm();
    });

    document.getElementById('btn-do-checkin').addEventListener('click', async () => {
      const t = getActiveTournament();
      const playerId = document.getElementById('checkin-player-select').value;
      const participants = (t.participants || []).map(p => p.id === playerId ? { ...p, checkedIn: true } : p);
      const target = participants.find(p => p.id === playerId);
      if (target) {
        stopContinuousAlarm();
        await updateTournamentInDb(t.id, {
          participants,
          auditLog: [buildLogEntry(`${target.user} confirmó su Check-in.`), ...(t.auditLog || [])]
        });
      }
    });

    const successModal = document.getElementById('registration-success-modal');
    const step1 = document.getElementById('notif-step-1');
    const step2 = document.getElementById('notif-step-2');

    const handleAcceptNotifications = async () => {
      if ('Notification' in window) await Notification.requestPermission();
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
      submitBtn.textContent = 'Guardando en la nube...';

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

      const updatedParticipants = [...(t.participants || []), newPlayer];

      await updateTournamentInDb(t.id, {
        participants: updatedParticipants,
        rounds: generateBracketRounds(updatedParticipants, false),
        auditLog: [buildLogEntry(`${newPlayer.user} se inscribió al torneo.`), ...(t.auditLog || [])]
      });

      document.getElementById('register-modal').classList.add('hidden');
      e.target.reset();
      submitBtn.disabled = false;
      submitBtn.textContent = 'Confirmar Inscripción';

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
    // Controlar acceso de Administrador
    const loginOverlay = document.getElementById('admin-login-overlay');
    watchAdminAuth((user) => {
      loginOverlay.classList.toggle('hidden', !!user);
    });

    document.getElementById('admin-login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = document.getElementById('admin-login-error');
      errEl.textContent = '';
      try {
        await loginAdmin(
          document.getElementById('admin-email').value,
          document.getElementById('admin-password').value
        );
      } catch (err) {
        errEl.textContent = `Error (${err.code}): Verifica tu correo, contraseña y dominios autorizados.`;
      }
    });

    document.getElementById('btn-logout-admin')?.addEventListener('click', () => logoutAdmin());

    const tzSelect = document.getElementById('new-t-timezone');
    tzSelect.innerHTML = TIMEZONES_LIST.map(tz => `<option value="${tz.offset}">${tz.label}</option>`).join('');

    document.getElementById('btn-open-create-tournament').addEventListener('click', () => {
      document.getElementById('create-tournament-modal').classList.remove('hidden');
    });

    document.getElementById('create-tournament-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const dateVal = document.getElementById('new-t-date').value;
      const timeVal = document.getElementById('new-t-time').value;
      const offsetVal = document.getElementById('new-t-timezone').value;
      const startTimestamp = new Date(`${dateVal}T${timeVal}:00${offsetVal}`).getTime();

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
        auditLog: [buildLogEntry('Torneo creado y publicado en la nube.')],
        rounds: []
      };

      await createTournamentInDb(newTournament);
      activeTournamentId = newTournament.id;
      document.getElementById('create-tournament-modal').classList.add('hidden');
      e.target.reset();
    });

    document.getElementById('admin-tournament-select').addEventListener('change', (e) => {
      activeTournamentId = e.target.value;
      renderApp();
    });

    document.getElementById('btn-delay-15m').addEventListener('click', async () => {
      const t = getActiveTournament();
      if (!t) return;
      await updateTournamentInDb(t.id, {
        startTimestamp: t.startTimestamp + 15 * 60 * 1000,
        checkinAutoProcessed: false,
        auditLog: [buildLogEntry('Administrador aplazó el inicio +15 minutos.'), ...(t.auditLog || [])]
      });
    });

    document.getElementById('btn-set-soon').addEventListener('click', async () => {
      const t = getActiveTournament();
      if (!t) return;
      await updateTournamentInDb(t.id, {
        startTimestamp: Date.now() + 9 * 60 * 1000,
        checkinAutoProcessed: false
      });
    });

    document.getElementById('btn-set-now').addEventListener('click', async () => {
      const t = getActiveTournament();
      if (!t) return;
      await updateTournamentInDb(t.id, {
        startTimestamp: Date.now(),
        checkinAutoProcessed: false
      });
    });

    document.getElementById('btn-start-tournament').addEventListener('click', async () => {
      const t = getActiveTournament();
      if (!t || (t.participants || []).length < 2) return alert('Necesitas al menos 2 jugadores.');
      await updateTournamentInDb(t.id, {
        status: 'active',
        rounds: generateBracketRounds(t.participants, true),
        auditLog: [buildLogEntry('Brackets randomizados y torneo iniciado.'), ...(t.auditLog || [])]
      });
    });

    document.getElementById('btn-export-ots').addEventListener('click', () => {
      const t = getActiveTournament();
      if (!t) return;
      const text = (t.participants || []).map(p => {
        const teamTxt = p.team.map(pk => `${pk.pokemon} @ ${pk.item || 'Sin objeto'} | ${pk.ability} | ${pk.moves.map(m => m.name).join(', ')}`).join('\n  ');
        return `=== ${p.user} (IGN: ${p.ign}) ===\n  ${teamTxt}`;
      }).join('\n\n');
      navigator.clipboard.writeText(text);
      alert('Equipos (Open Team Sheets) copiados al portapapeles.');
    });

    document.getElementById('btn-delete-tournament').addEventListener('click', async () => {
      const t = getActiveTournament();
      if (!t || !confirm(`¿Seguro que deseas eliminar permanentemente "${t.title}"?`)) return;
      await deleteTournamentInDb(t.id);
      activeTournamentId = null;
    });
  }
});