/**
 * Killer Sudoku's "watch a demo": a fixed easy puzzle and entries that the
 * cage sums make certain. Pure (no React) so scripts/sim can check each one.
 */
import { withSeed } from '../../lib/random';
import { generateKillerSudoku, KillerPuzzle } from './engine';

export const KILLER_DEMO_SEED = 24;

export type KillerReason =
  /** A one-cell cage: the digit is its sum. */
  | 'cage1'
  /** The cage's only combination of digits, minus what the cell's peers already use. */
  | 'combo'
  /** Every other cell of the cage is filled: the rest of the sum. */
  | 'rest'
  /** Plain Sudoku: every other digit is already in the row, column or box. */
  | 'single';

export interface KillerDemoMove {
  cell: number;
  value: number;
  reason: KillerReason;
  cage: number;
  /** 'combo': the only digit set that makes the sum. */
  combo?: number[];
  /** 'combo': combo digits ruled out because a peer already has them. */
  excluded?: number[];
}

export function killerDemoDeal(seed = KILLER_DEMO_SEED): KillerPuzzle {
  return withSeed(seed, () => generateKillerSudoku('easy'));
}

const rowOf = (i: number) => Math.floor(i / 9);
const colOf = (i: number) => i % 9;
const boxOf = (i: number) => Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);
export const isPeer = (a: number, b: number) =>
  a !== b && (rowOf(a) === rowOf(b) || colOf(a) === colOf(b) || boxOf(a) === boxOf(b));

/** Digits already used by the row, column or box of `idx`. */
export function peerDigits(board: number[], idx: number): Set<number> {
  const used = new Set<number>();
  for (let j = 0; j < 81; j++) if (board[j] && isPeer(idx, j)) used.add(board[j]);
  return used;
}

/** Every set of `size` distinct digits 1..9 adding up to `sum`. */
export function combinations(size: number, sum: number): number[][] {
  const out: number[][] = [];
  const rec = (from: number, left: number, acc: number[]) => {
    if (acc.length === size) {
      if (left === 0) out.push(acc.slice());
      return;
    }
    for (let d = from; d <= 9 && d <= left; d++) {
      acc.push(d);
      rec(d + 1, left - d, acc);
      acc.pop();
    }
  };
  rec(1, sum, []);
  return out;
}

function findMove(p: KillerPuzzle, board: number[], reason: KillerReason): KillerDemoMove | null {
  for (let i = 0; i < 81; i++) {
    if (board[i]) continue;
    const k = p.cageOf[i];
    const cage = p.cages[k];
    const empty = cage.cells.filter((c) => !board[c]);
    const filled = cage.cells.filter((c) => board[c]).map((c) => board[c]);
    let m: KillerDemoMove | null = null;
    if (reason === 'cage1' && cage.cells.length === 1) {
      m = { cell: i, value: cage.sum, reason, cage: k };
    } else if (reason === 'rest' && cage.cells.length > 1 && empty.length === 1) {
      m = { cell: i, value: cage.sum - filled.reduce((a, b) => a + b, 0), reason, cage: k };
    } else if (reason === 'combo' && cage.cells.length > 1 && filled.length === 0) {
      const combos = combinations(cage.cells.length, cage.sum);
      if (combos.length !== 1) continue;
      const peers = peerDigits(board, i);
      const left = combos[0].filter((d) => !peers.has(d));
      if (left.length !== 1) continue;
      m = { cell: i, value: left[0], reason, cage: k, combo: combos[0], excluded: combos[0].filter((d) => peers.has(d)) };
    } else if (reason === 'single') {
      const peers = peerDigits(board, i);
      const left = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => !peers.has(d));
      if (left.length === 1) m = { cell: i, value: left[0], reason, cage: k };
    }
    if (m && m.value === p.solution[i]) return m;
  }
  return null;
}

const ORDER: KillerReason[] = ['cage1', 'combo', 'rest', 'single'];

/** Up to `count` certain entries, trying to show a different reason each time. */
export function planKillerDemo(p: KillerPuzzle, count = 3): KillerDemoMove[] {
  const board = p.givens.slice();
  const plan: KillerDemoMove[] = [];
  for (let n = 0; n < count; n++) {
    const fresh = ORDER.filter((r) => !plan.some((m) => m.reason === r));
    let m: KillerDemoMove | null = null;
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
