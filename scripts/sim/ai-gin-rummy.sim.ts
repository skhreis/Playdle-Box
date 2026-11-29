import {
  aiDiscard,
  aiDraw,
  bestArrangement,
  cardValue,
  createGinMatch,
  Difficulty,
  GinState,
  nextHand,
} from '../../src/games/gin_rummy/engine';
import { check, forSeeds, pct, Sim } from './lib';

const MAX_STEPS = 20000;

interface MatchStats {
  winner: 0 | 1 | null;
  hands: number;
  draws: number;
  gins: [number, number];
  undercuts: [number, number];
  knocks: [number, number];
  points: [number, number];
}

function validMeld(cards: { suit: string; rank: number }[], kind: 'set' | 'run'): boolean {
  if (cards.length < 3) return false;
  if (kind === 'set') return cards.length <= 4 && cards.every((c) => c.rank === cards[0].rank);
  const sorted = [...cards].sort((a, b) => a.rank - b.rank);
  return sorted.every((c, i) => c.suit === sorted[0].suit && (i === 0 || c.rank === sorted[i - 1].rank + 1));
}

function playMatch(seats: [Difficulty, Difficulty], failures: string[], tag: string): MatchStats {
  const st: MatchStats = { winner: null, hands: 0, draws: 0, gins: [0, 0], undercuts: [0, 0], knocks: [0, 0], points: [0, 0] };
  let s: GinState = createGinMatch(100);
  const fail = (m: string) => {
    failures.push(`${tag}: ${m}`);
    return st;
  };
  for (let step = 0; step < MAX_STEPS; step++) {
    const ids = [...s.hands[0], ...s.hands[1], ...s.stock, ...s.discard].map((c) => c.id);
    if (ids.length !== 52 || new Set(ids).size !== 52) return fail(`card conservation broken (${ids.length})`);
    if (s.phase === 'match_end') {
      check(failures, Math.max(...s.scores) >= s.target, `${tag}: match ended below target`);
      st.winner = s.scores[0] >= s.target ? 0 : 1;
      return st;
    }
    if (s.phase === 'round_end') {
      s = nextHand(s);
      continue;
    }
    const p = s.current;
    const size = s.hands[p].length;
    if (s.phase === 'draw') {
      if (size !== 10) return fail(`player ${p} has ${size} cards before drawing`);
      const next = aiDraw(s, seats[p], p);
      if (next === s || next.phase !== 'discard') return fail('AI failed to draw');
      s = next;
      continue;
    }
    // discard phase
    if (size !== 11) return fail(`player ${p} has ${size} cards before discarding`);
    const prevScores = s.scores;
    const taken = s.takenFromDiscard;
    const next = aiDiscard(s, seats[p], p);
    if (next === s) return fail('AI failed to discard');
    const thrown = next.discard[next.discard.length - 1];
    check(failures, thrown.id !== taken, `${tag}: threw back the card just taken`);
    s = next;
    if (s.phase === 'round_end' || s.phase === 'match_end') {
      st.hands++;
      const sum = s.summary!;
      if (sum.knocker === null) {
        st.draws++;
        check(failures, s.scores[0] === prevScores[0] && s.scores[1] === prevScores[1], `${tag}: a drawn hand changed scores`);
        continue;
      }
      const k = sum.knocker;
      const d = k === 0 ? 1 : 0;
      st.knocks[k]++;
      // Knocker's hand must really be what the summary says
      const kArr = bestArrangement(s.hands[k]);
      check(failures, kArr.deadwoodValue === sum.knockerValue, `${tag}: knocker deadwood mismatch`);
      check(failures, sum.knockerValue <= 10, `${tag}: knocked with ${sum.knockerValue} deadwood`);
      check(failures, sum.knockerMelds.every((m) => validMeld(m.cards, m.kind)), `${tag}: invalid knocker meld`);
      check(failures, sum.defenderMelds.every((m) => validMeld(m.cards, m.kind)), `${tag}: invalid defender meld`);
      const defValue = sum.defenderDeadwood.reduce((a, c) => a + cardValue(c), 0);
      check(failures, defValue === sum.defenderValue, `${tag}: defender value mismatch`);
      if (sum.gin) check(failures, sum.layoffs.length === 0, `${tag}: layoffs on gin`);
      let winner: 0 | 1;
      let points: number;
      if (sum.gin) {
        st.gins[k]++;
        winner = k;
        points = sum.defenderValue + 25;
      } else if (sum.defenderValue <= sum.knockerValue) {
        st.undercuts[d]++;
        winner = d;
        points = sum.knockerValue - sum.defenderValue + 25;
      } else {
        winner = k;
        points = sum.defenderValue - sum.knockerValue;
      }
      check(failures, sum.winner === winner && sum.points === points, `${tag}: hand scored ${sum.points} to ${sum.winner}, expected ${points} to ${winner}`);
      check(failures, s.scores[winner] === prevScores[winner] + points, `${tag}: score total wrong`);
      st.points[winner] += points;
    }
  }
  return fail(`match did not end in ${MAX_STEPS} steps`);
}

function matchup(a: Difficulty, b: Difficulty, games: number, failures: string[]) {
  let aWins = 0;
  let decided = 0;
  const agg = { gins: [0, 0], undercuts: [0, 0], knocks: [0, 0], pts: [0, 0], hands: 0, draws: 0 };
  forSeeds(games, failures, (seed) => {
    const aSeat = seed % 2;
    const seats: [Difficulty, Difficulty] = aSeat === 0 ? [a, b] : [b, a];
    const r = playMatch(seats, failures, `${a} vs ${b} seed ${seed}`);
    if (r.winner === null) return;
    decided++;
    if (r.winner === aSeat) aWins++;
    for (const [i, seat] of [
      [0, aSeat],
      [1, 1 - aSeat],
    ]) {
      agg.gins[i] += r.gins[seat];
      agg.undercuts[i] += r.undercuts[seat];
      agg.knocks[i] += r.knocks[seat];
      agg.pts[i] += r.points[seat];
    }
    agg.hands += r.hands;
    agg.draws += r.draws;
  });
  const rate = decided ? aWins / decided : 0;
  return {
    rate,
    lines: [
      `${a} vs ${b}: ${a} wins ${pct(aWins, decided)} of ${decided} matches to 100; points/hand ` +
        `${(agg.pts[0] / Math.max(1, agg.hands)).toFixed(1)} vs ${(agg.pts[1] / Math.max(1, agg.hands)).toFixed(1)}`,
      `   knocks ${agg.knocks[0]} vs ${agg.knocks[1]}, gins ${agg.gins[0]} vs ${agg.gins[1]}, ` +
        `undercuts won ${agg.undercuts[0]} vs ${agg.undercuts[1]}, drawn hands ${agg.draws}/${agg.hands}`,
    ],
  };
}

const sims: Sim[] = [
  {
    name: 'rules + invariants, all difficulties',
    run: () => {
      const failures: string[] = [];
      const diffs: Difficulty[] = ['easy', 'medium', 'hard'];
      forSeeds(150, failures, (seed) => {
        playMatch([diffs[seed % 3], diffs[(seed + 1) % 3]], failures, `seed ${seed}`);
      });
      return { lines: ['150 full matches to 100, mixed difficulties'], failures };
    },
  },
  {
    name: 'difficulty ladder',
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      const pairs: [Difficulty, Difficulty, number][] = [
        ['medium', 'easy', 0.8],
        ['hard', 'medium', 0.55],
        ['hard', 'easy', 0.85],
      ];
      for (const [a, b, min] of pairs) {
        const r = matchup(a, b, 300, failures);
        lines.push(...r.lines);
        check(failures, r.rate >= min, `${a} should beat ${b} in >= ${min * 100}% of matches (got ${(r.rate * 100).toFixed(1)}%)`);
      }
      return { lines, failures };
    },
  },
];
export default sims;
