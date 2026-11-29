/**
 * Killer Sudoku engine (pure logic, no React).
 *
 * - A full random 9x9 solution is built by randomized backtracking.
 * - The grid is partitioned into connected cages of 1..5 cells with no repeated
 *   digit inside a cage; each cage shows the sum of its digits.
 * - A solver that knows the cage sums counts solutions (up to 2). Givens are
 *   added from the cells where two solutions disagree until the puzzle is
 *   unique, so every generated round has exactly one answer.
 */

export type KillerDifficulty = 'easy' | 'hard';

export interface Cage {
  cells: number[];
  sum: number;
}

export interface KillerPuzzle {
  solution: number[];
  /** 0 = empty, otherwise a fixed given digit. */
  givens: number[];
  cages: Cage[];
  /** Cage index for each of the 81 cells. */
  cageOf: number[];
}

const N = 9;
const ALL = 0x1ff; // digits 1..9 as bits 0..8

const POP: number[] = [];
const SUM: number[] = [];
for (let m = 0; m < 512; m++) {
  let p = 0;
  let s = 0;
  for (let d = 0; d < 9; d++) {
    if (m & (1 << d)) {
      p++;
      s += d + 1;
    }
  }
  POP.push(p);
  SUM.push(s);
}

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const boxOf = (i: number) => Math.floor(Math.floor(i / 9) / 3) * 3 + Math.floor((i % 9) / 3);

function neighbors(i: number): number[] {
  const r = Math.floor(i / N);
  const c = i % N;
  const out: number[] = [];
  if (r > 0) out.push(i - N);
  if (r < N - 1) out.push(i + N);
  if (c > 0) out.push(i - 1);
  if (c < N - 1) out.push(i + 1);
  return out;
}

const UNITS: number[][] = [];
for (let k = 0; k < 9; k++) {
  UNITS.push(Array.from({ length: 9 }, (_, j) => k * 9 + j));
  UNITS.push(Array.from({ length: 9 }, (_, j) => j * 9 + k));
  UNITS.push(
    Array.from(
      { length: 9 },
      (_, j) => (Math.floor(k / 3) * 3 + Math.floor(j / 3)) * 9 + (k % 3) * 3 + (j % 3)
    )
  );
}

/* -------------------------------- Solution -------------------------------- */

function generateSolution(): number[] {
  const grid = new Array<number>(81).fill(0);
  const rows = new Array<number>(9).fill(0);
  const cols = new Array<number>(9).fill(0);
  const boxes = new Array<number>(9).fill(0);
  const fill = (i: number): boolean => {
    if (i === 81) return true;
    const r = Math.floor(i / 9);
    const c = i % 9;
    const b = boxOf(i);
    const digits = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const d of digits) {
      const bit = 1 << (d - 1);
      if ((rows[r] | cols[c] | boxes[b]) & bit) continue;
      grid[i] = d;
      rows[r] |= bit;
      cols[c] |= bit;
      boxes[b] |= bit;
      if (fill(i + 1)) return true;
      rows[r] &= ~bit;
      cols[c] &= ~bit;
      boxes[b] &= ~bit;
      grid[i] = 0;
    }
    return false;
  };
  fill(0);
  return grid;
}

/* --------------------------------- Cages ---------------------------------- */

function pickCageSize(): number {
  const r = Math.random();
  if (r < 0.06) return 1;
  if (r < 0.4) return 2;
  if (r < 0.75) return 3;
  if (r < 0.93) return 4;
  return 5;
}

function buildCages(solution: number[]): { cages: Cage[]; cageOf: number[] } {
  const cageOf = new Array<number>(81).fill(-1);
  const groups: number[][] = [];
  const order = shuffle(Array.from({ length: 81 }, (_, i) => i));

  for (const start of order) {
    if (cageOf[start] !== -1) continue;
    const id = groups.length;
    const cells = [start];
    cageOf[start] = id;
    let used = 1 << (solution[start] - 1);
    const target = pickCageSize();
    while (cells.length < target) {
      const options: number[] = [];
      for (const c of cells) {
        for (const n of neighbors(c)) {
          if (cageOf[n] === -1 && !(used & (1 << (solution[n] - 1))) && !options.includes(n)) {
            options.push(n);
          }
        }
      }
      if (!options.length) break;
      const next = options[Math.floor(Math.random() * options.length)];
      cells.push(next);
      cageOf[next] = id;
      used |= 1 << (solution[next] - 1);
    }
    groups.push(cells);
  }

  // Merge most single cells into a neighbouring cage so singles stay rare.
  for (let g = 0; g < groups.length; g++) {
    const cells = groups[g];
    if (cells.length !== 1 || Math.random() < 0.35) continue;
    const cell = cells[0];
    const bit = 1 << (solution[cell] - 1);
    for (const n of shuffle(neighbors(cell))) {
      const other = cageOf[n];
      if (other === g || groups[other].length >= 5) continue;
      const mask = groups[other].reduce((m, c) => m | (1 << (solution[c] - 1)), 0);
      if (mask & bit) continue;
      groups[other].push(cell);
      cageOf[cell] = other;
      groups[g] = [];
      break;
    }
  }

  const cages: Cage[] = [];
  const finalOf = new Array<number>(81).fill(-1);
  for (const cells of groups) {
    if (!cells.length) continue;
    const id = cages.length;
    cells.sort((a, b) => a - b);
    for (const c of cells) finalOf[c] = id;
    cages.push({ cells, sum: cells.reduce((s, c) => s + solution[c], 0) });
  }
  return { cages, cageOf: finalOf };
}

/* --------------------------------- Solver --------------------------------- */

interface SolveResult {
  count: number;
  solutions: number[][];
  aborted: boolean;
}

/**
 * Counts solutions up to `limit`, honouring rows, columns, boxes and cage
 * sums (digits distinct within a cage). Stops early after `maxNodes`.
 */
export function countSolutions(
  givens: number[],
  cages: Cage[],
  cageOf: number[],
  limit = 2,
  maxNodes = 300000
): SolveResult {
  const grid = givens.slice();
  const rows = new Array<number>(9).fill(0);
  const cols = new Array<number>(9).fill(0);
  const boxes = new Array<number>(9).fill(0);
  const cageUsed = new Array<number>(cages.length).fill(0);
  const cageCombos = cages.map((cage) => {
    const list: number[] = [];
    for (let m = 1; m < 512; m++) {
      if (POP[m] === cage.cells.length && SUM[m] === cage.sum) list.push(m);
    }
    return list;
  });

  for (let i = 0; i < 81; i++) {
    const d = grid[i];
    if (!d) continue;
    const bit = 1 << (d - 1);
    const r = Math.floor(i / 9);
    const c = i % 9;
    const b = boxOf(i);
    if ((rows[r] | cols[c] | boxes[b] | cageUsed[cageOf[i]]) & bit) {
      return { count: 0, solutions: [], aborted: false };
    }
    rows[r] |= bit;
    cols[c] |= bit;
    boxes[b] |= bit;
    cageUsed[cageOf[i]] |= bit;
  }

  const cageAllowed = (k: number) => {
    const used = cageUsed[k];
    let allowed = 0;
    for (const m of cageCombos[k]) if ((m & used) === used) allowed |= m;
    return allowed & ~used & ALL;
  };

  const result: SolveResult = { count: 0, solutions: [], aborted: false };
  const masks = new Array<number>(81).fill(0);
  let nodes = 0;

  const search = (): boolean => {
    if (++nodes > maxNodes) {
      result.aborted = true;
      return true;
    }
    let best = -1;
    let bestMask = 0;
    let bestCount = 10;
    const allowedCache = new Map<number, number>();
    for (let i = 0; i < 81; i++) {
      if (grid[i]) {
        masks[i] = 0;
        continue;
      }
      const k = cageOf[i];
      let ca = allowedCache.get(k);
      if (ca === undefined) {
        ca = cageAllowed(k);
        allowedCache.set(k, ca);
      }
      const mask = ca & ~(rows[Math.floor(i / 9)] | cols[i % 9] | boxes[boxOf(i)]);
      masks[i] = mask;
      const cnt = POP[mask];
      if (cnt === 0) return false;
      if (cnt < bestCount) {
        best = i;
        bestMask = mask;
        bestCount = cnt;
      }
    }
    if (best === -1) {
      result.count++;
      result.solutions.push(grid.slice());
      return result.count >= limit;
    }
    // Hidden singles: every digit missing from a unit must fit somewhere in it.
    if (bestCount > 1) {
      for (const unit of UNITS) {
        let placed = 0;
        let once = 0;
        let twice = 0;
        for (const i of unit) {
          if (grid[i]) {
            placed |= 1 << (grid[i] - 1);
            continue;
          }
          twice |= once & masks[i];
          once |= masks[i];
        }
        const missing = ALL & ~placed;
        if ((once & missing) !== missing) return false;
        const single = missing & once & ~twice;
        if (single) {
          const bit = single & -single;
          for (const i of unit) {
            if (!grid[i] && masks[i] & bit) {
              best = i;
              bestMask = bit;
              bestCount = 1;
              break;
            }
          }
          break;
        }
      }
    }
    const r = Math.floor(best / 9);
    const c = best % 9;
    const b = boxOf(best);
    const k = cageOf[best];
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << (d - 1);
      if (!(bestMask & bit)) continue;
      grid[best] = d;
      rows[r] |= bit;
      cols[c] |= bit;
      boxes[b] |= bit;
      cageUsed[k] |= bit;
      const stop = search();
      rows[r] &= ~bit;
      cols[c] &= ~bit;
      boxes[b] &= ~bit;
      cageUsed[k] &= ~bit;
      grid[best] = 0;
      if (stop) return true;
    }
    return false;
  };

  search();
  return result;
}

/* ------------------------------- Generator -------------------------------- */

function makeUnique(
  solution: number[],
  givens: number[],
  cages: Cage[],
  cageOf: number[]
): number[] | null {
  const g = givens.slice();
  for (let guard = 0; guard < 81; guard++) {
    const res = countSolutions(g, cages, cageOf, 2, 30000);
    if (res.aborted) {
      // Too open for the node budget: pin a random empty cell and retry.
      const empty = g.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
      if (!empty.length) return g;
      const pick = empty[Math.floor(Math.random() * empty.length)];
      g[pick] = solution[pick];
      continue;
    }
    if (res.count === 1) return g;
    if (res.count === 0) return null;
    // Two solutions: give a cell where they differ.
    const [a, b] = res.solutions;
    const diffs: number[] = [];
    for (let i = 0; i < 81; i++) if (a[i] !== b[i]) diffs.push(i);
    const pick = diffs[Math.floor(Math.random() * diffs.length)];
    g[pick] = solution[pick];
  }
  return g;
}

export function generateKillerSudoku(difficulty: KillerDifficulty): KillerPuzzle {
  if (difficulty === 'hard') {
    // Look for a partition that is unique with no givens at all.
    const started = Date.now();
    for (let a = 0; a < 40 && Date.now() - started < 800; a++) {
      const solution = generateSolution();
      const { cages, cageOf } = buildCages(solution);
      const empty = new Array<number>(81).fill(0);
      const res = countSolutions(empty, cages, cageOf, 2, 25000);
      if (!res.aborted && res.count === 1) return { solution, givens: empty, cages, cageOf };
    }
  }

  // Easy (or the rare hard fallback): start from some givens, then add givens
  // where two solutions disagree until the answer is unique.
  for (;;) {
    const solution = generateSolution();
    const { cages, cageOf } = buildCages(solution);
    const givens = new Array<number>(81).fill(0);
    const start = difficulty === 'easy' ? 14 : 0;
    for (const c of shuffle(Array.from({ length: 81 }, (_, i) => i)).slice(0, start)) {
      givens[c] = solution[c];
    }
    const unique = makeUnique(solution, givens, cages, cageOf);
    if (unique) return { solution, givens: unique, cages, cageOf };
  }
}

export function isSolved(board: number[], solution: number[]): boolean {
  for (let i = 0; i < 81; i++) if (board[i] !== solution[i]) return false;
  return true;
}
