function normalizeRounds(rounds) {
  if (!Array.isArray(rounds)) return [];
  return rounds.map(r => {
    if (Array.isArray(r)) return r.map(m => ({ ...m }));
    const arr = r?.items || r?.matches || [];
    return Array.isArray(arr) ? arr.map(m => ({ ...m })) : [];
  });
}

function recomputeFromRound1(rounds) {
  const round1 = rounds[0] || [];
  for (let r = 1; r < rounds.length; r++) {
    rounds[r] = rounds[r].map(() => ({ p1: null, p2: null, winner: null }));
  }

  round1.forEach((m, idx) => {
    if (m.p1 && !m.p2) m.winner = m.p1;
    else if (!m.p1 && m.p2) m.winner = m.p2;
    else if (!m.p1 && !m.p2) m.winner = null;

    if (m.winner && rounds[1]) {
      const targetMatchIdx = Math.floor(idx / 2);
      const targetSlot = idx % 2 === 0 ? 'p1' : 'p2';
      if (rounds[1][targetMatchIdx]) {
        rounds[1][targetMatchIdx][targetSlot] = m.winner;
      }
    }
  });
}

export function generateBracketRounds(participants = [], shuffle = true) {
  const list = [...participants];
  if (list.length === 0) return [];

  if (shuffle) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
  }

  let size = 2;
  while (size < list.length) size *= 2;

  const round1 = [];
  for (let i = 0; i < size / 2; i++) {
    const p1 = list[i * 2] || null;
    const p2 = list[i * 2 + 1] || null;
    const winner = (p1 && !p2) ? p1 : (!p1 && p2) ? p2 : null;
    round1.push({ p1, p2, winner });
  }

  const rounds = [round1];
  let prevRoundCount = round1.length;

  while (prevRoundCount > 1) {
    const nextCount = prevRoundCount / 2;
    rounds.push(
      Array.from({ length: nextCount }, () => ({ p1: null, p2: null, winner: null }))
    );
    prevRoundCount = nextCount;
  }

  recomputeFromRound1(rounds);
  return rounds;
}

export function swapRound1Slots(rawRounds, slotA, slotB) {
  const rounds = normalizeRounds(rawRounds);
  if (!rounds.length || !rounds[0].length) return rounds;

  const flatSlots = [];
  rounds[0].forEach(match => {
    flatSlots.push(match.p1 || null);
    flatSlots.push(match.p2 || null);
  });

  if (
    slotA < 0 || slotB < 0 ||
    slotA >= flatSlots.length || slotB >= flatSlots.length
  ) {
    return rounds;
  }

  const temp = flatSlots[slotA];
  flatSlots[slotA] = flatSlots[slotB];
  flatSlots[slotB] = temp;

  for (let i = 0; i < rounds[0].length; i++) {
    rounds[0][i] = {
      p1: flatSlots[i * 2] || null,
      p2: flatSlots[i * 2 + 1] || null,
      winner: null
    };
  }

  recomputeFromRound1(rounds);
  return rounds;
}

export function propagateWinner(rawRounds, roundIdx, matchIdx, winnerPlayer) {
  const rounds = normalizeRounds(rawRounds);
  if (!rounds[roundIdx] || !rounds[roundIdx][matchIdx]) {
    return rounds;
  }

  rounds[roundIdx][matchIdx].winner = winnerPlayer || null;

  const nextRoundIdx = roundIdx + 1;
  if (rounds[nextRoundIdx]) {
    const nextMatchIdx = Math.floor(matchIdx / 2);
    const slotKey = matchIdx % 2 === 0 ? 'p1' : 'p2';
    if (rounds[nextRoundIdx][nextMatchIdx]) {
      rounds[nextRoundIdx][nextMatchIdx][slotKey] = winnerPlayer || null;
      rounds[nextRoundIdx][nextMatchIdx].winner = null;
    }
  }

  return rounds;
}