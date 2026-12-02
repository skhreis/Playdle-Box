/**
 * Math Cages engine (pure logic, no React).
 *
 * The solution is a random Latin square (each digit 1..N once per row and
 * column). The grid is split into connected cages; each cage has a target and
 * an operator. Subtraction and division only appear on 2-cell cages, single
 * cells just show their digit. A solver counts solutions (up to 2) and the
 * generator keeps regenerating until the puzzle has exactly one answer.
 */

export type CageOp = '+' | '-' | '*' | '/' | '=';

export interface MathCage {
  cells: number[];
  op: CageOp;
  target: number;
}

export interface MathPuzzle {
  size: number;
  solution: number[];
  cages: MathCage[];
  cageOf: number[];
}

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function neighbors(i: number, n: number): number[] {
  const r = Math.floor(i / n);
  const c = i % n;
  const out: number[] = [];
  if (r > 0) out.push(i - n);
  if (r < n - 1) out.push(i + n);
  if (c > 0) out.push(i - 1);
  if (c < n - 1) out.push(i + 1);
  return out;
}

function latinSquare(n: number): number[] {
  const grid = new Array<number>(n * n).fill(0);
  const rows = new Array<number>(n).fill(0);
  const cols = new Array<number>(n).fill(0);
  const fill = (i: number): boolean => {
    if (i === n * n) return true;
    const r = Math.floor(i / n);
    const c = i % n;
    for (const d of shuffle(Array.from({ length: n }, (_, k) => k + 1))) {
      const bit = 1 << d;
      if ((rows[r] | cols[c]) & bit) continue;
      grid[i] = d;
      rows[r] |= bit;
      cols[c] |= bit;
      if (fill(i + 1)) return true;
      rows[r] &= ~bit;
      cols[c] &= ~bit;
    }
    grid[i] = 0;
    return false;
  };
  fill(0);
  return grid;
}

function pickSize(n: number): number {
  const r = Math.random();
  const max = n <= 4 ? 3 : 4;
  if (r < 0.1) return 1;
  if (r < 0.55) return 2;
  if (r < 0.88) return 3;
  return max;
}

function assignOp(values: number[]): { op: CageOp; target: number } {
  if (values.length === 1) return { op: '=', target: values[0] };
  if (values.length === 2) {
    const hi = Math.max(values[0], values[1]);
    const lo = Math.min(values[0], values[1]);
    const r = Math.random();
    if (hi % lo === 0 && r < 0.4) return { op: '/', target: hi / lo };
    if (r < 0.6) return { op: '-', target: hi - lo };
    if (r < 0.8) return { op: '+', target: hi + lo };
    return { op: '*', target: hi * lo };
  }
  if (Math.random() < 0.55) return { op: '+', target: values.reduce((a, b) => a + b, 0) };
  return { op: '*', target: values.reduce((a, b) => a * b, 1) };
}

function buildCages(solution: number[], n: number): { cages: MathCage[]; cageOf: number[] } {
  const cageOf = new Array<number>(n * n).fill(-1);
  const groups: number[][] = [];
  for (const start of shuffle(Array.from({ length: n * n }, (_, i) => i))) {
    if (cageOf[start] !== -1) continue;
    const id = groups.length;
    const cells = [start];
    cageOf[start] = id;
    const target = pickSize(n);
    while (cells.length < target) {
      const options: number[] = [];
      for (const c of cells) {
        for (const nb of neighbors(c, n)) {
          if (cageOf[nb] === -1 && !options.includes(nb)) options.push(nb);
        }
      }
      if (!options.length) break;
      const next = options[Math.floor(Math.random() * options.length)];
      cells.push(next);
      cageOf[next] = id;
    }
    groups.push(cells);
  }
  // Fold leftover single cells into a neighbouring cage when there is room.
  const maxSize = n <= 4 ? 3 : 4;
  for (let g = 0; g < groups.length; g++) {
    if (groups[g].length !== 1 || Math.random() < 0.3) continue;
    const cell = groups[g][0];
    for (const nb of shuffle(neighbors(cell, n))) {
      const other = cageOf[nb];
      if (other === g || groups[other].length >= maxSize) continue;
      groups[other].push(cell);
      cageOf[cell] = other;
      groups[g] = [];
      break;
    }
  }
  const kept = groups.filter((cells) => cells.length > 0);
  kept.forEach((cells, id) => cells.forEach((c) => (cageOf[c] = id)));
  const cages = kept.map((cells) => {
    cells.sort((a, b) => a - b);
    return { cells, ...assignOp(cells.map((c) => solution[c])) };
  });
  return { cages, cageOf };
}

/** True when a full set of cage values meets the cage rule. */
export function cageSatisfied(op: CageOp, target: number, values: number[]): boolean {
  switch (op) {
    case '=':
      return values[0] === target;
    case '+':
      return values.reduce((a, b) => a + b, 0) === target;
    case '*':
      return values.reduce((a, b) => a * b, 1) === target;
    case '-':
      return Math.abs(values[0] - values[1]) === target;
    case '/': {
      const hi = Math.max(values[0], values[1]);
      const lo = Math.min(values[0], values[1]);
      return hi === lo * target;
    }
  }
}

/** Counts solutions up to `limit` (row/column Latin rule plus cage rules). */
export function countSolutions(
  n: number,
  cages: MathCage[],
  cageOf: number[],
  limit = 2,
  maxNodes = 200000
): { count: number; aborted: boolean } {
  // Every valid digit tuple per cage (cells sharing a row/column must differ).
  const tuples = cages.map((cage) => {
    const out: number[][] = [];
    const vals = new Array<number>(cage.cells.length).fill(0);
    const rec = (k: number) => {
      if (k === cage.cells.length) {
        if (cageSatisfied(cage.op, cage.target, vals)) out.push(vals.slice());
        return;
      }
      for (let d = 1; d <= n; d++) {
        let ok = true;
        for (let j = 0; j < k; j++) {
          if (vals[j] !== d) continue;
          const a = cage.cells[j];
          const b = cage.cells[k];
          if (Math.floor(a / n) === Math.floor(b / n) || a % n === b % n) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
        vals[k] = d;
        rec(k + 1);
      }
    };
    rec(0);
    return out;
  });
  const posInCage = new Array<number>(n * n).fill(0);
  cages.forEach((cage) => cage.cells.forEach((c, j) => (posInCage[c] = j)));

  const grid = new Array<number>(n * n).fill(0);
  const rows = new Array<number>(n).fill(0);
  const cols = new Array<number>(n).fill(0);
  let nodes = 0;
  let count = 0;
  let aborted = false;

  const cellMask = (i: number): number => {
    const k = cageOf[i];
    const cage = cages[k];
    let allowed = 0;
    for (const t of tuples[k]) {
      let ok = true;
      for (let j = 0; j < cage.cells.length; j++) {
        const v = grid[cage.cells[j]];
        if (v && v !== t[j]) {
          ok = false;
          break;
        }
      }
      if (ok) allowed |= 1 << t[posInCage[i]];
    }
    return allowed & ~(rows[Math.floor(i / n)] | cols[i % n]);
  };

  const search = (): boolean => {
    if (++nodes > maxNodes) {
      aborted = true;
      return true;
    }
    let best = -1;
    let bestMask = 0;
    let bestCount = 99;
    for (let i = 0; i < n * n; i++) {
      if (grid[i]) continue;
      const m = cellMask(i);
      let cnt = 0;
      for (let d = 1; d <= n; d++) if (m & (1 << d)) cnt++;
      if (cnt === 0) return false;
      if (cnt < bestCount) {
        best = i;
        bestMask = m;
        bestCount = cnt;
        if (cnt === 1) break;
      }
    }
    if (best === -1) {
      count++;
      return count >= limit;
    }
    const r = Math.floor(best / n);
    const c = best % n;
    for (let d = 1; d <= n; d++) {
      const bit = 1 << d;
      if (!(bestMask & bit)) continue;
      grid[best] = d;
      rows[r] |= bit;
      cols[c] |= bit;
      const stop = search();
      rows[r] &= ~bit;
      cols[c] &= ~bit;
      grid[best] = 0;
      if (stop) return true;
    }
    return false;
  };
  search();
  return { count, aborted };
}

export function generateMathCages(size: number): MathPuzzle {
  let last: MathPuzzle | null = null;
  for (let attempt = 0; attempt < 400; attempt++) {
    const solution = latinSquare(size);
    const { cages, cageOf } = buildCages(solution, size);
    last = { size, solution, cages, cageOf };
    // Too many lone given-like cells make the puzzle trivial.
    const singles = cages.filter((c) => c.cells.length === 1).length;
    if (singles > Math.floor(size / 2) && attempt < 300) continue;
    const res = countSolutions(size, cages, cageOf);
    if (!res.aborted && res.count === 1) return last;
  }
  // Safety net (practically unreachable): split every cage into single cells
  // so the puzzle is trivially unique rather than ambiguous.
  const p = last as MathPuzzle;
  const cages: MathCage[] = p.solution.map((v, i) => ({ cells: [i], op: '=', target: v }));
  return { ...p, cages, cageOf: p.solution.map((_, i) => i) };
}

export function opSymbol(op: CageOp): string {
  switch (op) {
    case '+':
      return '+';
    case '-':
      return '−';
    case '*':
      return '×';
    case '/':
      return '÷';
    default:
      return '';
  }
}
