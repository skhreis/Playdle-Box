/**
 * Pyramid's "watch a demo": a fixed Easy deal and the opening moves to show
 * (a pair making 13, a King on its own, a draw and a pair with the waste).
 * Pure (no React) so scripts/sim can check the plan is always legal.
 */
import { withSeed } from '../../lib/random';
import {
  availableSources,
  canDraw,
  cardAt,
  createPyramidGame,
  draw,
  PyramidState,
  removeKing,
  removePair,
  Source,
} from './engine';

export const PYRAMID_DEMO_SEED = 1;

export type PyramidDemoMove =
  | { kind: 'pair'; a: Source; b: Source }
  | { kind: 'king'; src: Source }
  | { kind: 'draw' };

export function pyramidDemoDeal(): PyramidState {
  return withSeed(PYRAMID_DEMO_SEED, () => createPyramidGame('easy'));
}

/** The state after a planned move, or null if it is not legal there. */
export function applyPyramidDemoMove(s: PyramidState, m: PyramidDemoMove): PyramidState | null {
  if (m.kind === 'pair') return removePair(s, m.a, m.b);
  if (m.kind === 'king') return removeKing(s, m.src);
  return canDraw(s) ? draw(s) : null;
}

function findPair(s: PyramidState, withWaste: boolean): PyramidDemoMove | null {
  const srcs = availableSources(s);
  for (let i = 0; i < srcs.length; i++) {
    for (let j = i + 1; j < srcs.length; j++) {
      const usesWaste = srcs[i].kind === 'waste' || srcs[j].kind === 'waste';
      if (usesWaste !== withWaste) continue;
      if (removePair(s, srcs[i], srcs[j])) return { kind: 'pair', a: srcs[i], b: srcs[j] };
    }
  }
  return null;
}

function findKing(s: PyramidState): PyramidDemoMove | null {
  for (const src of availableSources(s)) {
    if (cardAt(s, src)?.rank === 13 && removeKing(s, src)) return { kind: 'king', src };
  }
  return null;
}

/**
 * Opening: a pyramid pair, a King (if one is uncovered), then draw until the
 * waste card pairs with the pyramid (at most 4 draws) and play that pair.
 */
export function planPyramidDemo(start: PyramidState): PyramidDemoMove[] {
  const plan: PyramidDemoMove[] = [];
  let s = start;
  const push = (m: PyramidDemoMove | null) => {
    if (!m) return false;
    const next = applyPyramidDemoMove(s, m);
    if (!next) return false;
    plan.push(m);
    s = next;
    return true;
  };
  push(findPair(s, false));
  push(findKing(s));
  for (let n = 0; n < 4; n++) {
    if (plan.some((m) => m.kind === 'draw') && push(findPair(s, true))) break;
    if (!push(canDraw(s) ? { kind: 'draw' } : null)) break;
  }
  // Only keep draws that led to a waste pair.
  while (plan.length && plan[plan.length - 1].kind === 'draw') plan.pop();
  return plan;
}
