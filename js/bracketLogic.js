// Barajado aleatorio real (Algoritmo Fisher-Yates)
function shuffleArray(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function generateBracketRounds(participants, shouldRandomize = false) {
  if (!participants || participants.length === 0) return [];

  const list = shouldRandomize ? shuffleArray(participants) : [...participants];
  const totalPlayers = list.length;
  const bracketSize = Math.pow(2, Math.ceil(Math.log2(Math.max(2, totalPlayers))));
  const totalRounds = Math.log2(bracketSize);

  // Distribuir BYEs (pases directos) de forma equilibrada
  const seededSlots = new Array(bracketSize).fill(null);
  const numByes = bracketSize - totalPlayers;
  let playerIdx = 0;

  for (let matchIdx = 0; matchIdx < bracketSize / 2; matchIdx++) {
    seededSlots[matchIdx * 2] = list[playerIdx++] || null;
    if (matchIdx >= numByes) {
      seededSlots[matchIdx * 2 + 1] = list[playerIdx++] || null;
    }
  }

  const rounds = [];
  const round1 = [];
  for (let i = 0; i < bracketSize; i += 2) {
    const p1 = seededSlots[i];
    const p2 = seededSlots[i + 1];
    let winner = null;
    if (p1 && !p2) winner = p1;
    if (!p1 && p2) winner = p2;
    round1.push({ p1, p2, winner });
  }
  rounds.push(round1);

  for (let r = 1; r < totalRounds; r++) {
    const matchesInRound = bracketSize / Math.pow(2, r + 1);
    const roundMatches = [];
    for (let m = 0; m < matchesInRound; m++) {
      roundMatches.push({ p1: null, p2: null, winner: null });
    }
    rounds.push(roundMatches);
  }

  // Propagar pases directos (BYE) a Ronda 2
  round1.forEach((match, idx) => {
    if (match.winner && rounds[1]) {
      const nextMatchIdx = Math.floor(idx / 2);
      if (idx % 2 === 0) rounds[1][nextMatchIdx].p1 = match.winner;
      else rounds[1][nextMatchIdx].p2 = match.winner;
    }
  });

  return rounds;
}

// Intercambiar dos posiciones en Ronda 1 manualmente y recalcular pases directos
export function swapRound1Slots(rounds, flatIndexA, flatIndexB) {
  if (!rounds || !rounds[0]) return rounds;
  const slots = [];
  rounds[0].forEach(m => {
    slots.push(m.p1, m.p2);
  });

  if (flatIndexA < 0 || flatIndexB < 0 || flatIndexA >= slots.length || flatIndexB >= slots.length) {
    return rounds;
  }

  [slots[flatIndexA], slots[flatIndexB]] = [slots[flatIndexB], slots[flatIndexA]];

  const bracketSize = slots.length;
  const totalRounds = rounds.length;
  const rebuilt = [];

  const round1 = [];
  for (let i = 0; i < bracketSize; i += 2) {
    const p1 = slots[i];
    const p2 = slots[i + 1];
    let winner = null;
    if (p1 && !p2) winner = p1;
    if (!p1 && p2) winner = p2;
    round1.push({ p1, p2, winner });
  }
  rebuilt.push(round1);

  for (let r = 1; r < totalRounds; r++) {
    const matchesInRound = bracketSize / Math.pow(2, r + 1);
    const roundMatches = [];
    for (let m = 0; m < matchesInRound; m++) {
      roundMatches.push({ p1: null, p2: null, winner: null });
    }
    rebuilt.push(roundMatches);
  }

  round1.forEach((match, idx) => {
    if (match.winner && rebuilt[1]) {
      const nextMatchIdx = Math.floor(idx / 2);
      if (idx % 2 === 0) rebuilt[1][nextMatchIdx].p1 = match.winner;
      else rebuilt[1][nextMatchIdx].p2 = match.winner;
    }
  });

  return rebuilt;
}

export function propagateWinner(rounds, roundIdx, matchIdx, winner) {
  rounds[roundIdx][matchIdx].winner = winner;
  if (roundIdx + 1 < rounds.length) {
    const nextMatchIdx = Math.floor(matchIdx / 2);
    const isTopSlot = matchIdx % 2 === 0;
    if (isTopSlot) rounds[roundIdx + 1][nextMatchIdx].p1 = winner;
    else rounds[roundIdx + 1][nextMatchIdx].p2 = winner;
    rounds[roundIdx + 1][nextMatchIdx].winner = null;
  }
}