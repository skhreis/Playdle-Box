/**
 * Reversi's "watch a demo": a fixed early-game position and the moves to show
 * (a sandwich that flips discs, then grabbing a corner).
 * Pure (no React) so scripts/sim can check the plan is always legal.
 *
 * The position is a seeded random opening; the AI's replies during the demo
 * are seeded too (`reversiDemoAiMove`), so the whole sequence is known.
 */
import { withSeed } from '../../lib/random';
import { applyMove, Board, chooseAiMove, flipsFor, initialBoard, legalMoves, Side } from './engine';

export const REVERSI_DEMO_SEED = 26;
/** Plies of random opening played before the demo starts (even: your turn). */
export const REVERSI_DEMO_PLIES = 10;

export const CORNERS = [0, 7, 56, 63];

export function reversiDemoBoard(seed = REVERSI_DEMO_SEED, plies = REVERSI_DEMO_PLIES): Board {
  return withSeed(seed, () => {
    let b = initialBoard();
    let side: Side = 1;
    for (let i = 0; i < plies; i++) {
      const moves = legalMoves(b, side);
      if (moves.length === 0) break;
      b = applyMove(b, moves[Math.floor(Math.random() * moves.length)], side).board;
      side = side === 1 ? -1 : 1;
    }
    return b;
  });
}

/** The AI's reply during the demo: easy (greedy), seeded by the ply. */
export function reversiDemoAiMove(board: Board, ply: number): number | null {
  return withSeed(REVERSI_DEMO_SEED + ply * 101, () => chooseAiMove(board, 'easy'));
}

export interface ReversiDemoMove {
  sq: number;
  flips: number[];
  corner: boolean;
}

/**
 * Up to `count` player moves, each followed by the seeded AI reply.
 * A corner is always taken; otherwise the move flipping the most discs that
 * does not hand the AI a corner.
 */
export function planReversiDemo(start: Board, count = 2): ReversiDemoMove[] {
  const plan: ReversiDemoMove[] = [];
  let b = start;
  for (let n = 0; n < count; n++) {
    const moves = legalMoves(b, 1);
    if (moves.length === 0) break;
    let best = -1;
    let bestScore = -Infinity;
    for (const sq of moves) {
      let v = flipsFor(b, sq, 1).length;
      if (CORNERS.includes(sq)) v += 100;
      const after = applyMove(b, sq, 1).board;
      if (legalMoves(after, -1).some((m) => CORNERS.includes(m))) v -= 50;
      if (v > bestScore) {
        bestScore = v;
        best = sq;
      }
    }
    const flips = flipsFor(b, best, 1);
    plan.push({ sq: best, flips, corner: CORNERS.includes(best) });
    b = applyMove(b, best, 1).board;
    const reply = reversiDemoAiMove(b, n);
    if (reply !== null) b = applyMove(b, reply, -1).board;
  }
  return plan;
}
