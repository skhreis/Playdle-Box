/**
 * Sudoku's "watch a demo": a fixed easy puzzle and its first forced entries.
 * Pure (no React) so scripts/sim can check every entry is certain and correct.
 */
import { withSeed } from '../../lib/random';
import { generateSudoku, getRowColBox, SudokuPuzzle } from './generator';

export const SUDOKU_DEMO_SEED = 3;

export type SudokuUnit = 'row' | 'col' | 'box';

export interface SudokuDemoMove {
  cell: number;
  value: number;
  /** 'last': the only empty cell of `unit`; 'single': every other digit is already a peer. */
  reason: 'last' | 'single';
  unit?: SudokuUnit;
}

export function sudokuDemoDeal(seed = SUDOKU_DEMO_SEED): SudokuPuzzle {
  return withSeed(seed, () => generateSudoku('easy'));
}

/** The 9 cells of the given unit that contains `idx`. */
export function unitCells(unit: SudokuUnit, idx: number): number[] {
  const { row, col, box } = getRowColBox(idx);
  if (unit === 'row') return Array.from({ length: 9 }, (_, c) => row * 9 + c);
  if (unit === 'col') return Array.from({ length: 9 }, (_, r) => r * 9 + col);
  const r0 = Math.floor(box / 3) * 3;
  const c0 = (box % 3) * 3;
  return Array.from({ length: 9 }, (_, k) => (r0 + Math.floor(k / 3)) * 9 + c0 + (k % 3));
}

/** Digits not yet used by any row, column or box peer of an empty cell. */
export function sudokuCandidates(board: number[], idx: number): number[] {
  if (board[idx]) return [];
  const used = new Set<number>();
  for (const u of ['row', 'col', 'box'] as const) for (const j of unitCells(u, idx)) if (board[j]) used.add(board[j]);
  return [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => !used.has(d));
}

function findLast(board: number[]): SudokuDemoMove | null {
  for (const unit of ['row', 'col', 'box'] as const) {
    for (let k = 0; k < 9; k++) {
      // A representative cell of unit k.
      const rep = unit === 'row' ? k * 9 : unit === 'col' ? k : Math.floor(k / 3) * 27 + (k % 3) * 3;
      const cells = unitCells(unit, rep);
      const empty = cells.filter((i) => !board[i]);
      if (empty.length !== 1) continue;
      const have = new Set(cells.map((i) => board[i]));
      const value = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((d) => !have.has(d)) ?? 0;
      return { cell: empty[0], value, reason: 'last', unit };
    }
  }
  return null;
}

function findSingle(board: number[]): SudokuDemoMove | null {
  for (let i = 0; i < 81; i++) {
    if (board[i]) continue;
    // Skip cells that are also "last in a unit": the single is the lesson here.
    if ((['row', 'col', 'box'] as const).some((u) => unitCells(u, i).filter((j) => !board[j]).length === 1)) continue;
    const c = sudokuCandidates(board, i);
    if (c.length === 1) return { cell: i, value: c[0], reason: 'single' };
  }
  return null;
}

/** First a "last empty cell" entry, then cells with a single candidate. */
export function planSudokuDemo(p: SudokuPuzzle, count = 3): SudokuDemoMove[] {
  const board = p.puzzle.slice();
  const plan: SudokuDemoMove[] = [];
  for (let n = 0; n < count; n++) {
    const m = n === 0 ? (findLast(board) ?? findSingle(board)) : (findSingle(board) ?? findLast(board));
    if (!m || m.value !== p.solution[m.cell]) break;
    plan.push(m);
    board[m.cell] = m.value;
  }
  return plan;
}
