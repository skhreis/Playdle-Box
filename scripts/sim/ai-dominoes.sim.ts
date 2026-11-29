import {
  aiChoice,
  canPlay,
  deal,
  Difficulty,
  fullSet,
  handPips,
  isDouble,
  pass,
  pips,
  play,
  playableEnds,
  roundOutcome,
  RoundOutcome,
  RoundState,
  TARGET_SCORE,
} from '../../src/games/dominoes/engine';
import { check, forSeeds, pct, Sim } from './lib';

const MAX_STEPS = 200;

function checkLine(r: RoundState, failures: string[], tag: string) {
  for (let i = 0; i < r.line.length; i++) {
    const pl = r.line[i];
    const t = pl.tile;
    if (!((pl.left === t.a && pl.right === t.b) || (pl.left === t.b && pl.right === t.a))) {
      failures.push(`${tag}: placed tile ${t.id} shows wrong pips`);
    }
    if (i > 0 && r.line[i - 1].right !== pl.left) failures.push(`${tag}: line broken at ${i}`);
  }
}

/** Plays one round to its end; returns the outcome. */
function playRound(seats: Difficulty[], failures: string[], tag: string): RoundOutcome | null {
  let r = deal(seats.length);
  const n = seats.length;
  const all = fullSet().map((t) => `${t.a}-${t.b}`);
  // Opener must be the highest double dealt (or the heaviest tile with no doubles)
  const dealt = r.hands.flat();
  const doubles = dealt.filter(isDouble);
  const expectOpen = doubles.length
    ? doubles.reduce((a, b) => (b.a > a.a ? b : a))
    : dealt.reduce((a, b) => (pips(b) > pips(a) || (pips(b) === pips(a) && Math.max(b.a, b.b) > Math.max(a.a, a.b)) ? b : a));
  check(failures, r.opener === expectOpen.id, `${tag}: wrong opening tile`);
  for (let step = 0; step < MAX_STEPS; step++) {
    const tiles = [...r.hands.flat(), ...r.line.map((p) => p.tile)];
    const keys = tiles.map((t) => `${t.a}-${t.b}`);
    if (tiles.length !== n * 7 || new Set(keys).size !== keys.length || keys.some((k) => !all.includes(k))) {
      failures.push(`${tag}: tile conservation broken`);
      return null;
    }
    checkLine(r, failures, tag);
    const out = roundOutcome(r);
    if (out) {
      if (!out.blocked) {
        check(failures, out.winner !== null && r.hands[out.winner].length === 0, `${tag}: domino winner still has tiles`);
        const pts = r.hands.reduce((s, h, p) => (p === out.winner ? s : s + handPips(h)), 0);
        check(failures, out.points === pts, `${tag}: domino points ${out.points} != ${pts}`);
      } else {
        check(failures, r.hands.every((_, p) => !canPlay(r, p)), `${tag}: blocked while a move exists`);
        const totals = r.hands.map(handPips);
        const low = Math.min(...totals);
        if (out.winner === null) check(failures, totals.filter((t) => t === low).length > 1, `${tag}: tie with a unique low`);
        else {
          check(failures, totals[out.winner] === low, `${tag}: blocked winner not lowest`);
          check(failures, out.points === totals.reduce((s, t, p) => (p === out.winner ? s : s + t), 0), `${tag}: blocked points`);
        }
      }
      return out;
    }
    const p = r.current;
    const choice = aiChoice(r, seats[p]);
    if (choice) {
      const tile = r.hands[p].find((t) => t.id === choice.tileId);
      if (!tile || !playableEnds(r, tile).includes(choice.end)) {
        failures.push(`${tag}: illegal AI play`);
        return null;
      }
      const next = play(r, choice.tileId, choice.end);
      if (next === r || next.hands[p].length !== r.hands[p].length - 1) {
        failures.push(`${tag}: play refused`);
        return null;
      }
      r = next;
    } else {
      if (canPlay(r, p)) {
        failures.push(`${tag}: AI passed with a legal move`);
        return null;
      }
      r = pass(r);
    }
  }
  failures.push(`${tag}: round did not end in ${MAX_STEPS} steps`);
  return null;
}

function playMatch(seats: Difficulty[], failures: string[], tag: string): number | null {
  const scores = seats.map(() => 0);
  for (let round = 1; round <= 200; round++) {
    const out = playRound(seats, failures, `${tag} round ${round}`);
    if (!out) return null;
    if (out.winner !== null) scores[out.winner] += out.points;
    const top = Math.max(...scores);
    if (top >= TARGET_SCORE) return scores.indexOf(top);
  }
  failures.push(`${tag}: match did not finish in 200 rounds`);
  return null;
}

function matchup(a: Difficulty, b: Difficulty, players: number, games: number, failures: string[]) {
  let aWins = 0;
  let decided = 0;
  forSeeds(games, failures, (seed) => {
    const seats = Array.from({ length: players }, (_, i) => ((i + seed) % 2 === 0 ? a : b));
    const w = playMatch(seats, failures, `${players}p ${a} vs ${b} seed ${seed}`);
    if (w === null) return;
    decided++;
    if (seats[w] === a) aWins++;
  });
  return {
    rate: decided ? aWins / decided : 0,
    line: `${players} players, ${a} vs ${b} seats: ${a} wins ${pct(aWins, decided)} of ${decided} matches to ${TARGET_SCORE}`,
  };
}

const sims: Sim[] = [
  {
    name: 'rules + invariants, all difficulties',
    run: () => {
      const failures: string[] = [];
      const diffs: Difficulty[] = ['easy', 'medium', 'hard'];
      let blocked = 0;
      let rounds = 0;
      forSeeds(400, failures, (seed) => {
        const players = seed % 2 ? 2 : 4;
        const seats = Array.from({ length: players }, (_, i) => diffs[(i + seed) % 3]);
        const out = playRound(seats, failures, `seed ${seed}`);
        rounds++;
        if (out?.blocked) blocked++;
      });
      return { lines: [`${rounds} rounds (2 and 4 players), ${pct(blocked, rounds)} blocked`], failures };
    },
  },
  {
    name: 'difficulty ladder',
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      const pairs: [Difficulty, Difficulty, number][] = [
        ['medium', 'easy', 0.57],
        ['hard', 'medium', 0.6],
        ['hard', 'easy', 0.7],
      ];
      for (const players of [2, 4]) {
        for (const [a, b, min] of pairs) {
          const r = matchup(a, b, players, 600, failures);
          lines.push(r.line);
          check(failures, r.rate >= min, `${players}p: ${a} should beat ${b} in >= ${min * 100}% (got ${(r.rate * 100).toFixed(1)}%)`);
        }
      }
      return { lines, failures };
    },
  },
];
export default sims;
