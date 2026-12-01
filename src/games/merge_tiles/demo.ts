/**
 * Merge Tiles' "watch a demo": a fixed 4x4 start and the first slides to show
 * (tiles slide, equal tiles merge, the big tile stays in a corner).
 * Pure (no React) so scripts/sim can check it.
 *
 * The tile that appears after each demo slide is seeded too
 * (`mergeDemoSpawn`), so the whole sequence is known in advance.
 */
import { withSeed } from '../../lib/random';
import { Direction, move, MoveResult, newBoard, spawnTile, Tile } from './engine';

export const MERGE_DEMO_SEED = 3;
export const MERGE_DEMO_SIZE = 4;

export function mergeDemoDeal(): Tile[] {
  return withSeed(MERGE_DEMO_SEED, () => newBoard(MERGE_DEMO_SIZE));
}

/** Seed for the tile spawned after demo move `i`. */
export const mergeDemoSpawnSeed = (i: number) => MERGE_DEMO_SEED * 1000 + i + 1;

/** The new tile after demo move `i` (same as the screen does, but seeded). */
export function mergeDemoSpawn(tiles: Tile[], i: number): Tile | null {
  return withSeed(mergeDemoSpawnSeed(i), () => spawnTile(tiles, MERGE_DEMO_SIZE));
}

export interface MergeDemoMove {
  dir: Direction;
  /** Values made by merges on this move. */
  merges: number[];
}

/** Corner the demo builds toward: bottom-left. */
const inCorner = (t: Tile) => t.r === MERGE_DEMO_SIZE - 1 && t.c === 0;
export const biggestInCorner = (tiles: Tile[]) => {
  const top = Math.max(...tiles.map((t) => t.value));
  return tiles.some((t) => t.value === top && inCorner(t));
};

const ORDER: Direction[] = ['down', 'left', 'right', 'up'];

/** Up to `count` slides: most merges first, then keeping the biggest tile bottom-left. */
export function planMergeDemo(start: Tile[], count = 3): MergeDemoMove[] {
  const plan: MergeDemoMove[] = [];
  let tiles = start;
  for (let n = 0; n < count; n++) {
    let best: { dir: Direction; res: MoveResult } | null = null;
    let bestScore = -Infinity;
    ORDER.forEach((dir, k) => {
      const res = move(tiles, MERGE_DEMO_SIZE, dir);
      if (!res.moved) return;
      const v = res.merges.length * 10 + (biggestInCorner(res.tiles) ? 5 : 0) - k;
      if (v > bestScore) {
        bestScore = v;
        best = { dir, res };
      }
    });
    if (!best) break;
    const { dir, res } = best as { dir: Direction; res: MoveResult };
    plan.push({ dir, merges: res.merges });
    const spawn = mergeDemoSpawn(res.tiles, n);
    tiles = spawn ? [...res.tiles, spawn] : res.tiles;
  }
  return plan;
}
