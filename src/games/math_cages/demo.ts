/**
 * Math Cages' "watch a demo": a fixed 4×4 puzzle and entries that are
 * certain. Pure (no React) so scripts/sim can check each one.
 */
import { withSeed } from '../../lib/random';
import { cageSatisfied, generateMathCages, MathPuzzle } from './engine';

export const MATH_DEMO_SEED = 53;
export const MATH_DEMO_SIZE = 4;

export type MathReason =
  /** One-cell cage: its number is the answer. */
  | 'given'
  /** The cage rule alone leaves one digit for this cell. */
  | 'cage'
  /** The cage allows a few digits, the row and column rule out all but one. */
  | 'mixed'
  /** Last empty cell of a row or column. */
  | 'line';

export interface MathDemoMove {
  cell: number;
  value: number;
  reason: MathReason;
  cage: number;
  /** Digits the cage alone allows in this cell. */
  options: number[];
  /** 'line': which line has only this cell empty. */
  line?: 'row' | 'col';
}

export function mathDemoDeal(seed = MATH_DEMO_SEED): MathPuzzle {
  return withSeed(seed, () => generateMathCages(MATH_DEMO_SIZE));
}

/**
 * Digits the cage rule alone allows in `idx`, given the digits already in the
 * cage (cells of the cage that share a row or column must differ).
 */
export function cageOptions(p: MathPuzzle, board: number[], idx: number): number[] {
  const n = p.size;
  const cage = p.cages[p.cageOf[idx]];
  const pos = cage.cells.indexOf(idx);
  const vals = new Array<number>(cage.cells.length).fill(0);
  const found = new Set<number>();
  const rec = (k: number) => {
    if (k === cage.cells.length) {
      if (cageSatisfied(cage.op, cage.target, vals)) found.add(vals[pos]);
      return;
    }
    const fixed = board[cage.cells[k]];
    for (let d = fixed || 1; d <= (fixed || n); d++) {
      let ok = true;
      for (let j = 0; j < k; j++) {
        const a = cage.cells[j];
        const b = cage.cells[k];
        if (vals[j] === d && (Math.floor(a / n) === Math.floor(b / n) || a % n === b % n)) ok = false;
      }
      if (!ok) continue;
      vals[k] = d;
      rec(k + 1);
    }
  };
  rec(0);
  return [...found].sort((a, b) => a - b);
}

/** Digits already in the row or column of `idx`. */
export function lineDigits(p: MathPuzzle, board: number[], idx: number): Set<number> {
  const n = p.size;
  const used = new Set<number>();
  for (let j = 0; j < n * n; j++) {
    if (j === idx || !board[j]) continue;
    if (Math.floor(j / n) === Math.floor(idx / n) || j % n === idx % n) used.add(board[j]);
  }
  return used;
}

function findMove(p: MathPuzzle, board: number[], reason: MathReason): MathDemoMove | null {
  const n = p.size;
  for (let i = 0; i < n * n; i++) {
    if (board[i]) continue;
    const k = p.cageOf[i];
    const cage = p.cages[k];
    const options = cageOptions(p, board, i);
    const used = lineDigits(p, board, i);
    const left = options.filter((d) => !used.has(d));
    let m: MathDemoMove | null = null;
    if (reason === 'given' && cage.op === '=') {
      m = { cell: i, value: cage.target, reason, cage: k, options };
    } else if (reason === 'cage' && cage.op !== '=' && options.length === 1) {
      m = { cell: i, value: options[0], reason, cage: k, options };
    } else if (reason === 'mixed' && cage.op !== '=' && options.length > 1 && left.length === 1) {
      m = { cell: i, value: left[0], reason, cage: k, options };
    } else if (reason === 'line') {
      const r = Math.floor(i / n);
      const c = i % n;
      const rowEmpty = Array.from({ length: n }, (_, x) => r * n + x).filter((j) => !board[j]).length;
      const colEmpty = Array.from({ length: n }, (_, y) => y * n + c).filter((j) => !board[j]).length;
      if (rowEmpty === 1 || colEmpty === 1) {
        const missing = Array.from({ length: n }, (_, d) => d + 1).filter((d) => !used.has(d));
        if (missing.length === 1) {
          m = { cell: i, value: missing[0], reason, cage: k, options, line: rowEmpty === 1 ? 'row' : 'col' };
        }
      }
    }
    if (m && m.value === p.solution[i]) return m;
  }
  return null;
}

const ORDER: MathReason[] = ['given', 'cage', 'mixed', 'line'];

/** Up to `count` certain entries, trying to show a different reason each time. */
export function planMathDemo(p: MathPuzzle, count = 3): MathDemoMove[] {
  const board = new Array<number>(p.size * p.size).fill(0);
  const plan: MathDemoMove[] = [];
  for (let s = 0; s < count; s++) {
    const fresh = ORDER.filter((r) => !plan.some((m) => m.reason === r));
    let m: MathDemoMove | null = null;
    for (const r of [...fresh, ...ORDER]) {
      m = findMove(p, board, r);
      if (m) break;
    }
    if (!m) break;
    plan.push(m);
    board[m.cell] = m.value;
  }
  return plan;
}
