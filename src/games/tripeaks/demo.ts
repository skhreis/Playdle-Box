/**
 * Tri Peaks' "watch a demo": a fixed Easy deal and the opening moves to show
 * (two cards one rank up / down in a row, a draw, and a play off the new card).
 * Pure (no React) so scripts/sim can check the plan is always legal.
 */
import { withSeed } from '../../lib/random';
import { canPlay, createTriPeaksGame, draw, hasPlay, play, TABLEAU_SIZE, TriPeaksState } from './engine';

export const TRIPEAKS_DEMO_SEED = 6;

export type TriPeaksDemoMove = { kind: 'play'; index: number } | { kind: 'draw' };

export function triPeaksDemoDeal(): TriPeaksState {
  return withSeed(TRIPEAKS_DEMO_SEED, () => createTriPeaksGame('easy'));
}

/** The state after a planned move, or null if it is not legal there. */
export function applyTriPeaksDemoMove(s: TriPeaksState, m: TriPeaksDemoMove): TriPeaksState | null {
  if (m.kind === 'play') return play(s, m.index);
  return s.stock.length > 0 ? draw(s) : null;
}

/** A playable card, preferring one that leaves another play open. */
function bestPlay(s: TriPeaksState): TriPeaksDemoMove | null {
  let fallback: TriPeaksDemoMove | null = null;
  for (let i = 0; i < TABLEAU_SIZE; i++) {
    if (!canPlay(s, i)) continue;
    if (hasPlay(play(s, i)!)) return { kind: 'play', index: i };
    fallback ??= { kind: 'play', index: i };
  }
  return fallback;
}

/** Up to two plays, then a draw and a play off the drawn card. */
export function planTriPeaksDemo(start: TriPeaksState): TriPeaksDemoMove[] {
  const plan: TriPeaksDemoMove[] = [];
  let s = start;
  const push = (m: TriPeaksDemoMove | null) => {
    const next = m && applyTriPeaksDemoMove(s, m);
    if (!m || !next) return false;
    plan.push(m);
    s = next;
    return true;
  };
  for (let n = 0; n < 2; n++) if (!push(bestPlay(s))) break;
  // Draw only once nothing fits, so the lesson is "draw when stuck".
  if (!hasPlay(s) && push({ kind: 'draw' })) {
    if (!push(bestPlay(s))) plan.pop();
  }
  return plan;
}
