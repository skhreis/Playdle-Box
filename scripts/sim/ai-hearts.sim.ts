import {
  cardPenaltyPoints,
  chooseAiPassCards,
  chooseSmartCard,
  createHeartsMatch,
  Difficulty,
  executePass,
  getLegalCards,
  heartsRankValue,
  HeartsState,
  playCard,
  resolveCompletedTrick,
  startNewHeartsRound,
} from '../../src/games/hearts/engine';
import { check, forSeeds, pct, Sim } from './lib';

const MAX_STEPS = 20000;

interface MatchResult {
  /** Seats with the lowest total (ties share the win). */
  winners: number[];
  totals: number[];
  rounds: number;
  moons: number;
}

function playMatch(seats: Difficulty[], target: 50 | 100, failures: string[], tag: string): MatchResult | null {
  let s: HeartsState = createHeartsMatch(target);
  let rounds = 0;
  let moons = 0;
  const fail = (m: string) => {
    failures.push(`${tag}: ${m}`);
    return null;
  };
  for (let step = 0; step < MAX_STEPS; step++) {
    if (s.phase !== 'round_end' && s.phase !== 'match_end') {
      const ids = [...s.hands.flat(), ...s.played.map((t) => t.card)].map((c) => c.id);
      if (ids.length !== 52 || new Set(ids).size !== 52) return fail(`card conservation broken (${ids.length})`);
    }
    if (s.phase === 'passing') {
      const mine = chooseAiPassCards(s.hands[0], seats[0]);
      if (mine.length !== 3 || new Set(mine).size !== 3) return fail('AI passed a bad set of cards');
      const before = s.hands.map((h) => h.length);
      s = executePass(s, mine, seats);
      if (s.phase !== 'playing') return fail('pass did not start play');
      check(failures, s.hands.every((h, i) => h.length === before[i]), `${tag}: hand sizes changed by passing`);
      continue;
    }
    if (s.phase === 'playing') {
      const p = s.currentPlayer;
      if (s.trickNumber === 1 && s.trick.length === 0) {
        check(failures, s.hands[p].some((c) => c.suit === 'clubs' && c.rank === 2), `${tag}: trick 1 not led by the 2♣ holder`);
      }
      const card = chooseSmartCard(s, p, seats[p]);
      if (!getLegalCards(s, p).some((c) => c.id === card.id)) return fail(`illegal card ${card.id}`);
      const next = playCard(s, p, card.id);
      if (next === s) return fail('playCard refused an AI card');
      s = next;
      continue;
    }
    if (s.phase === 'trick_end') {
      const lead = s.trick[0].card.suit;
      const best = s.trick
        .filter((t) => t.card.suit === lead)
        .reduce((a, b) => (heartsRankValue(b.card.rank) > heartsRankValue(a.card.rank) ? b : a));
      check(failures, best.player === s.lastTrickWinner, `${tag}: wrong trick winner`);
      const prevTotals = s.totalScores;
      const raw = s.roundPoints;
      const last = s.trickNumber === 13;
      s = resolveCompletedTrick(s);
      if (last) {
        rounds++;
        const rawSum = raw.reduce((a, b) => a + b, 0);
        check(failures, rawSum === 26, `${tag}: round took ${rawSum} points, expected 26`);
        const sum = s.roundPoints.reduce((a, b) => a + b, 0);
        if (s.shotTheMoonBy !== null) {
          moons++;
          check(failures, sum === 78 && s.roundPoints[s.shotTheMoonBy] === 0, `${tag}: moon scored wrong`);
        } else check(failures, sum === 26, `${tag}: round scored ${sum}`);
        check(
          failures,
          s.totalScores.every((t, i) => t === prevTotals[i] + s.roundPoints[i]),
          `${tag}: totals do not add up`
        );
        const ended = s.totalScores.some((t) => t >= target);
        check(failures, (s.phase === 'match_end') === ended, `${tag}: match end flag wrong`);
      }
      continue;
    }
    if (s.phase === 'round_end') {
      s = startNewHeartsRound(s.roundNumber + 1, s.totalScores, s.targetScore);
      continue;
    }
    // match_end
    const low = Math.min(...s.totalScores);
    return {
      winners: s.totalScores.map((t, i) => (t === low ? i : -1)).filter((i) => i >= 0),
      totals: s.totalScores,
      rounds,
      moons,
    };
  }
  return fail(`match did not end in ${MAX_STEPS} steps`);
}

/** Seats alternate A B A B (rotated); returns A's share of match wins. */
function matchup(a: Difficulty, b: Difficulty, games: number, failures: string[]) {
  let aWins = 0;
  let decided = 0;
  let aPts = 0;
  let bPts = 0;
  let rounds = 0;
  let moons = 0;
  forSeeds(games, failures, (seed) => {
    const seats = [0, 1, 2, 3].map((i) => ((i + seed) % 2 === 0 ? a : b));
    const r = playMatch(seats, 100, failures, `${a} vs ${b} seed ${seed}`);
    if (!r) return;
    decided++;
    for (const w of r.winners) if (seats[w] === a) aWins += 1 / r.winners.length;
    r.totals.forEach((t, i) => {
      if (seats[i] === a) aPts += t;
      else bPts += t;
    });
    rounds += r.rounds;
    moons += r.moons;
  });
  const rate = decided ? aWins / decided : 0;
  const per = (x: number) => (x / Math.max(1, rounds) / 2).toFixed(1);
  return {
    rate,
    line:
      `2 ${a} vs 2 ${b} seats: ${a} wins ${pct(aWins, decided)} of ${decided} matches to 100; ` +
      `points/seat/round ${per(aPts)} vs ${per(bPts)} (lower is better), ${moons} moons`,
  };
}

const sims: Sim[] = [
  {
    name: 'rules + invariants, all difficulties',
    run: () => {
      const failures: string[] = [];
      const diffs: Difficulty[] = ['easy', 'medium', 'hard'];
      forSeeds(200, failures, (seed) => {
        const seats = [0, 1, 2, 3].map((i) => diffs[(i + seed) % 3]);
        playMatch(seats, seed % 2 ? 100 : 50, failures, `seed ${seed}`);
      });
      // Penalty cards: 13 hearts + Q♠ = 26 points in a deck
      check(failures, cardPenaltyPoints({ id: 'spades-12', suit: 'spades', rank: 12 }) === 13, 'Q♠ is not 13 points');
      return { lines: ['200 full matches (to 50 / 100), mixed difficulties'], failures };
    },
  },
  {
    name: 'difficulty ladder',
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      const pairs: [Difficulty, Difficulty, number][] = [
        ['medium', 'easy', 0.7],
        ['hard', 'medium', 0.62],
        ['hard', 'easy', 0.85],
      ];
      for (const [a, b, min] of pairs) {
        const r = matchup(a, b, 500, failures);
        lines.push(r.line);
        check(failures, r.rate >= min, `${a} should beat ${b} in >= ${min * 100}% of matches (got ${(r.rate * 100).toFixed(1)}%)`);
      }
      return { lines, failures };
    },
  },
];
export default sims;
