import type { CardData } from '../../src/components/cards';
import {
  applyMove,
  canDeal,
  canMove,
  COLUMN_COUNT,
  createSpiderGame,
  dealRow,
  findCompleteRun,
  hasLegalMove,
  isRunFrom,
  isWon,
  removeRun,
  RUNS_TO_WIN,
  SpiderState,
  SuitCount,
} from '../../src/games/spider/engine';
import { check, forSeeds, pct, Sim } from './lib';

const DEALS = 200;

function tableauCount(s: SpiderState): number {
  return s.columns.reduce((n, c) => n + c.length, 0);
}

function checkState(s: SpiderState, where: string, failures: string[]): void {
  const cards: CardData[] = [...s.columns.flat(), ...s.stock, ...s.completed.flat()];
  const ids = new Set(cards.map((c) => c.id));
  check(failures, cards.length === 104 && ids.size === 104, `${where}: ${cards.length} cards, ${ids.size} unique`);
  check(
    failures,
    s.stock.every((c) => c.faceUp === false),
    `${where}: face-up card in stock`,
  );
  s.completed.forEach((run, i) => {
    const ok = run.length === 13 && run.every((c, k) => c.rank === 13 - k && c.suit === run[0].suit);
    check(failures, ok, `${where}: completed run ${i} is not K..A of one suit`);
  });
  s.columns.forEach((col, ci) => {
    if (!col.length) return;
    check(failures, col[col.length - 1].faceUp !== false, `${where}: column ${ci} top face down`);
    const firstUp = col.findIndex((c) => c.faceUp !== false);
    for (let i = firstUp; i < col.length; i++)
      if (col[i].faceUp === false) failures.push(`${where}: column ${ci} face-down above face-up`);
  });
  check(failures, isWon(s) === (s.completed.length === RUNS_TO_WIN), `${where}: isWon mismatch`);
  if (isWon(s)) check(failures, tableauCount(s) === 0 && s.stock.length === 0, `${where}: won with cards left`);
}

interface Move {
  from: number;
  index: number;
  to: number;
}

function allMoves(s: SpiderState): Move[] {
  const out: Move[] = [];
  for (let from = 0; from < COLUMN_COUNT; from++) {
    const col = s.columns[from];
    for (let index = col.length - 1; index >= 0 && isRunFrom(col, index); index--) {
      for (let to = 0; to < COLUMN_COUNT; to++) if (canMove(s, from, index, to)) out.push({ from, index, to });
    }
  }
  return out;
}

/** Brute-force legality: run rules re-implemented here. */
function bruteLegal(s: SpiderState, m: Move): boolean {
  const src = s.columns[m.from];
  const dst = s.columns[m.to];
  if (m.from === m.to) return false;
  for (let i = m.index; i < src.length; i++) {
    if (src[i].faceUp === false) return false;
    if (i > m.index && (src[i].suit !== src[i - 1].suit || src[i].rank !== src[i - 1].rank - 1)) return false;
  }
  return !dst.length || dst[dst.length - 1].rank === src[m.index].rank + 1;
}

function scoreMove(s: SpiderState, m: Move): number {
  const src = s.columns[m.from];
  const dst = s.columns[m.to];
  const card = src[m.index];
  const parent = m.index > 0 ? src[m.index - 1] : null;
  const reveals = !!parent && parent.faceUp === false;
  const empties = m.index === 0;
  const onRank = !!parent && parent.faceUp !== false && parent.rank === card.rank + 1;
  const onSuit = onRank && parent!.suit === card.suit;
  if (!dst.length) {
    if (empties) return -Infinity;
    return reveals ? 40 : onRank ? -2 : -1;
  }
  const sameSuit = dst[dst.length - 1].suit === card.suit;
  if (onSuit) return -Infinity; // already in the best possible spot
  if (onRank && !sameSuit && !reveals && !empties) return -Infinity;
  return (sameSuit ? 60 : 10) + (reveals ? 50 : 0) + (empties ? 30 : 0) + (src.length - m.index);
}

const key = (s: SpiderState) => s.columns.map((c) => c.map((x) => x.id).join(',')).join('|') + '#' + s.stock.length;

function play(suits: SuitCount, seed: number, failures: string[]): { won: boolean; moves: number; runs: number } {
  let s = createSpiderGame(suits);
  const seen = new Set<string>([key(s)]);
  for (let step = 0; step < 4000; step++) {
    const where = `seed ${seed} ${suits}-suit step ${step}`;
    checkState(s, where, failures);
    const before = JSON.stringify(s);
    const run = findCompleteRun(s);
    if (run >= 0) {
      const next = removeRun(s, run);
      check(failures, next.completed.length === s.completed.length + 1, `${where}: run not removed`);
      check(failures, next.moves === s.moves, `${where}: removing a run changed the move counter`);
      s = next;
      continue;
    }
    if (isWon(s)) return { won: true, moves: s.moves, runs: s.completed.length };

    const moves = allMoves(s);
    const legal = hasLegalMove(s);
    check(
      failures,
      legal === (moves.length > 0 || canDeal(s)),
      `${where}: hasLegalMove=${legal} but found ${moves.length}`,
    );
    // Every candidate the brute force allows must be allowed by the engine and vice versa.
    if (seed <= 25 && step % 3 === 0)
      for (let from = 0; from < COLUMN_COUNT; from++)
        for (let to = 0; to < COLUMN_COUNT; to++)
          for (let index = 0; index < s.columns[from].length; index++)
            if (bruteLegal(s, { from, index, to }) !== canMove(s, from, index, to))
              failures.push(`${where}: canMove(${from},${index},${to}) disagrees with the rules`);
    // Soft-lock guard: with stock left there must always be something to do.
    if (s.stock.length) check(failures, legal, `${where}: stock left but no legal move (soft-lock)`);

    let best: Move | null = null;
    let bestScore = 0;
    for (const m of moves) {
      const sc = scoreMove(s, m);
      if (sc > bestScore && !seen.has(key(applyMove(s, m.from, m.index, m.to)))) {
        best = m;
        bestScore = sc;
      }
    }
    let next: SpiderState | null = null;
    if (best) next = applyMove(s, best.from, best.index, best.to);
    else if (canDeal(s)) {
      next = dealRow(s);
      check(failures, next.stock.length === s.stock.length - COLUMN_COUNT, `${where}: deal took wrong count`);
    } else {
      // Last resort: any unseen move (e.g. into an empty column).
      for (const m of [...moves].sort((a, b) => scoreMove(s, b) - scoreMove(s, a))) {
        if (scoreMove(s, m) === -Infinity) continue;
        const n = applyMove(s, m.from, m.index, m.to);
        if (!seen.has(key(n))) {
          next = n;
          break;
        }
      }
    }
    if (!next) break;
    check(failures, JSON.stringify(s) === before, `${where}: move mutated the previous state`);
    check(failures, next.moves === s.moves + 1, `${where}: move counter ${s.moves} -> ${next.moves}`);
    seen.add(key(next));
    s = next;
  }
  if (s.stock.length === 0 && findCompleteRun(s) < 0 && !isWon(s)) {
    // The screen calls it a loss only if hasLegalMove is false; that must match reality.
    check(failures, hasLegalMove(s) === allMoves(s).length > 0, `seed ${seed}: final hasLegalMove mismatch`);
  }
  return { won: isWon(s), moves: s.moves, runs: s.completed.length };
}

function suitSim(suits: SuitCount): Sim {
  return {
    name: `Spider ${suits}-suit: deals + greedy play`,
    run: () => {
      const failures: string[] = [];
      let wins = 0;
      let winMoves = 0;
      let runs = 0;
      forSeeds(DEALS, failures, (seed) => {
        const g = createSpiderGame(suits);
        checkState(g, `seed ${seed} deal`, failures);
        g.columns.forEach((col, i) => {
          check(failures, col.length === (i < 4 ? 6 : 5), `seed ${seed}: column ${i} has ${col.length}`);
          col.forEach((c, r) =>
            check(failures, (c.faceUp !== false) === (r === col.length - 1), `seed ${seed}: column ${i} row ${r} face`),
          );
        });
        check(failures, g.stock.length === 50 && g.moves === 0, `seed ${seed}: stock ${g.stock.length}`);
        const suitSet = new Set([...g.columns.flat(), ...g.stock].map((c) => c.suit));
        check(failures, suitSet.size === suits, `seed ${seed}: ${suitSet.size} suits in a ${suits}-suit deal`);
        const r = play(suits, seed, failures);
        runs += r.runs;
        if (r.won) {
          wins++;
          winMoves += r.moves;
        }
      });
      return {
        lines: [
          `${DEALS} deals checked (54 dealt, 50 stock, tops face up, ${suits} suit(s))`,
          `greedy player wins ${pct(wins, DEALS)} (avg ${wins ? Math.round(winMoves / wins) : 0} moves per win), avg ${(runs / DEALS).toFixed(1)} runs completed`,
        ],
        failures,
      };
    },
  };
}

const softLock: Sim = {
  name: 'Spider: deal allowed when too few cards to fill every column',
  run: () => {
    const failures: string[] = [];
    const g = createSpiderGame(1);
    const pool = [...g.columns.flat(), ...g.stock].map((c) => ({
      ...c,
      faceUp: false,
    }));
    // 9 cards left on the table, one column empty, 30 cards in stock.
    const columns: CardData[][] = Array.from({ length: COLUMN_COUNT }, (_, i) =>
      i < 9 ? [{ ...pool[i], faceUp: true }] : [],
    );
    const s: SpiderState = {
      ...g,
      columns,
      stock: pool.slice(9, 39),
      completed: [],
    };
    check(failures, canDeal(s), 'cannot deal with 9 cards on the table and stock left (soft-lock)');
    const d = dealRow(s);
    check(
      failures,
      d.columns.every((c) => c.length > 0),
      'deal did not fill the empty column',
    );
    const t = {
      ...s,
      columns: s.columns.map((c, i) => (i === 9 ? [{ ...pool[50], faceUp: true }] : i === 0 ? [] : c)),
    };
    t.columns[1] = [...t.columns[1], { ...pool[51], faceUp: true }];
    check(failures, tableauCount(t) === 10 && !canDeal(t), 'deal allowed onto an empty column with 10+ cards out');
    return {
      lines: ['crafted 9-card table: dealing allowed; 10-card table with a gap: blocked'],
      failures,
    };
  },
};

const sims: Sim[] = [suitSim(1), suitSim(2), suitSim(4), softLock];
export default sims;
