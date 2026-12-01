/**
 * Spider's "watch a demo": a fixed 1-suit deal and the opening moves to show.
 * Pure (no React) so scripts/sim can check the plan is always legal.
 */
import { withSeed } from '../../lib/random';
import { applyMove, canMove, createSpiderGame, SpiderState } from './engine';

export const SPIDER_DEMO_SEED = 11;

export interface SpiderDemoMove {
  from: number;
  index: number;
  to: number;
}

export function spiderDemoDeal(): SpiderState {
  return withSeed(SPIDER_DEMO_SEED, () => createSpiderGame(1));
}

/** Best-looking moves first: same suit, then moves that uncover a card. */
function score(s: SpiderState, m: SpiderDemoMove): number {
  const src = s.columns[m.from];
  const dst = s.columns[m.to];
  let v = 0;
  if (dst.length > 0 && dst[dst.length - 1].suit === src[m.index].suit) v += 2;
  if (m.index > 0 && src[m.index - 1].faceUp === false) v += 3;
  if (dst.length === 0) v -= 4;
  return v;
}

export function planSpiderDemo(start: SpiderState, count = 3): SpiderDemoMove[] {
  const plan: SpiderDemoMove[] = [];
  let s = start;
  for (let n = 0; n < count; n++) {
    let best: SpiderDemoMove | null = null;
    let bestScore = -Infinity;
    for (let from = 0; from < s.columns.length; from++) {
      const col = s.columns[from];
      for (let index = 0; index < col.length; index++) {
        if (col[index].faceUp === false) continue;
        for (let to = 0; to < s.columns.length; to++) {
          if (!canMove(s, from, index, to)) continue;
          const m = { from, index, to };
          const v = score(s, m);
          if (v > bestScore) {
            bestScore = v;
            best = m;
          }
        }
      }
    }
    if (!best) break;
    plan.push(best);
    s = applyMove(s, best.from, best.index, best.to);
  }
  return plan;
}
