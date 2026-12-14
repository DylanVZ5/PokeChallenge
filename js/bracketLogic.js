/**
 * Algoritmo Fisher-Yates para mezclar participantes de forma imparcial
 */
export function shuffleParticipants(list) {
  const array = [...list];
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

/**
 * Calcula la potencia de 2 más cercana (ej. 5 jugadores -> bracket de 8)
 */
function getNextPowerOfTwo(n) {
  if (n <= 2) return 2;
  return Math.pow(2, Math.ceil(Math.log2(n)));
}

/**
 * Genera toda la estructura de rondas y partidos
 */
export function generateBracketRounds(participants, randomize = false) {
  if (participants.length === 0) return [];

  const players = randomize ? shuffleParticipants(participants) : [...participants];
  const bracketSize = getNextPowerOfTwo(players.length);
  const totalRounds = Math.log2(bracketSize);

  // Rellenamos con null (BYE / Espacio vacío) hasta completar potencia de 2
  while (players.length < bracketSize) {
    players.push(null);
  }

  const rounds = [];

  // Crear Ronda 1
  const round1Matches = [];
  for (let i = 0; i < bracketSize; i += 2) {
    const p1 = players[i];
    const p2 = players[i + 1];
    // Si p2 es null (BYE) y el torneo ya randomizó, p1 avanza automáticamente
    const autoWinner = randomize && p1 && !p2 ? p1 : null;

    round1Matches.push({
      id: `r0-m${i / 2}`,
      p1,
      p2,
      winner: autoWinner
    });
  }
  rounds.push(round1Matches);

  // Crear Rondas siguientes vacías
  for (let r = 1; r < totalRounds; r++) {
    const matchesCount = bracketSize / Math.pow(2, r + 1);
    const roundMatches = [];
    for (let m = 0; m < matchesCount; m++) {
      roundMatches.push({
        id: `r${r}-m${m}`,
        p1: null,
        p2: null,
        winner: null
      });
    }
    rounds.push(roundMatches);
  }

  // Si hubo pases automáticos (BYE) en Ronda 1, propagarlos a Ronda 2
  if (randomize) {
    round1Matches.forEach((match, idx) => {
      if (match.winner) {
        propagateWinner(rounds, 0, idx, match.winner);
      }
    });
  }

  return rounds;
}

/**
 * Avanza al ganador de un partido hacia el siguiente nodo del bracket
 */
export function propagateWinner(rounds, roundIndex, matchIndex, winnerPlayer) {
  const currentMatch = rounds[roundIndex][matchIndex];
  currentMatch.winner = winnerPlayer;

  // Si no es la final, mover al ganador a la siguiente ronda
  if (roundIndex + 1 < rounds.length) {
    const nextMatchIndex = Math.floor(matchIndex / 2);
    const isTopSlot = matchIndex % 2 === 0;
    const nextMatch = rounds[roundIndex + 1][nextMatchIndex];

    if (isTopSlot) {
      nextMatch.p1 = winnerPlayer;
    } else {
      nextMatch.p2 = winnerPlayer;
    }
    // Limpiar ganador previo si se corrige un resultado
    nextMatch.winner = null;
  }
}