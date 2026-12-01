/**
 * Mahjong's "watch a demo": a fixed Quick 72 deal, a tile that is not free
 * (to show what "free" means) and two matching free pairs to remove.
 * Pure (no React) so scripts/sim can check the plan is always legal.
 */
import { withSeed } from '../../lib/random';
import { createDeal, Deal, freeTiles, isFree, matchKey } from './engine';

export const MAHJONG_DEMO_SEED = 1;

export interface MahjongDemoPlan {
  /** A tile that cannot be taken yet (covered, or blocked on both sides). */
  blocked: number;
  /** Matching free pairs, removed in order. */
  pairs: [number, number][];
}

export function mahjongDemoDeal(transposed: boolean): Deal {
  return withSeed(MAHJONG_DEMO_SEED + (transposed ? 1000 : 0), () => createDeal('quick', transposed));
}

/** True when tiles a and b can be removed together right now. */
export function canMatch(deal: Deal, present: boolean[], a: number, b: number): boolean {
  return (
    a !== b &&
    isFree(a, present, deal) &&
    isFree(b, present, deal) &&
    matchKey(deal.tiles[a].face) === matchKey(deal.tiles[b].face)
  );
}

/** Free matching pairs, highest tiles first (clearing stacks early helps). */
function freePairs(deal: Deal, present: boolean[]): [number, number][] {
  const free = freeTiles(deal, present);
  const out: [number, number][] = [];
  for (let i = 0; i < free.length; i++) {
    for (let j = i + 1; j < free.length; j++) {
      if (canMatch(deal, present, free[i], free[j])) out.push([free[i], free[j]]);
    }
  }
  const height = (p: [number, number]) => deal.tiles[p[0]].z + deal.tiles[p[1]].z;
  return out.sort((p, q) => height(q) - height(p));
}

/** A tile blocked on both sides in the bottom layer, near the middle row. */
function pickBlocked(deal: Deal, present: boolean[]): number {
  const ys = deal.tiles.map((t) => t.y);
  const midY = (Math.min(...ys) + Math.max(...ys)) / 2;
  let best = -1;
  let bestD = Infinity;
  deal.tiles.forEach((t, i) => {
    if (t.z !== 0 || isFree(i, present, deal) || deal.above[i].some((j) => present[j])) return;
    const d = Math.abs(t.y - midY);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

export function planMahjongDemo(deal: Deal, count = 2): MahjongDemoPlan {
  const present = deal.tiles.map(() => true);
  const blocked = pickBlocked(deal, present);
  const pairs: [number, number][] = [];
  for (let n = 0; n < count; n++) {
    const pair = freePairs(deal, present)[0];
    if (!pair) break;
    pairs.push(pair);
    present[pair[0]] = false;
    present[pair[1]] = false;
  }
  return { blocked, pairs };
}
