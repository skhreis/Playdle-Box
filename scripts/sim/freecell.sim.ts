import type { CardData } from '../../src/components/cards';
import { isRedSuit } from '../../src/components/cards';
import {
  applyMove,
  canMove,
  CELL_COUNT,
  COLUMN_COUNT,
  createFreeCellGame,
  FreeCellState,
  foundationCount,
  hasLegalMove,
  isAltRun,
  isWon,
  maxMovable,
  Source,
  SUIT_ORDER,
  Target,
} from '../../src/games/freecell/engine';
import { check, forSeeds, pct, Sim } from './lib';

const DEALS = 150;
const BUDGET = 25000;

interface Move {
  src: Source;
  target: Target;
}

function checkState(s: FreeCellState, where: string, failures: string[]): void {
  const cards: CardData[] = [...s.columns.flat(), ...(s.cells.filter(Boolean) as CardData[]), ...s.foundations.flat()];
  const ids = new Set(cards.map((c) => c.id));
  check(failures, cards.length === 52 && ids.size === 52, `${where}: ${cards.length} cards, ${ids.size} unique`);
  check(failures, s.cells.length === CELL_COUNT && s.columns.length === COLUMN_COUNT, `${where}: wrong shape`);
  s.foundations.forEach((pile, f) =>
    pile.forEach((c, i) => {
      if (c.suit !== SUIT_ORDER[f] || c.rank !== i + 1) failures.push(`${where}: foundation ${f} wrong at ${i}`);
    }),
  );
  check(failures, isWon(s) === (foundationCount(s) === 52), `${where}: isWon mismatch`);
}

/** Every legal move with every target (all cells, all columns). */
function allLegal(s: FreeCellState): Move[] {
  const sources: Source[] = [];
  s.cells.forEach((c, idx) => c && sources.push({ kind: 'cell', idx }));
  s.columns.forEach((col, c) => {
    for (let i = 0; i < col.length; i++) sources.push({ kind: 'tableau', col: c, index: i });
  });
  const targets: Target[] = [{ kind: 'foundation' }];
  for (let idx = 0; idx < CELL_COUNT; idx++) targets.push({ kind: 'cell', idx });
  for (let col = 0; col < COLUMN_COUNT; col++) targets.push({ kind: 'tableau', col });
  const out: Move[] = [];
  for (const src of sources) for (const target of targets) if (canMove(s, src, target)) out.push({ src, target });
  return out;
}

/** Independent rules check for one move. */
function bruteLegal(s: FreeCellState, m: Move): boolean {
  const cards =
    m.src.kind === 'cell' ? (s.cells[m.src.idx] ? [s.cells[m.src.idx]!] : []) : s.columns[m.src.col].slice(m.src.index);
  if (!cards.length) return false;
  for (let i = 1; i < cards.length; i++)
    if (cards[i].rank !== cards[i - 1].rank - 1 || isRedSuit(cards[i].suit) === isRedSuit(cards[i - 1].suit))
      return false;
  const t = m.target;
  if (t.kind === 'cell') return cards.length === 1 && s.cells[t.idx] === null;
  if (t.kind === 'foundation')
    return cards.length === 1 && s.foundations[SUIT_ORDER.indexOf(cards[0].suit)].length === cards[0].rank - 1;
  if (m.src.kind === 'tableau' && m.src.col === t.col) return false;
  const dst = s.columns[t.col];
  const free = s.cells.filter((c) => !c).length;
  const empty = s.columns.filter((c, i) => !c.length && i !== t.col).length;
  if (cards.length > (free + 1) * 2 ** empty) return false;
  if (!dst.length) return true;
  const top = dst[dst.length - 1];
  return top.rank === cards[0].rank + 1 && isRedSuit(top.suit) !== isRedSuit(cards[0].suit);
}

/* --------------------------------- Solver --------------------------------- */

function stateKey(s: FreeCellState): string {
  const cols = s.columns.map((c) => c.map((x) => x.id).join(',')).sort();
  const cells = s.cells.map((c) => c?.id ?? '').sort();
  return cols.join('|') + '#' + cells.join(',');
}

/** Moves worth searching: one free cell, one empty column, no cell -> cell. */
function searchMoves(s: FreeCellState): Move[] {
  const out: Move[] = [];
  const freeCell = s.cells.findIndex((c) => c === null);
  const emptyCol = s.columns.findIndex((c) => c.length === 0);
  const sources: Source[] = [];
  s.cells.forEach((c, idx) => c && sources.push({ kind: 'cell', idx }));
  s.columns.forEach((col, c) => {
    for (let i = col.length - 1; i >= 0 && isAltRun(col.slice(i)); i--)
      sources.push({ kind: 'tableau', col: c, index: i });
  });
  for (const src of sources) {
    const single = src.kind === 'cell' || src.index === s.columns[src.col].length - 1;
    if (single && canMove(s, src, { kind: 'foundation' })) out.push({ src, target: { kind: 'foundation' } });
    for (let col = 0; col < COLUMN_COUNT; col++) {
      if (s.columns[col].length === 0 && col !== emptyCol) continue;
      if (s.columns[col].length === 0 && src.kind === 'tableau' && src.index === 0) continue;
      const t: Target = { kind: 'tableau', col };
      if (canMove(s, src, t)) out.push({ src, target: t });
    }
    if (single && src.kind === 'tableau' && freeCell >= 0) out.push({ src, target: { kind: 'cell', idx: freeCell } });
  }
  return out;
}

/** Cards that can always go up safely (both opposite-colour piles are close behind). */
function safeAutoMove(s: FreeCellState): Move | null {
  const f = (suit: string) => s.foundations[SUIT_ORDER.indexOf(suit as never)].length;
  const tops: Source[] = [];
  s.cells.forEach((c, idx) => c && tops.push({ kind: 'cell', idx }));
  s.columns.forEach((col, c) => col.length && tops.push({ kind: 'tableau', col: c, index: col.length - 1 }));
  for (const src of tops) {
    const card = src.kind === 'cell' ? s.cells[src.idx]! : s.columns[src.col][src.index];
    if (!canMove(s, src, { kind: 'foundation' })) continue;
    const opp = isRedSuit(card.suit) ? ['spades', 'clubs'] : ['hearts', 'diamonds'];
    if (card.rank <= 2 || opp.every((o) => f(o) >= card.rank - 1)) return { src, target: { kind: 'foundation' } };
  }
  return null;
}

function heuristic(s: FreeCellState): number {
  let h = (52 - foundationCount(s)) * 10;
  h += s.cells.filter(Boolean).length * 3;
  h -= s.columns.filter((c) => !c.length).length * 4;
  // Cards sitting above a lower card of the same suit block progress.
  for (const col of s.columns) {
    let minRank = 99;
    for (const c of col) {
      if (c.rank > minRank) h += 4;
      minRank = Math.min(minRank, c.rank);
    }
  }
  return h;
}

class Heap<T> {
  private a: { p: number; v: T }[] = [];
  get size() {
    return this.a.length;
  }
  push(p: number, v: T) {
    const a = this.a;
    a.push({ p, v });
    let i = a.length - 1;
    while (i > 0) {
      const j = (i - 1) >> 1;
      if (a[j].p <= a[i].p) break;
      [a[i], a[j]] = [a[j], a[i]];
      i = j;
    }
  }
  pop(): T {
    const a = this.a;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l].p < a[m].p) m = l;
        if (r < a.length && a[r].p < a[m].p) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top.v;
  }
}

interface Node {
  s: FreeCellState;
  path: Move[];
}

/** Best-first search. Returns the move list, null if budget ran out, [] marker via `dead`. */
function solve(start: FreeCellState): {
  path: Move[] | null;
  dead: boolean;
  nodes: number;
} {
  const seen = new Set<string>();
  const heap = new Heap<Node>();
  heap.push(heuristic(start), { s: start, path: [] });
  let nodes = 0;
  while (heap.size && nodes < BUDGET) {
    let { s, path } = heap.pop();
    // Play safe foundation moves first.
    for (let auto = safeAutoMove(s); auto; auto = safeAutoMove(s)) {
      s = applyMove(s, auto.src, auto.target);
      path = [...path, auto];
    }
    if (isWon(s)) return { path, dead: false, nodes };
    const k = stateKey(s);
    if (seen.has(k)) continue;
    seen.add(k);
    nodes++;
    for (const m of searchMoves(s)) {
      const n = applyMove(s, m.src, m.target);
      if (seen.has(stateKey(n))) continue;
      heap.push(heuristic(n) + path.length * 0.5, { s: n, path: [...path, m] });
    }
  }
  return { path: null, dead: heap.size === 0, nodes };
}

const solverSim: Sim = {
  name: `FreeCell: deals + best-first solver (${BUDGET} node budget)`,
  run: () => {
    const failures: string[] = [];
    let solved = 0;
    let dead = 0;
    let moveSum = 0;
    let nodeSum = 0;
    forSeeds(DEALS, failures, (seed) => {
      const g = createFreeCellGame();
      checkState(g, `seed ${seed} deal`, failures);
      g.columns.forEach((col, i) =>
        check(failures, col.length === (i < 4 ? 7 : 6) && col.every((c) => c.faceUp), `seed ${seed}: column ${i}`),
      );
      check(failures, g.cells.every((c) => c === null) && g.moves === 0, `seed ${seed}: cells/moves not empty`);

      const r = solve(g);
      nodeSum += r.nodes;
      if (r.dead) dead++;
      if (!r.path) return;
      solved++;
      moveSum += r.path.length;
      // Replay the solution through the engine, checking everything on the way.
      let s = g;
      r.path.forEach((m, step) => {
        const where = `seed ${seed} step ${step}`;
        check(failures, canMove(s, m.src, m.target), `${where}: solver move rejected on replay`);
        check(failures, bruteLegal(s, m), `${where}: engine allowed an illegal move ${JSON.stringify(m)}`);
        const legal = allLegal(s);
        check(
          failures,
          hasLegalMove(s) === legal.length > 0,
          `${where}: hasLegalMove disagrees (${legal.length} moves)`,
        );
        if (seed <= 15) {
          // Exhaustive agreement with the independent rules on a few deals.
          const srcs: Source[] = [];
          s.cells.forEach((_, idx) => srcs.push({ kind: 'cell', idx }));
          s.columns.forEach((col, c) => col.forEach((_, i) => srcs.push({ kind: 'tableau', col: c, index: i })));
          const tgts: Target[] = [{ kind: 'foundation' }];
          for (let i = 0; i < CELL_COUNT; i++) tgts.push({ kind: 'cell', idx: i });
          for (let i = 0; i < COLUMN_COUNT; i++) tgts.push({ kind: 'tableau', col: i });
          for (const src of srcs)
            for (const target of tgts) {
              const ok =
                bruteLegal(s, { src, target }) &&
                !(src.kind === 'cell' && target.kind === 'cell' && src.idx === target.idx);
              if (ok !== canMove(s, src, target))
                failures.push(`${where}: canMove ${JSON.stringify(src)} -> ${JSON.stringify(target)} = ${!ok}`);
            }
        }
        const before = JSON.stringify(s);
        const n = applyMove(s, m.src, m.target);
        check(failures, JSON.stringify(s) === before, `${where}: applyMove mutated the previous state`);
        check(failures, n.moves === s.moves + 1, `${where}: move counter`);
        checkState(n, where, failures);
        check(
          failures,
          isWon(n) === (step === r.path!.length - 1),
          `${where}: isWon=${isWon(n)} at step ${step}/${r.path!.length}`,
        );
        s = n;
      });
    });
    // maxMovable formula spot checks.
    const g = createFreeCellGame();
    check(failures, maxMovable(g, false) === 5, 'maxMovable with 4 cells and no gaps should be 5');
    const g2 = { ...g, columns: g.columns.map((c, i) => (i < 2 ? [] : c)) };
    check(failures, maxMovable(g2, false) === 20 && maxMovable(g2, true) === 10, 'maxMovable with 2 gaps wrong');
    return {
      lines: [
        `${DEALS} deals checked (7/7/7/7/6/6/6/6, all face up)`,
        `solver solves ${pct(solved, DEALS)} (avg ${solved ? Math.round(moveSum / solved) : 0} moves incl. auto-moves, avg ${Math.round(nodeSum / DEALS)} nodes); proven dead ${dead}`,
      ],
      failures,
    };
  },
};

const sims: Sim[] = [solverSim];
export default sims;
