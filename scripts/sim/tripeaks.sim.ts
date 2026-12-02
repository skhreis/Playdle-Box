import type { CardData, Suit } from '../../src/components/cards';
import {
  canPlay,
  createTriPeaksGame,
  draw,
  hasPlay,
  isAdjacent,
  isExposed,
  isStuck,
  isWon,
  play,
  simplePlayerWins,
  SLOTS,
  solve,
  TABLEAU_SIZE,
  TriPeaksState,
} from '../../src/games/tripeaks/engine';
import { check, forSeeds, pct, Sim } from './lib';

const DEALS = 300;

function checkState(s: TriPeaksState, where: string, failures: string[]): void {
  const left = s.tableau.filter(Boolean) as CardData[];
  const cards = [...left, ...s.stock, ...s.waste];
  const ids = new Set(cards.map((c) => c.id));
  check(failures, cards.length === 52 && ids.size === 52, `${where}: ${cards.length} cards, ${ids.size} unique`);
  check(failures, s.stock.every((c) => !c.faceUp) && s.waste.every((c) => c.faceUp), `${where}: stock/waste faces`);
  for (let i = 0; i < TABLEAU_SIZE; i++) {
    const c = s.tableau[i];
    if (!c) continue;
    const exposed = SLOTS[i].coveredBy.every((j) => !s.tableau[j]);
    check(failures, exposed === isExposed(s.tableau, i), `${where}: isExposed(${i}) wrong`);
    check(failures, !!c.faceUp === exposed, `${where}: slot ${i} faceUp=${c.faceUp} but exposed=${exposed}`);
  }
  const peaks = [0, 1, 2].filter((i) => !s.tableau[i]).length;
  check(failures, s.peaksCleared === peaks, `${where}: peaksCleared ${s.peaksCleared} vs ${peaks}`);
  check(failures, s.bestStreak >= s.streak, `${where}: bestStreak < streak`);
  check(failures, isWon(s) === (left.length === 0), `${where}: isWon mismatch`);
  const anyPlay = s.tableau.some(
    (c, i) => c && isExposed(s.tableau, i) && isAdjacent(c.rank, s.waste[s.waste.length - 1].rank),
  );
  check(failures, hasPlay(s) === anyPlay, `${where}: hasPlay mismatch`);
  check(failures, isStuck(s) === (!isWon(s) && !anyPlay && s.stock.length === 0), `${where}: isStuck mismatch`);
}

/** Longest chain of plays using only face-up cards (what a player can see). */
function chainLength(s: TriPeaksState, depth: number): number {
  if (depth === 0) return 0;
  let best = 0;
  for (let i = 0; i < TABLEAU_SIZE; i++) {
    const c = s.tableau[i];
    if (!c || !c.faceUp || !canPlay(s, i)) continue;
    const n = play(s, i)!;
    // Newly revealed cards are unknown to the player; count the reveal as a small bonus.
    const reveals = n.tableau.filter((x, j) => x && x.faceUp && !s.tableau[j]?.faceUp).length;
    best = Math.max(best, 1 + reveals * 0.5 + chainLength(n, depth - 1));
  }
  return best;
}

function greedy(start: TriPeaksState, seed: number, failures: string[]): { won: boolean; score: number } {
  let s = start;
  let expected = 0;
  for (let step = 0; step < 200; step++) {
    const where = `seed ${seed} step ${step}`;
    checkState(s, where, failures);
    if (isWon(s) || isStuck(s)) break;
    let bestI = -1;
    let best = -1;
    for (let i = 0; i < TABLEAU_SIZE; i++) {
      if (!canPlay(s, i)) continue;
      const n = play(s, i)!;
      const v = 1 + chainLength(n, 4);
      if (v > best) {
        best = v;
        bestI = i;
      }
    }
    const before = JSON.stringify(s);
    let next: TriPeaksState;
    if (bestI >= 0) {
      next = play(s, bestI)!;
      expected += 10 * (s.streak + 1) + (bestI < 3 ? 50 : 0);
      if (isWon(next)) expected += 100 + 20 * next.stock.length;
      check(failures, next.streak === s.streak + 1, `${where}: streak not increased`);
      check(
        failures,
        next.waste.length === s.waste.length + 1 && next.stock.length === s.stock.length,
        `${where}: play pile sizes`,
      );
    } else {
      next = draw(s);
      check(failures, next.streak === 0 && next.stock.length === s.stock.length - 1, `${where}: draw`);
      check(failures, next.score === s.score, `${where}: draw changed the score`);
    }
    check(failures, JSON.stringify(s) === before, `${where}: action mutated the previous state`);
    check(failures, next.score === expected, `${where}: score ${next.score}, expected ${expected}`);
    s = next;
  }
  // Illegal plays are refused.
  for (let i = 0; i < TABLEAU_SIZE; i++)
    if (!canPlay(s, i)) check(failures, play(s, i) === null, `seed ${seed}: illegal play accepted at ${i}`);
  return { won: isWon(s), score: s.score };
}

const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
function rawDeal(): number[] {
  const ranks: number[] = [];
  for (let s = 0; s < SUITS.length; s++) for (let r = 1; r <= 13; r++) ranks.push(r);
  for (let i = ranks.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ranks[i], ranks[j]] = [ranks[j], ranks[i]];
  }
  return ranks;
}

const dealSim: Sim = {
  name: 'Tri Peaks: deals, solver check, greedy play',
  run: () => {
    const failures: string[] = [];
    let proven = 0;
    let unknown = 0;
    let wins = 0;
    let noFirstPlay = 0;
    let scoreSum = 0;
    let rawSolvable = 0;
    forSeeds(DEALS, failures, (seed) => {
      const g = createTriPeaksGame();
      checkState(g, `seed ${seed} deal`, failures);
      check(
        failures,
        g.tableau.every((c, i) => !!c && !!c.faceUp === i >= 18),
        `seed ${seed}: deal faces`,
      );
      check(failures, g.stock.length === 23 && g.waste.length === 1, `seed ${seed}: stock ${g.stock.length}`);
      check(failures, g.score === 0 && g.streak === 0 && g.peaksCleared === 0, `seed ${seed}: counters`);
      if (!hasPlay(g)) noFirstPlay++;
      const v = solve(
        g.tableau.map((c) => c!.rank),
        g.stock.map((c) => c.rank as number).reverse(),
        g.waste[0].rank,
        1_000_000,
      );
      if (v === true) proven++;
      if (v === null) unknown++;
      const r = greedy(g, seed, failures);
      if (r.won) wins++;
      scoreSum += r.score;
      const raw = rawDeal();
      if (solve(raw.slice(0, 28), raw.slice(29), raw[28], 200000) === true) rawSolvable++;
    });
    // Ace / King wrap.
    check(failures, isAdjacent(1, 13) && isAdjacent(13, 1) && isAdjacent(5, 6) && !isAdjacent(5, 7), 'isAdjacent wrap');
    return {
      lines: [
        `${DEALS} deals checked (28 tableau, bottom 10 face up, 1 waste, 23 stock)`,
        `dealt boards proven winnable: ${pct(proven, DEALS)} (unknown ${unknown}); raw shuffles winnable ${pct(rawSolvable, DEALS)}`,
        `greedy player (sees face-up cards only) wins ${pct(wins, DEALS)}, avg score ${Math.round(scoreSum / DEALS)}`,
        `deals with no playable first card: ${pct(noFirstPlay, DEALS)} (must draw first)`,
      ],
      failures,
    };
  },
};

const easySim: Sim = {
  name: 'Tri Peaks easy: deals the simple player wins',
  run: () => {
    const failures: string[] = [];
    const n = 100;
    let simpleWins = 0;
    let greedyWins = 0;
    const t0 = Date.now();
    forSeeds(n, failures, (seed) => {
      const g = createTriPeaksGame('easy');
      checkState(g, `easy seed ${seed} deal`, failures);
      const v = solve(
        g.tableau.map((c) => c!.rank),
        g.stock.map((c) => c.rank as number).reverse(),
        g.waste[0].rank,
        1_000_000,
      );
      check(failures, v === true, `easy seed ${seed}: deal not proven winnable`);
      if (simplePlayerWins(g)) simpleWins++;
      if (greedy(g, seed, failures).won) greedyWins++;
    });
    check(failures, simpleWins >= n * 0.98, `only ${simpleWins}/${n} easy deals are simple-player wins`);
    return {
      lines: [
        `${n} easy deals: all proven winnable; engine simple player wins ${pct(simpleWins, n)}, sim greedy ${pct(greedyWins, n)}`,
        `avg deal time ${((Date.now() - t0) / n).toFixed(1)}ms (includes the checks)`,
      ],
      failures,
    };
  },
};

const sims: Sim[] = [dealSim, easySim];
export default sims;
