/**
 * Checkers' "watch a demo": a fixed, hand-set position and the opening moves
 * to show (a diagonal step, a forced jump, then crowning a king).
 * Pure (no React) so scripts/sim can check the plan is always legal.
 *
 * The AI's replies during the demo are seeded too (`checkersDemoAiMove`), so
 * the whole sequence is known in advance.
 */
import { withSeed } from '../../lib/random';
import { AI_DEPTH, applyMove, Board, chooseAiMove, legalMoves, Move, rowOf, SIZE } from './engine';

export const CHECKERS_DEMO_SEED = 7;

const at = (r: number, c: number) => r * SIZE + c;

/**
 * Your man on 35 can step up to 28, where the AI man on 19 is trapped
 * (both its escape squares are covered) and can then be jumped. The jump lands
 * one row from the top, so the next move crowns it.
 */
export function checkersDemoBoard(): Board {
  const b: Board = new Array(64).fill(0);
  // Player (moves up)
  for (const [r, c] of [
    [4, 3],
    [3, 2],
    [4, 1],
    [4, 5],
    [6, 1],
    [6, 5],
    [7, 0],
    [5, 6],
  ]) {
    b[at(r, c)] = 1;
  }
  // AI (moves down)
  for (const [r, c] of [
    [2, 3],
    [1, 4],
    [1, 6],
    [0, 7],
  ]) {
    b[at(r, c)] = -1;
  }
  return b;
}

/** The AI's reply during the demo: easy depth, seeded by the ply. */
export function checkersDemoAiMove(board: Board, ply: number): Move | null {
  return withSeed(CHECKERS_DEMO_SEED + ply * 101, () => chooseAiMove(board, AI_DEPTH.easy));
}

export type DemoKind = 'step' | 'jump' | 'crown';

export interface CheckersDemoMove {
  move: Move;
  kind: DemoKind;
}

const dest = (m: Move) => m.path[m.path.length - 1];
const crowns = (b: Board, m: Move) => b[m.from] === 1 && rowOf(dest(m)) === 0;

export function sameMove(a: Move, b: Move): boolean {
  return a.from === b.from && a.path.length === b.path.length && a.path.every((x, i) => x === b.path[i]);
}

/**
 * Up to `count` player moves, each followed by the seeded AI reply.
 * Preference: crown, then the capture closest to the top, then the step that
 * sets up the most captures for next turn.
 */
export function planCheckersDemo(start: Board, count = 3): CheckersDemoMove[] {
  const plan: CheckersDemoMove[] = [];
  let b = start;
  for (let n = 0; n < count; n++) {
    const moves = legalMoves(b, 1);
    if (moves.length === 0) break;
    let best: Move | null = null;
    let bestScore = -Infinity;
    for (const m of moves) {
      let v = 0;
      if (crowns(b, m)) v += 100;
      if (m.captures.length) v += 50 + m.captures.length * 10 - rowOf(dest(m));
      else {
        const after = applyMove(b, m);
        const reply = checkersDemoAiMove(after, n);
        const next = reply ? applyMove(after, reply) : after;
        v += legalMoves(next, 1).filter((x) => x.captures.length).length * 5;
      }
      if (v > bestScore) {
        bestScore = v;
        best = m;
      }
    }
    if (!best) break;
    const kind: DemoKind = crowns(b, best) ? 'crown' : best.captures.length ? 'jump' : 'step';
    plan.push({ move: best, kind });
    b = applyMove(b, best);
    const reply = checkersDemoAiMove(b, n);
    if (!reply) break;
    b = applyMove(b, reply);
  }
  return plan;
}
