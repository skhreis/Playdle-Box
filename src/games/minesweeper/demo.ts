/**
 * Minesweeper's "watch a demo": a fixed Easy minefield and the opening to
 * show (a safe first tap, flagging a certain mine, then opening a cell that
 * the flag proves safe). Pure (no React) so scripts/sim can check it.
 */
import { withSeed } from '../../lib/random';
import { createMineBoard, MineBoard, mineConfig, neighbors, revealCell, toggleFlag } from './engine';

export const MINES_DEMO_SEED = 1;
/** First tap: the centre of the 9x9 board. */
export const MINES_DEMO_FIRST = 40;

/** Mines already placed (as the first tap at MINES_DEMO_FIRST would place them), nothing opened. */
export function minesDemoBoard(): MineBoard {
  const placed = withSeed(MINES_DEMO_SEED, () =>
    revealCell(createMineBoard(mineConfig('easy', false)), MINES_DEMO_FIRST)
  ).board;
  const n = placed.rows * placed.cols;
  return { ...placed, revealed: new Array(n).fill(false), delay: new Array(n).fill(0), exploded: -1 };
}

export type MinesDemoMove =
  | { kind: 'open'; idx: number }
  /** `clue` is the number that proves `idx` is a mine. */
  | { kind: 'flag'; idx: number; clue: number }
  /** `clue` is the number whose mine is already flagged, so `idx` is safe. */
  | { kind: 'safe'; idx: number; clue: number };

const hiddenAround = (b: MineBoard, i: number) =>
  neighbors(i, b.rows, b.cols).filter((j) => !b.revealed[j] && !b.flagged[j]);
const flagsAround = (b: MineBoard, i: number) =>
  neighbors(i, b.rows, b.cols).filter((j) => b.flagged[j]).length;

/** A number with exactly as many hidden neighbours as missing mines (prefers a lone "1"). */
function findCertainMine(b: MineBoard): { idx: number; clue: number } | null {
  let best: { idx: number; clue: number; score: number } | null = null;
  for (let i = 0; i < b.revealed.length; i++) {
    if (!b.revealed[i] || b.adj[i] === 0) continue;
    const hidden = hiddenAround(b, i);
    if (hidden.length === 0 || hidden.length !== b.adj[i] - flagsAround(b, i)) continue;
    const score = (b.adj[i] === 1 ? 10 : 0) - hidden.length;
    if (!best || score > best.score) best = { idx: hidden[0], clue: i, score };
  }
  return best && { idx: best.idx, clue: best.clue };
}

/** A number touching `flag` whose mines are all flagged, with a hidden cell left: that cell is safe. */
function findSafe(b: MineBoard, flag: number): { idx: number; clue: number } | null {
  for (const i of neighbors(flag, b.rows, b.cols)) {
    if (!b.revealed[i] || b.adj[i] === 0) continue;
    if (flagsAround(b, i) !== b.adj[i]) continue;
    const hidden = hiddenAround(b, i);
    if (hidden.length) return { idx: hidden[0], clue: i };
  }
  return null;
}

export function planMinesDemo(start: MineBoard): MinesDemoMove[] {
  const plan: MinesDemoMove[] = [{ kind: 'open', idx: MINES_DEMO_FIRST }];
  let b = revealCell(start, MINES_DEMO_FIRST).board;
  const mine = findCertainMine(b);
  if (!mine) return plan;
  plan.push({ kind: 'flag', ...mine });
  b = toggleFlag(b, mine.idx);
  const safe = findSafe(b, mine.idx);
  if (safe) plan.push({ kind: 'safe', ...safe });
  return plan;
}
