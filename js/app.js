import { TIMEZONES_LIST, formatLocalTournamentDate } from './mockData.js';
import { generateBracketRounds, propagateWinner, swapRound1Slots } from './bracketLogic.js';
import { renderTournamentsList, renderRegisteredPlayers, renderBracket, openTeamModal, buildTeamFormInputs, renderAdminPanels, showChampionCelebration } from './ui.js';
import { loadInitialCatalogs, fetchMoveInfoEs } from './pokeApi.js';
import {
  watchAuthUser, watchAdminUser, loginWithGoogle, registerWithEmail, loginWithEmail, loginAdmin, logoutUser, logoutAdmin,
  subscribeToTournaments, createTournamentInDb, updateTournamentInDb, deleteTournamentInDb,
  subscribeToTickets, createSupportTicket, sendTicketMessage, setTicketStatus,
  setTicketHiddenByAdmin, deleteSupportTicket, deleteTicketsByTournament
} from './firebaseService.js';

const isAdminPage = document.body.dataset.page === 'admin';
const TEN_MINUTES_MS = 10 * 60 * 1000;

let currentUser = null;
let tournaments = [];
let activeTournamentId = null;
let currentView = 'list';
let lastCelebratedChampionId = null;

// Registrar Service Worker para notificaciones nativas en PC y Móvil
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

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

function nowTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function buildLogEntry(message) {
  return { time: nowTime(), message };
}

function fileToCompressedDataUrl(file, maxWidth = 900, quality = 0.78) {
  return new Promise((resolve) => {
    if (!file) return resolve('');
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve('');
      img.src = e.target.result;
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

function getActiveTournament() {
  return tournaments.find(t => t.id === activeTournamentId) || tournaments[0] || null;
}

function getMyParticipantEntry(t) {
  if (!t || !currentUser) return null;
  return (t.participants || []).find(p => p.uid === currentUser.uid) || null;
}

function isUserEliminated(t) {
  if (!t || !currentUser) return false;
  return (t.eliminated || []).some(p => p.uid === currentUser.uid);
}

async function sendSystemNotification(tournamentId, tag, title, body) {
  const notifKey = `pokechallenge_notif_${tournamentId}_${tag}`;
  if (sessionStorage.getItem(notifKey)) return;

  if ('Notification' in window && Notification.permission === 'granted') {
    const options = {
      body,
      tag: notifKey,
      renotify: true,
      requireInteraction: true,
      icon: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png',
      vibrate: [250, 100, 250]
    };

    try {
      const reg = await navigator.serviceWorker?.ready;
      if (reg && reg.showNotification) {
        await reg.showNotification(title, options);
      } else {
        const notif = new Notification(title, options);
        notif.onclick = () => {
          window.focus();
          stopContinuousAlarm();
          notif.close();
        };
      }
      sessionStorage.setItem(notifKey, '1');
    } catch {}
  }
}

async function evaluateTournamentClock(t) {
  if (!t || !t.startTimestamp) return 'scheduled';
  const now = Date.now();
  const start = t.startTimestamp;
  const warningStart = start - TEN_MINUTES_MS;
  const checkinEnd = start + TEN_MINUTES_MS;
  const myEntry = getMyParticipantEntry(t);

  if (now < warningStart) {
    stopContinuousAlarm();
    return 'scheduled';
  }

  if (now >= warningStart && now < start) {
    if (!isAdminPage && myEntry && !myEntry.checkedIn) {
      sendSystemNotification(t.id, 'warn10', `${t.title} comienza en 10 min`, 'Entra a PokeChallenge y confirma tu Check-in.');
      startContinuousAlarm();
    } else {
      stopContinuousAlarm();
    }
    return 'warning_10m';
  }

  if (now >= start && now < checkinEnd) {
    if (!isAdminPage && myEntry && !myEntry.checkedIn) {
      sendSystemNotification(t.id, 'start10', `¡${t.title} ha comenzado!`, 'Tienes 10 minutos máximos para hacer Check-in antes de ser eliminado.');
      startContinuousAlarm();
    } else {
      stopContinuousAlarm();
    }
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
    
    
    if (!listSection || !detailSection) return;

    if (currentView === 'list') {
      listSection.classList.remove('hidden');
      detailSection.classList.add('hidden');
      btnBack?.classList.add('hidden');
      btnReg?.classList.add('hidden');
      banner?.classList.add('hidden');

      const gridEl = document.getElementById('tournaments-grid');
      if (tournaments.length === 0) {
        if (gridEl) {
          gridEl.innerHTML = '<p class="subtitle">No hay torneos activos publicados en este momento.</p>';
        }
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
    btnBack?.classList.remove('hidden');
    btnReg?.classList.remove('hidden');

    const myEntry = getMyParticipantEntry(t);
    const alreadyRegistered = !!myEntry;
    const isEliminated = isUserEliminated(t);

    if (btnReg) {
      if (isEliminated) {
        btnReg.textContent = 'Descalificado (DQ)';
        btnReg.disabled = true;
      } else if (alreadyRegistered) {
        if (t.status === 'open') {
          btnReg.textContent = 'Editar Equipo';
          btnReg.disabled = false;
        } else {
          btnReg.textContent = 'Ya estás inscrito';
          btnReg.disabled = true;
        }
      } else {
        btnReg.textContent = '+ Inscribirse';
        btnReg.disabled = t.status !== 'open';
      }
    }

    evaluateTournamentClock(t).then(phase => {
      if (btnReg && !alreadyRegistered && phase === 'closed') {
        btnReg.disabled = true;
      }

      if (banner) {
        if (alreadyRegistered && !myEntry.checkedIn && (phase === 'warning_10m' || phase === 'started_10m')) {
          banner.classList.remove('hidden');
          banner.classList.toggle('urgent', phase === 'started_10m');
          const alertTitle = document.getElementById('checkin-alert-title');
          if (alertTitle) {
            alertTitle.textContent = phase === 'warning_10m'
              ? `Aviso para ${myEntry.user}: El torneo comienza en menos de 10 minutos`
              : `¡Torneo iniciado, ${myEntry.user}! Tienes 10 minutos máximos para confirmar`;
          }
        } else {
          banner.classList.add('hidden');
        }
      }
    });

    const titleEl = document.getElementById('tournament-title');
    if (titleEl) titleEl.textContent = t.title;
    const descEl = document.getElementById('tournament-desc');
    if (descEl) descEl.textContent = t.description;
    const formatEl = document.getElementById('detail-format-pill');
    if (formatEl) formatEl.textContent = t.format;

    const dateEl = document.getElementById('detail-date');
    if (dateEl) dateEl.textContent = formatLocalTournamentDate(t.startTimestamp);
    const countEl = document.getElementById('participant-counter');
    if (countEl) countEl.textContent = (t.participants || []).length;
    const badgeEl = document.getElementById('detail-status-badge');
    if (badgeEl) {
      badgeEl.textContent = t.champion
        ? 'Torneo Finalizado'
        : (t.status === 'open' ? 'Inscripciones Abiertas' : 'Torneo en Curso');
    }

    if (t.champion && t.champion.id !== lastCelebratedChampionId) {
      lastCelebratedChampionId = t.champion.id;
      showChampionCelebration(t.champion);
    }

    renderRegisteredPlayers(t.participants || [], (player) => openTeamModal(player));
    renderBracket(t.rounds || [], false, t.status, (player) => openTeamModal(player), null, null, t.champion || null);
  } else {
    // Vista Admin
    const select = document.getElementById('admin-tournament-select');
    if (select) {
      select.innerHTML = tournaments.length
        ? tournaments.map(t => `<option value="${t.id}" ${t.id === activeTournamentId ? 'selected' : ''}>${t.title}</option>`).join('')
        : '<option value="">Sin torneos creados</option>';
    }

    const t = getActiveTournament();
    if (!t) {
      const selTitle = document.getElementById('admin-selected-title');
      if (selTitle) selTitle.textContent = 'Crea tu primer torneo';
      const brk = document.getElementById('bracket-container');
      if (brk) brk.innerHTML = '';
      return;
    }

    activeTournamentId = t.id;
    evaluateTournamentClock(t);

    const selTitle = document.getElementById('admin-selected-title');
    if (selTitle) selTitle.textContent = t.title;

    const statusBadge = document.getElementById('tournament-status-badge');
    if (statusBadge) {
      statusBadge.textContent = t.champion
        ? 'Torneo Finalizado'
        : (t.status === 'open' ? 'Inscripciones Abiertas' : 'Torneo en Curso');
    }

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
        const updatedRounds = propagateWinner(t.rounds, roundIdx, matchIdx, winner);
        const newLogs = [buildLogEntry(`${winner.user} avanzó de ronda.`), ...(t.auditLog || [])];
        const updates = { rounds: updatedRounds, auditLog: newLogs };

        if (roundIdx === updatedRounds.length - 1) {
          updates.champion = winner;
          newLogs.unshift(buildLogEntry(`${winner.user} se coronó campeón del torneo.`));
          showChampionCelebration(winner);
          await deleteTicketsByTournament(t.id);
        }
        await updateTournamentInDb(t.id, updates);
      },
      async (idxA, idxB) => {
        const reordered = swapRound1Slots(t.rounds, idxA, idxB);
        await updateTournamentInDb(t.id, {
          rounds: reordered,
          auditLog: [buildLogEntry('Administrador reordenó posiciones en Ronda 1.'), ...(t.auditLog || [])]
        });
      },
      t.champion || null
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
  if (!isAdminPage) {
    watchAuthUser((user) => {
      currentUser = user;
      const loginBtn = document.getElementById('btn-open-auth');
      const profilePill = document.getElementById('user-profile-pill');
      if (user) {
        loginBtn?.classList.add('hidden');
        profilePill?.classList.remove('hidden');
        const nameEl = document.getElementById('user-display-name');
        if (nameEl) nameEl.textContent = user.displayName || user.email;
      } else {
        loginBtn?.classList.remove('hidden');
        profilePill?.classList.add('hidden');
      }
      renderApp();
    });
  } else {
    watchAdminUser((adminUser) => {
      currentUser = adminUser;
      const loginOverlay = document.getElementById('admin-login-overlay');
      if (loginOverlay) loginOverlay.classList.toggle('hidden', !!adminUser);
      renderApp();
    });
  }

  subscribeToTournaments((dbTournaments) => {
    tournaments = dbTournaments;
    if (!activeTournamentId && tournaments.length > 0) {
      activeTournamentId = tournaments[0].id;
    }
    renderApp();
  });

  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      document.getElementById(btn.dataset.close)?.classList.add('hidden');
    });
  });

  // --- Lógica de Soporte y Chat en Vivo ---
  let allTickets = [];
  let activeTicketId = null;
  let supportSubView = 'list';
  let showingHiddenTickets = false;

  function getSavedLocalTicketIds() {
    try {
      return JSON.parse(localStorage.getItem('pokechallenge_ticket_ids') || '[]');
    } catch {
      return [];
    }
  }
  function saveLocalTicketId(id) {
    const ids = new Set(getSavedLocalTicketIds());
    ids.add(id);
    localStorage.setItem('pokechallenge_ticket_ids', JSON.stringify([...ids]));
  }
  function removeLocalTicketId(id) {
    const ids = getSavedLocalTicketIds().filter(x => x !== id);
    localStorage.setItem('pokechallenge_ticket_ids', JSON.stringify(ids));
  }

  function renderChatBubbles(containerEl, messages) {
    if (!containerEl) return;
    containerEl.innerHTML = '';
    (messages || []).forEach(m => {
      const bubble = document.createElement('div');
      bubble.className = `chat-bubble ${m.senderRole === 'admin' ? 'bubble-admin' : 'bubble-player'}`;

      const meta = document.createElement('div');
      meta.className = 'bubble-meta';
      meta.innerHTML = `<strong>${m.senderName}</strong> • ${m.time}`;

      const body = document.createElement('div');
      body.className = 'bubble-text';
      body.textContent = m.text;

      bubble.append(meta, body);
      containerEl.appendChild(bubble);
    });
    containerEl.scrollTop = containerEl.scrollHeight;
  }

  function renderPlayerSupportModal() {
    const listView = document.getElementById('my-tickets-list-view');
    const formView = document.getElementById('new-ticket-form');
    const chatView = document.getElementById('player-chat-view');
    const tabList = document.getElementById('tab-my-tickets');
    const tabNew = document.getElementById('tab-new-ticket');
    if (!listView || !formView || !chatView) return;

    tabList?.classList.toggle('active-tab', supportSubView === 'list' || supportSubView === 'chat');
    tabNew?.classList.toggle('active-tab', supportSubView === 'new');

    if (supportSubView === 'new') {
      listView.classList.add('hidden');
      formView.classList.remove('hidden');
      chatView.classList.add('hidden');
      return;
    }

    if (supportSubView === 'chat' && activeTicketId) {
      const myTicket = allTickets.find(t => t.id === activeTicketId);
      if (myTicket) {
        listView.classList.add('hidden');
        formView.classList.add('hidden');
        chatView.classList.remove('hidden');
        const subjEl = document.getElementById('player-chat-subject');
        if (subjEl) subjEl.textContent = myTicket.subject;
        const statusBadge = document.getElementById('player-chat-status');
        if (statusBadge) {
          statusBadge.textContent = myTicket.status === 'open' ? 'Abierto' : 'Cerrado';
          statusBadge.className = `badge ${myTicket.status === 'open' ? 'badge-open' : 'badge-active'}`;
        }
        renderChatBubbles(document.getElementById('player-chat-messages'), myTicket.messages);
        const chatInp = document.getElementById('player-chat-input');
        if (chatInp) chatInp.disabled = myTicket.status !== 'open';
        return;
      }
    }

    supportSubView = 'list';
    listView.classList.remove('hidden');
    formView.classList.add('hidden');
    chatView.classList.add('hidden');

    const localIds = getSavedLocalTicketIds();
    const myTickets = allTickets.filter(tk =>
      (currentUser && tk.uid === currentUser.uid) || localIds.includes(tk.id)
    );

    const container = document.getElementById('user-tickets-container');
    if (!container) return;
    container.innerHTML = '';

    if (myTickets.length === 0) {
      container.innerHTML = `
        <div class="empty-tickets-box">
          <p class="subtitle" style="margin: 0;">No hay tickets activos en tu cuenta.</p>
        </div>
      `;
      return;
    }

    myTickets.forEach(tk => {
      const item = document.createElement('div');
      item.className = 'ticket-item';
      item.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem;">
          <strong>${tk.subject}</strong>
          <div style="display:flex; align-items:center; gap:0.4rem;">
            <span class="badge ${tk.status === 'open' ? 'badge-open' : 'badge-active'}">
              ${tk.status === 'open' ? 'Abierto' : 'Cerrado'}
            </span>
            <button class="btn btn-danger btn-sm btn-del-tk" title="Eliminar ticket">✕</button>
          </div>
        </div>
        <div class="subtitle" style="font-size:0.78rem; margin-top:0.25rem;">
          Usuario: ${tk.user} • ${(tk.messages || []).length} mensajes
        </div>
      `;
      item.querySelector('.btn-del-tk').onclick = async (e) => {
        e.stopPropagation();
        if (!confirm('¿Eliminar este ticket permanentemente?')) return;
        removeLocalTicketId(tk.id);
        await deleteSupportTicket(tk.id);
      };
      item.onclick = () => {
        activeTicketId = tk.id;
        supportSubView = 'chat';
        renderPlayerSupportModal();
      };
      container.appendChild(item);
    });
  }

  function renderAdminTicketsSidebar() {
    const openCount = allTickets.filter(t => t.status === 'open' && !t.hiddenByAdmin).length;
    const hiddenCount = allTickets.filter(t => !!t.hiddenByAdmin).length;

    const badge = document.getElementById('open-tickets-badge');
    if (badge) badge.textContent = `${openCount} Abiertos`;

    const toggleBtn = document.getElementById('btn-toggle-hidden-tickets');
    if (toggleBtn) {
      toggleBtn.textContent = showingHiddenTickets
        ? '← Volver a Visibles'
        : `Ver Ocultos (${hiddenCount})`;
      toggleBtn.classList.toggle('active-tab', showingHiddenTickets);
    }

    const filtered = allTickets.filter(t =>
      showingHiddenTickets ? !!t.hiddenByAdmin : !t.hiddenByAdmin
    );

    const listEl = document.getElementById('admin-tickets-list');
    if (!listEl) return;

    listEl.innerHTML = filtered.length === 0
      ? `<span class="subtitle">${showingHiddenTickets ? 'No hay tickets ocultos.' : 'No hay reclamos visibles.'}</span>`
      : filtered.map(tk => `
          <div class="ticket-item ${tk.id === activeTicketId ? 'active' : ''}" data-ticket-id="${tk.id}">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <strong>${tk.user}</strong>
              <span class="badge ${tk.status === 'open' ? 'badge-open' : ''}">${tk.status === 'open' ? 'Abierto' : 'Cerrado'}</span>
            </div>
            <div class="subtitle" style="font-size:0.78rem;">${tk.subject}</div>
          </div>
        `).join('');

    listEl.querySelectorAll('.ticket-item').forEach(el => {
      el.onclick = () => {
        activeTicketId = el.dataset.ticketId;
        renderAdminTicketsSidebar();
        renderAdminActiveTicket();
      };
    });
  }

  function renderAdminActiveTicket() {
    const emptyEl = document.getElementById('admin-chat-empty');
    const activeEl = document.getElementById('admin-chat-active');
    if (!emptyEl || !activeEl) return;

    const tk = allTickets.find(x => x.id === activeTicketId);
    if (!tk) {
      emptyEl.classList.remove('hidden');
      activeEl.classList.add('hidden');
      return;
    }

    emptyEl.classList.add('hidden');
    activeEl.classList.remove('hidden');
    const titleEl = document.getElementById('admin-chat-header-title');
    if (titleEl) titleEl.textContent = tk.user;
    const subEl = document.getElementById('admin-chat-header-sub');
    if (subEl) subEl.textContent = tk.subject;

    const closeBtn = document.getElementById('btn-admin-close-ticket');
    const reopenBtn = document.getElementById('btn-admin-reopen-ticket');
    const hideBtn = document.getElementById('btn-admin-hide-ticket');

    if (tk.status === 'open') {
      closeBtn?.classList.remove('hidden');
      reopenBtn?.classList.add('hidden');
      hideBtn?.classList.add('hidden');
    } else {
      closeBtn?.classList.add('hidden');
      reopenBtn?.classList.remove('hidden');
      hideBtn?.classList.remove('hidden');
      if (hideBtn) hideBtn.textContent = tk.hiddenByAdmin ? 'Mostrar en lista' : 'Ocultar Ticket';
    }

    const adminInp = document.getElementById('admin-chat-input');
    if (adminInp) adminInp.disabled = tk.status !== 'open';
    renderChatBubbles(document.getElementById('admin-chat-messages'), tk.messages);
  }

  subscribeToTickets((tickets) => {
    allTickets = tickets;
    if (!isAdminPage) {
      renderPlayerSupportModal();
    } else {
      renderAdminTicketsSidebar();
      renderAdminActiveTicket();
    }
  });

  // =========================================================================
  // EVENTOS DE LA PÁGINA PÚBLICA (index.html)
  // =========================================================================
  if (!isAdminPage) {
    const catalogs = await loadInitialCatalogs();
    buildTeamFormInputs(catalogs);

    let pendingRegisterAfterAuth = false;
    const authModal = document.getElementById('auth-modal');
    const loginFormEl = document.getElementById('user-login-form');
    const signupFormEl = document.getElementById('user-register-form');
    const tabAuthLogin = document.getElementById('tab-auth-login');
    const tabAuthRegister = document.getElementById('tab-auth-register');

    function setAuthTab(mode) {
      const isLogin = mode === 'login';
      const titleEl = document.getElementById('auth-modal-title');
      if (titleEl) titleEl.textContent = isLogin ? 'Iniciar Sesión' : 'Crear Cuenta';
      tabAuthLogin?.classList.toggle('active-tab', isLogin);
      tabAuthRegister?.classList.toggle('active-tab', !isLogin);
      loginFormEl?.classList.toggle('hidden', !isLogin);
      signupFormEl?.classList.toggle('hidden', isLogin);
      const err1 = document.getElementById('user-auth-error');
      const err2 = document.getElementById('user-signup-error');
      if (err1) err1.textContent = '';
      if (err2) err2.textContent = '';
    }

    function onUserAuthenticatedSuccess() {
      authModal?.classList.add('hidden');
      if (pendingRegisterAfterAuth) {
        pendingRegisterAfterAuth = false;
        const t = getActiveTournament();
        if (t && !getMyParticipantEntry(t)) {
          const regUserInp = document.getElementById('reg-user');
          if (regUserInp && !regUserInp.value && currentUser?.displayName) {
            regUserInp.value = currentUser.displayName;
          }
          document.getElementById('register-modal')?.classList.remove('hidden');
        }
      }
    }

    document.getElementById('btn-open-auth')?.addEventListener('click', () => {
      pendingRegisterAfterAuth = false;
      setAuthTab('login');
      authModal?.classList.remove('hidden');
    });

    tabAuthLogin?.addEventListener('click', () => setAuthTab('login'));
    tabAuthRegister?.addEventListener('click', () => setAuthTab('register'));

    loginFormEl?.addEventListener('submit', async () => {
      const errEl = document.getElementById('user-auth-error');
      if (errEl) errEl.textContent = '';
      try {
        await loginWithEmail(
          document.getElementById('login-email').value.trim(),
          document.getElementById('login-password').value
        );
        loginFormEl.reset();
        onUserAuthenticatedSuccess();
      } catch (err) {
        if (errEl) {
          errEl.textContent = err.code === 'auth/admin-email-restricted'
            ? 'La cuenta de administración solo puede utilizarse en el panel de admin.'
            : `No se pudo iniciar sesión (${err.code}).`;
        }
      }
    });

    signupFormEl?.addEventListener('submit', async () => {
      const errEl = document.getElementById('user-signup-error');
      if (errEl) errEl.textContent = '';
      try {
        const nameVal = document.getElementById('signup-name').value.trim();
        await registerWithEmail(
          nameVal,
          document.getElementById('signup-email').value.trim(),
          document.getElementById('signup-password').value
        );
        const dispEl = document.getElementById('user-display-name');
        if (dispEl) dispEl.textContent = nameVal;
        signupFormEl.reset();
        onUserAuthenticatedSuccess();
      } catch (err) {
        if (errEl) {
          if (err.code === 'auth/admin-email-restricted') {
            errEl.textContent = 'Este correo está reservado para administración.';
          } else if (err.code === 'auth/email-already-in-use') {
            errEl.textContent = 'Ese correo ya está registrado. Inicia sesión en la otra pestaña.';
          } else {
            errEl.textContent = `Error al crear cuenta (${err.code}).`;
          }
        }
      }
    });

    document.getElementById('btn-google-login')?.addEventListener('click', async () => {
      try {
        await loginWithGoogle();
        onUserAuthenticatedSuccess();
      } catch (err) {
        alert(
          err.code === 'auth/admin-email-restricted'
            ? 'La cuenta de administración solo puede utilizarse en el panel de admin.'
            : `No se pudo iniciar sesión con Google (${err.code}).`
        );
      }
    });

    document.getElementById('btn-user-logout')?.addEventListener('click', () => logoutUser());

    const goHome = () => { currentView = 'list'; renderApp(); };
    document.getElementById('btn-home')?.addEventListener('click', goHome);
    document.getElementById('btn-back-list')?.addEventListener('click', goHome);

    document.getElementById('btn-open-support')?.addEventListener('click', () => {
      document.getElementById('register-modal')?.classList.add('hidden');
      supportSubView = 'list';
      renderPlayerSupportModal();
      document.getElementById('support-modal')?.classList.remove('hidden');
      const tkUserInp = document.getElementById('ticket-user');
      if (tkUserInp && currentUser && !tkUserInp.value) {
        tkUserInp.value = currentUser.displayName || '';
      }
    });

    document.getElementById('tab-my-tickets')?.addEventListener('click', () => {
      supportSubView = 'list';
      renderPlayerSupportModal();
    });

    document.getElementById('tab-new-ticket')?.addEventListener('click', () => {
      supportSubView = 'new';
      const tkUserInp = document.getElementById('ticket-user');
      if (tkUserInp && currentUser && !tkUserInp.value) {
        tkUserInp.value = currentUser.displayName || '';
      }
      renderPlayerSupportModal();
    });

    document.getElementById('btn-back-to-tickets')?.addEventListener('click', () => {
      supportSubView = 'list';
      renderPlayerSupportModal();
    });

    document.getElementById('btn-open-register')?.addEventListener('click', () => {
      if (!currentUser) {
        pendingRegisterAfterAuth = true;
        setAuthTab('register');
        authModal?.classList.remove('hidden');
        return;
      }
      const t = getActiveTournament();
      if (isUserEliminated(t)) {
        return alert('No puedes inscribirte porque fuiste descalificado (DQ) de este torneo.');
      }
      const myEntry = getMyParticipantEntry(t);
      if (myEntry && t.status !== 'open') {
        return alert('El torneo ya comenzó y no puedes editar tu equipo.');
      }

      document.getElementById('support-modal')?.classList.add('hidden');
      const regUserInp = document.getElementById('reg-user');
      const regIgnInp = document.getElementById('reg-ign');
      const regAvatarInp = document.getElementById('reg-avatar');
      const submitBtn = document.querySelector('#register-form button[type="submit"]');

      if (myEntry) {
        if (regUserInp) regUserInp.value = myEntry.user || '';
        if (regIgnInp) regIgnInp.value = myEntry.ign || '';
        if (regAvatarInp && myEntry.avatar) regAvatarInp.value = myEntry.avatar;
        if (submitBtn) submitBtn.textContent = 'Guardar Cambios';
      } else {
        if (regUserInp && !regUserInp.value && currentUser.displayName) {
          regUserInp.value = currentUser.displayName;
        }
        if (submitBtn) submitBtn.textContent = 'Confirmar Inscripción';
      }

      document.getElementById('register-modal')?.classList.remove('hidden');
    });

    document.getElementById('btn-mute-alarm')?.addEventListener('click', () => {
      alarmMuted = true;
      stopContinuousAlarm();
    });

    document.getElementById('btn-do-checkin')?.addEventListener('click', async () => {
      const t = getActiveTournament();
      const myEntry = getMyParticipantEntry(t);
      if (!myEntry) return;

      const participants = (t.participants || []).map(p =>
        p.uid === currentUser.uid ? { ...p, checkedIn: true } : p
      );
      stopContinuousAlarm();
      await updateTournamentInDb(t.id, {
        participants,
        auditLog: [buildLogEntry(`${myEntry.user} confirmó su Check-in.`), ...(t.auditLog || [])]
      });
    });

    document.getElementById('new-ticket-form')?.addEventListener('submit', async () => {
      const user = document.getElementById('ticket-user').value.trim();
      const subject = document.getElementById('ticket-subject').value;
      const msg = document.getElementById('ticket-initial-msg').value.trim();
      if (!user || !msg) return;

      const currentT = getActiveTournament();
      const ticketId = `tk-${Date.now()}`;
      await createSupportTicket({
        id: ticketId,
        tournamentId: currentT ? currentT.id : null,
        uid: currentUser ? currentUser.uid : null,
        user,
        subject,
        messages: [{
          id: `msg-${Date.now()}`,
          senderRole: 'player',
          senderName: user,
          text: msg,
          time: nowTime()
        }]
      });
      saveLocalTicketId(ticketId);
      activeTicketId = ticketId;
      supportSubView = 'chat';
      document.getElementById('new-ticket-form')?.reset();
      renderPlayerSupportModal();
    });

    document.getElementById('player-chat-reply-form')?.addEventListener('submit', async () => {
      const input = document.getElementById('player-chat-input');
      const tk = allTickets.find(x => x.id === activeTicketId);
      if (!tk || !input || !input.value.trim()) return;
      const text = input.value.trim();
      input.value = '';
      await sendTicketMessage(tk.id, 'player', tk.user, text);
    });

    document.getElementById('btn-delete-my-ticket')?.addEventListener('click', async () => {
      if (!activeTicketId) return;
      if (!confirm('¿Seguro que deseas eliminar este ticket?')) return;
      const idToDel = activeTicketId;
      activeTicketId = null;
      removeLocalTicketId(idToDel);
      supportSubView = 'list';
      await deleteSupportTicket(idToDel);
      renderPlayerSupportModal();
    });

    const successModal = document.getElementById('registration-success-modal');
    const step1 = document.getElementById('notif-step-1');
    const step2 = document.getElementById('notif-step-2');

    const handleAcceptNotifications = async () => {
      if ('Notification' in window) await Notification.requestPermission();
      successModal?.classList.add('hidden');
    };

    document.getElementById('btn-notif-yes')?.addEventListener('click', handleAcceptNotifications);
    document.getElementById('btn-notif-reconsider')?.addEventListener('click', handleAcceptNotifications);
    document.getElementById('btn-notif-no')?.addEventListener('click', () => {
      step1?.classList.add('hidden');
      step2?.classList.remove('hidden');
    });
    document.getElementById('btn-notif-confirm-deny')?.addEventListener('click', () => {
      successModal?.classList.add('hidden');
    });

    document.getElementById('register-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!currentUser) return alert('Debes iniciar sesión para inscribirte.');

      const t = getActiveTournament();
      if (isUserEliminated(t)) {
        return alert('No puedes inscribirte porque fuiste descalificado (DQ) de este torneo.');
      }
      const existingEntry = getMyParticipantEntry(t);
      if (existingEntry && t.status !== 'open') {
        return alert('El torneo ya comenzó y no puedes editar tu equipo.');
      }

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

      const userVal = document.getElementById('reg-user').value;
      const ignVal = document.getElementById('reg-ign').value;

      const newPlayer = {
        id: existingEntry ? existingEntry.id : `p-${Date.now()}`,
        uid: currentUser.uid,
        user: userVal,
        ign: ignVal,
        avatar: document.getElementById('reg-avatar').value,
        checkedIn: existingEntry ? existingEntry.checkedIn : false,
        team
      };

      const updatedParticipants = existingEntry
        ? (t.participants || []).map(p => p.uid === currentUser.uid ? newPlayer : p)
        : [...(t.participants || []), newPlayer];

      const logMsg = existingEntry
        ? `${newPlayer.user} actualizó su equipo registrado.`
        : `${newPlayer.user} se inscribió al torneo.`;

      await updateTournamentInDb(t.id, {
        participants: updatedParticipants,
        rounds: generateBracketRounds(updatedParticipants, false),
        auditLog: [buildLogEntry(logMsg), ...(t.auditLog || [])]
      });

      document.getElementById('register-modal')?.classList.add('hidden');
      e.target.reset();
      submitBtn.disabled = false;
      submitBtn.textContent = 'Confirmar Inscripción';

      const summaryBox = document.getElementById('reg-summary-box');
      if (summaryBox) {
        summaryBox.innerHTML = `
          <div><strong>Torneo:</strong> ${t.title}</div>
          <div><strong>Entrenador:</strong> ${userVal} (IGN: ${ignVal})</div>
          <div><strong>Equipo:</strong> ${team.map(p => p.pokemon).join(' • ')}</div>
        `;
      }
      step1?.classList.remove('hidden');
      step2?.classList.add('hidden');
      successModal?.classList.remove('hidden');
    });
  }

  // =========================================================================
  // EVENTOS DEL PANEL DE ADMINISTRACIÓN (admin.html)
  // =========================================================================
  if (isAdminPage) {
    document.getElementById('admin-login-form')?.addEventListener('submit', async () => {
      const errEl = document.getElementById('admin-login-error');
      if (errEl) errEl.textContent = '';
      try {
        await loginAdmin(
          document.getElementById('admin-email').value,
          document.getElementById('admin-password').value
        );
      } catch (err) {
        if (errEl) {
          errEl.textContent = err.code === 'auth/not-admin-account'
            ? 'Acceso denegado: solo se permite la cuenta de administración.'
            : `Error (${err.code}): Verifica tu correo y contraseña.`;
        }
      }
    });

    document.getElementById('btn-logout-admin')?.addEventListener('click', () => logoutAdmin());

    const tzOptions = TIMEZONES_LIST.map(tz => `<option value="${tz.offset}">${tz.label}</option>`).join('');
    const newTzEl = document.getElementById('new-t-timezone');
    const editTzEl = document.getElementById('edit-t-timezone');
    if (newTzEl) newTzEl.innerHTML = tzOptions;
    if (editTzEl) editTzEl.innerHTML = tzOptions;

    function fillDateTimeInputsFromTimestamp(timestampMs, offsetStr, dateInputId, timeInputId, tzSelectId) {
      const tzSelect = document.getElementById(tzSelectId);
      if (tzSelect && [...tzSelect.options].some(opt => opt.value === offsetStr)) {
        tzSelect.value = offsetStr;
      }

      const sign = offsetStr.startsWith('-') ? -1 : 1;
      const [offH, offM] = offsetStr.slice(1).split(':').map(Number);
      const totalOffsetMs = sign * (offH * 60 + offM) * 60 * 1000;
      const shiftedDate = new Date(timestampMs + totalOffsetMs);

      const yyyy = shiftedDate.getUTCFullYear();
      const mm = String(shiftedDate.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(shiftedDate.getUTCDate()).padStart(2, '0');
      const hh = String(shiftedDate.getUTCHours()).padStart(2, '0');
      const min = String(shiftedDate.getUTCMinutes()).padStart(2, '0');

      const dInp = document.getElementById(dateInputId);
      const tInp = document.getElementById(timeInputId);
      if (dInp) dInp.value = `${yyyy}-${mm}-${dd}`;
      if (tInp) tInp.value = `${hh}:${min}`;
    }

    function getLocalOffsetString() {
      const offsetMins = -new Date().getTimezoneOffset();
      const sign = offsetMins >= 0 ? '+' : '-';
      const absH = String(Math.floor(Math.abs(offsetMins) / 60)).padStart(2, '0');
      const absM = String(Math.abs(offsetMins) % 60).padStart(2, '0');
      return `${sign}${absH}:${absM}`;
    }

    document.getElementById('btn-open-create-tournament')?.addEventListener('click', () => {
      fillDateTimeInputsFromTimestamp(Date.now(), getLocalOffsetString(), 'new-t-date', 'new-t-time', 'new-t-timezone');
      document.getElementById('create-tournament-modal')?.classList.remove('hidden');
    });

    document.getElementById('create-tournament-form')?.addEventListener('submit', async (e) => {
      const dateVal = document.getElementById('new-t-date').value;
      const timeVal = document.getElementById('new-t-time').value;
      const offsetVal = document.getElementById('new-t-timezone').value;
      const startTimestamp = new Date(`${dateVal}T${timeVal}:00${offsetVal}`).getTime();

      const fileInput = document.getElementById('new-t-banner-file');
      const selectedFile = fileInput?.files?.[0] || null;
      const bannerUrl = selectedFile ? await fileToCompressedDataUrl(selectedFile) : '';

      const newTournament = {
        id: `t-${Date.now()}`,
        title: document.getElementById('new-t-title').value,
        description: document.getElementById('new-t-desc').value,
        format: document.getElementById('new-t-format').value,
        bannerUrl,
        startTimestamp,
        timezoneOffset: offsetVal,
        status: 'open',
        checkinAutoProcessed: false,
        participants: [],
        eliminated: [],
        auditLog: [buildLogEntry('Torneo creado y publicado en la nube.')],
        rounds: []
      };

      await createTournamentInDb(newTournament);
      activeTournamentId = newTournament.id;
      document.getElementById('create-tournament-modal')?.classList.add('hidden');
      e.target.reset();
    });

    document.getElementById('btn-open-edit-time')?.addEventListener('click', () => {
      const t = getActiveTournament();
      if (!t) return;
      const tournamentOffset = t.timezoneOffset || getLocalOffsetString();
      fillDateTimeInputsFromTimestamp(t.startTimestamp, tournamentOffset, 'edit-t-date', 'edit-t-time', 'edit-t-timezone');
      document.getElementById('edit-time-modal')?.classList.remove('hidden');
    });

    document.getElementById('edit-time-form')?.addEventListener('submit', async (e) => {
      const t = getActiveTournament();
      if (!t) return;
      const dateVal = document.getElementById('edit-t-date').value;
      const timeVal = document.getElementById('edit-t-time').value;
      const offsetVal = document.getElementById('edit-t-timezone').value;
      const newTimestamp = new Date(`${dateVal}T${timeVal}:00${offsetVal}`).getTime();

      await updateTournamentInDb(t.id, {
        startTimestamp: newTimestamp,
        timezoneOffset: offsetVal,
        checkinAutoProcessed: false,
        auditLog: [buildLogEntry('Administrador modificó el horario de inicio.'), ...(t.auditLog || [])]
      });
      document.getElementById('edit-time-modal')?.classList.add('hidden');
      e.target.reset();
    });

    document.getElementById('admin-tournament-select')?.addEventListener('change', (e) => {
      activeTournamentId = e.target.value;
      renderApp();
    });

    document.getElementById('btn-start-tournament')?.addEventListener('click', async () => {
      const t = getActiveTournament();
      if (!t || (t.participants || []).length < 2) return alert('Necesitas al menos 2 jugadores.');
      await updateTournamentInDb(t.id, {
        status: 'active',
        rounds: generateBracketRounds(t.participants, true),
        auditLog: [buildLogEntry('Torneo iniciado y llaves generadas aleatoriamente.'), ...(t.auditLog || [])]
      });
    });

    document.getElementById('btn-delete-tournament')?.addEventListener('click', async () => {
      const t = getActiveTournament();
      if (!t || !confirm(`¿Seguro que deseas eliminar permanentemente "${t.title}"?`)) return;
      await deleteTicketsByTournament(t.id);
      await deleteTournamentInDb(t.id);
      activeTournamentId = null;
    });

    document.getElementById('btn-toggle-hidden-tickets')?.addEventListener('click', () => {
      showingHiddenTickets = !showingHiddenTickets;
      activeTicketId = null;
      renderAdminTicketsSidebar();
      renderAdminActiveTicket();
    });

    document.getElementById('admin-chat-reply-form')?.addEventListener('submit', async () => {
      const input = document.getElementById('admin-chat-input');
      if (!activeTicketId || !input || !input.value.trim()) return;
      const text = input.value.trim();
      input.value = '';
      await sendTicketMessage(activeTicketId, 'admin', 'Administrador', text);
    });

    document.getElementById('btn-admin-close-ticket')?.addEventListener('click', async () => {
      if (!activeTicketId) return;
      await setTicketStatus(activeTicketId, 'closed');
    });

    document.getElementById('btn-admin-reopen-ticket')?.addEventListener('click', async () => {
      if (!activeTicketId) return;
      await setTicketStatus(activeTicketId, 'open');
    });

    document.getElementById('btn-admin-hide-ticket')?.addEventListener('click', async () => {
      const tk = allTickets.find(x => x.id === activeTicketId);
      if (!tk) return;
      const nextHidden = !tk.hiddenByAdmin;
      await setTicketHiddenByAdmin(tk.id, nextHidden);
      activeTicketId = null;
    });
  }
});