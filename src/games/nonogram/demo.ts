/**
 * Nonogram's "watch a demo": a fixed 5×5 picture and the first lines that its
 * clues settle on their own. Pure (no React) so scripts/sim can check them.
 */
import { withSeed } from '../../lib/random';
import { Cell, generateNonogram, lineClue, NonoPuzzle, sameClue, solveLine } from './engine';

export const NONO_DEMO_SEED = 2;
export const NONO_DEMO_SIZE = 5;

export type NonoReason =
  /** Blocks plus one gap between each exactly fill the line. */
  | 'full'
  /** However the block slides, these cells are always covered. */
  | 'overlap'
  /** The line's blocks are all filled already: the rest stays empty. */
  | 'done';

export interface NonoDemoMove {
  line: 'row' | 'col';
  index: number;
  reason: NonoReason;
  fills: number[];
  crosses: number[];
}

export function nonoDemoDeal(seed = NONO_DEMO_SEED): NonoPuzzle {
  return withSeed(seed, () => generateNonogram(NONO_DEMO_SIZE));
}

export function lineCells(size: number, line: 'row' | 'col', index: number): number[] {
  return Array.from({ length: size }, (_, k) => (line === 'row' ? index * size + k : k * size + index));
}

export function clueOf(p: NonoPuzzle, line: 'row' | 'col', index: number): number[] {
  return line === 'row' ? p.rowClues[index] : p.colClues[index];
}

/** Cells a line's clue fixes with no other information. */
export function fixedByClue(p: NonoPuzzle, line: 'row' | 'col', index: number): Cell[] | null {
  return solveLine(clueOf(p, line, index), new Array<Cell>(p.size).fill(-1));
}

/** Known state: 1 filled, 0 crossed, -1 untouched. */
function candidate(p: NonoPuzzle, known: Cell[], line: 'row' | 'col', index: number, reason: NonoReason): NonoDemoMove | null {
  const cells = lineCells(p.size, line, index);
  const clue = clueOf(p, line, index);
  const cur = cells.map((i) => known[i]);
  let res: Cell[] | null = null;
  if (reason === 'full') {
    if (!clue.length || clue.reduce((a, b) => a + b, 0) + clue.length - 1 !== p.size) return null;
    res = fixedByClue(p, line, index);
  } else if (reason === 'overlap') {
    if (!clue.length || clue.reduce((a, b) => a + b, 0) + clue.length - 1 === p.size) return null;
    res = fixedByClue(p, line, index);
  } else {
    // Done: what is filled already spells the clue (counting untouched as empty).
    if (!sameClue(lineClue(cur.map((v) => v === 1)), clue)) return null;
    res = cur.map((v) => (v === 1 ? 1 : 0));
  }
  if (!res) return null;
  const fills: number[] = [];
  const crosses: number[] = [];
  cells.forEach((i, k) => {
    if (cur[k] !== -1 || res![k] === -1) return;
    if (res![k] === 1) fills.push(i);
    else crosses.push(i);
  });
  // 'overlap' shows filled cells only; a 'done' move is all crosses.
  if (reason === 'overlap' && !fills.length) return null;
  if (reason === 'done' && (!crosses.length || fills.length)) return null;
  if (!fills.length && !crosses.length) return null;
  return { line, index, reason, fills, crosses: reason === 'overlap' ? [] : crosses };
}

function best(p: NonoPuzzle, known: Cell[], reason: NonoReason): NonoDemoMove | null {
  let pick: NonoDemoMove | null = null;
  for (const line of ['row', 'col'] as const) {
    for (let index = 0; index < p.size; index++) {
      const m = candidate(p, known, line, index, reason);
      if (!m) continue;
      const ok =
        m.fills.every((i) => p.solution[i]) && m.crosses.every((i) => !p.solution[i]);
      if (!ok) continue;
      if (!pick || m.fills.length + m.crosses.length > pick.fills.length + pick.crosses.length) pick = m;
    }
  }
  return pick;
}

/** A full line, then a slide overlap (or another full line), then crosses on a finished line. */
export function planNonoDemo(p: NonoPuzzle): NonoDemoMove[] {
  const known: Cell[] = new Array<Cell>(p.size * p.size).fill(-1);
  const plan: NonoDemoMove[] = [];
  const wants: NonoReason[][] = [['full', 'overlap'], ['overlap', 'full'], ['done', 'full', 'overlap']];
  for (const want of wants) {
    let m: NonoDemoMove | null = null;
    for (const r of want) {
      m = best(p, known, r);
      if (m) break;
    }
    if (!m) break;
    plan.push(m);
    for (const i of m.fills) known[i] = 1;
    for (const i of m.crosses) known[i] = 0;
  }
  return plan;
}
