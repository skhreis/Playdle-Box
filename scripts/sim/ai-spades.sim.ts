import {
  aiBid,
  aiChooseCard,
  createSpadesMatch,
  currentWinner,
  Difficulty,
  legalCards,
  nextRound,
  placeBid,
  playCard,
  resolveTrick,
  SpadesState,
  teamOf,
} from '../../src/games/spades/engine';
import { check, forSeeds, pct, Sim } from './lib';

const MAX_STEPS = 20000;

interface MatchStats {
  winner: 0 | 1 | null;
  rounds: number;
  /** Points scored per team over the match. */
  points: [number, number];
  /** Sum of |tricks - bid| per team (non-nil contracts) and contract count. */
  bidError: [number, number];
  contracts: [number, number];
  made: [number, number];
  nils: [number, number];
  nilsMade: [number, number];
}

function cardsInPlay(s: SpadesState): string[] {
  // Cards still in hands plus those played this round must be the whole deck.
  return [...s.hands.flat(), ...s.played].map((c) => c.id);
}

/** Plays a full match; `teams[t]` is the difficulty of both seats of team t. */
function playMatch(teams: [Difficulty, Difficulty], target: number, failures: string[], tag: string): MatchStats {
  const stats: MatchStats = {
    winner: null,
    rounds: 0,
    points: [0, 0],
    bidError: [0, 0],
    contracts: [0, 0],
    made: [0, 0],
    nils: [0, 0],
    nilsMade: [0, 0],
  };
  let s = createSpadesMatch(target);
  const fail = (m: string) => {
    failures.push(`${tag}: ${m}`);
  };
  for (let step = 0; step < MAX_STEPS; step++) {
    if (s.phase === 'match_end') {
      stats.winner = s.winnerTeam;
      check(failures, s.winnerTeam !== null, `${tag}: match ended without a winner`);
      return stats;
    }
    const ids = cardsInPlay(s);
    if (s.phase !== 'round_end' && (ids.length !== 52 || new Set(ids).size !== 52)) {
      fail(`card conservation broken (${ids.length} / ${new Set(ids).size})`);
      return stats;
    }
    const diff = teams[teamOf(s.current)];
    if (s.phase === 'bidding') {
      const bid = aiBid(s, s.current, diff);
      if (!Number.isInteger(bid) || bid < 0 || bid > 13) return fail(`bad bid ${bid}`), stats;
      const next = placeBid(s, s.current, bid);
      if (next === s) return fail('placeBid refused an AI bid'), stats;
      s = next;
    } else if (s.phase === 'playing') {
      const card = aiChooseCard(s, s.current, diff);
      if (!legalCards(s, s.current).some((c) => c.id === card.id)) return fail(`illegal card ${card.id}`), stats;
      const next = playCard(s, s.current, card.id);
      if (next === s) return fail('playCard refused an AI card'), stats;
      s = next;
    } else if (s.phase === 'trick_end') {
      check(failures, s.lastTrickWinner === currentWinner(s.trick).player, `${tag}: wrong trick winner`);
      const before = s.tricks.reduce((a, b) => a + b, 0);
      const prev = s;
      s = resolveTrick(s);
      if (s.phase === 'round_end' || s.phase === 'match_end') {
        stats.rounds++;
        const sum = s.tricks.reduce((a, b) => a + b, 0);
        check(failures, sum === 13, `${tag}: round had ${sum} tricks`);
        check(failures, before === 12, `${tag}: trick count before last trick was ${before}`);
        const sum2 = s.summary!;
        for (const t of [0, 1] as const) {
          const res = sum2.teams[t];
          // Recompute the score from the bids and tricks
          let expect = 0;
          let bags = 0;
          let bid = 0;
          let won = 0;
          for (const p of [t, t + 2]) {
            if (s.bids[p] === 0) {
              stats.nils[t]++;
              const ok = s.tricks[p] === 0;
              if (ok) stats.nilsMade[t]++;
              expect += ok ? 100 : -100;
              bags += s.tricks[p];
            } else {
              bid += s.bids[p]!;
              won += s.tricks[p];
            }
          }
          if (bid > 0) {
            stats.contracts[t]++;
            stats.bidError[t] += Math.abs(won - bid);
            if (won >= bid) {
              stats.made[t]++;
              expect += 10 * bid;
              bags += won - bid;
            } else expect -= 10 * bid;
          } else bags += won;
          expect += bags;
          const bagTotal = prev.bags[t] + bags;
          expect -= 100 * Math.floor(bagTotal / 10);
          check(failures, res.points === expect, `${tag}: team ${t} scored ${res.points}, expected ${expect}`);
          check(failures, s.scores[t] === prev.scores[t] + expect, `${tag}: team ${t} total does not add up`);
          check(failures, s.bags[t] === bagTotal % 10, `${tag}: team ${t} bags wrong`);
          stats.points[t] += expect;
        }
      }
    } else if (s.phase === 'round_end') {
      s = nextRound(s);
    }
  }
  fail(`match did not end in ${MAX_STEPS} steps`);
  return stats;
}

function matchup(a: Difficulty, b: Difficulty, games: number, failures: string[]) {
  let aWins = 0;
  let decided = 0;
  let aPts = 0;
  let bPts = 0;
  let rounds = 0;
  const err = { [a]: [0, 0], [b]: [0, 0] } as Record<string, number[]>;
  const nil = { [a]: [0, 0], [b]: [0, 0] } as Record<string, number[]>;
  forSeeds(games, failures, (seed) => {
    const aTeam = seed % 2;
    const teams: [Difficulty, Difficulty] = aTeam === 0 ? [a, b] : [b, a];
    const st = playMatch(teams, 300, failures, `${a} vs ${b} seed ${seed}`);
    if (st.winner === null) return;
    decided++;
    if (st.winner === aTeam) aWins++;
    aPts += st.points[aTeam];
    bPts += st.points[1 - aTeam];
    rounds += st.rounds;
    for (const t of [0, 1]) {
      const d = teams[t];
      err[d][0] += st.bidError[t];
      err[d][1] += st.contracts[t];
      nil[d][0] += st.nilsMade[t];
      nil[d][1] += st.nils[t];
    }
  });
  const rate = decided ? aWins / decided : 0;
  const avgErr = (d: string) => (err[d][1] ? (err[d][0] / err[d][1]).toFixed(2) : '-');
  return {
    rate,
    lines: [
      `${a} team vs ${b} team: ${a} wins ${pct(aWins, decided)} of ${decided} matches to 300; ` +
        `points/round ${(aPts / Math.max(1, rounds)).toFixed(1)} vs ${(bPts / Math.max(1, rounds)).toFixed(1)}`,
      `   bid error/contract ${a} ${avgErr(a)}, ${b} ${avgErr(b)}; nils made ${a} ${nil[a][0]}/${nil[a][1]}, ${b} ${nil[b][0]}/${nil[b][1]}`,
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
        const teams: [Difficulty, Difficulty] = [diffs[seed % 3], diffs[(seed + 1 + (seed % 2)) % 3]];
        playMatch(teams, seed % 2 ? 300 : 200, failures, `seed ${seed}`);
      });
      return { lines: ['150 full matches (to 200 / 300), mixed difficulties'], failures };
    },
  },
  {
    name: 'difficulty ladder',
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      const pairs: [Difficulty, Difficulty, number][] = [
        ['medium', 'easy', 0.85],
        ['hard', 'medium', 0.6],
        ['hard', 'easy', 0.85],
      ];
      for (const [a, b, min] of pairs) {
        const r = matchup(a, b, 400, failures);
        lines.push(...r.lines);
        check(failures, r.rate >= min, `${a} should beat ${b} in >= ${min * 100}% of matches (got ${(r.rate * 100).toFixed(1)}%)`);
      }
      return { lines, failures };
    },
  },
];
export default sims;
