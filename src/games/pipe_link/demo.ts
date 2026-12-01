/**
 * Pipe Link's "watch a demo": a fixed 5x5 level and the first pipes of its
 * full solution, drawn through the engine's own path rules (`extendPath`,
 * `cutOthers`). The demo leaves the last pipe for the player.
 * Pure (no React) so scripts/sim can check it.
 */
import { withSeed } from '../../lib/random';
import { cutOthers, extendPath, generateLevel, isConnected, isSolved, Paths, PipeLevel } from './engine';

export const PIPE_DEMO_SEED = 2;
export const PIPE_DEMO_SIZE = 5;

export function pipeDemoLevel(): PipeLevel {
  return withSeed(PIPE_DEMO_SEED, () => generateLevel(PIPE_DEMO_SIZE));
}

/**
 * A full solution (every pair linked, every cell filled), found by
 * depth-first search that grows each pipe with `extendPath`.
 */
export function solvePipeLevel(level: PipeLevel): Paths | null {
  const n = level.size;
  const used = new Array<boolean>(n * n).fill(false);
  for (const [a, b] of level.pairs) {
    used[a] = true;
    used[b] = true;
  }
  const paths: Paths = level.pairs.map(() => []);
  let budget = 200000;

  const grow = (k: number, path: number[]): boolean => {
    if (--budget < 0) return false;
    const last = path[path.length - 1];
    const end = level.pairs[k][1];
    for (const cell of [last - n, last + n, last - 1, last + 1]) {
      if (cell < 0 || cell >= n * n) continue;
      const next = extendPath(level, path, k, cell);
      if (next.length !== path.length + 1) continue;
      if (cell === end) {
        paths[k] = next;
        if (solveFrom(k + 1)) return true;
        continue;
      }
      if (used[cell]) continue;
      used[cell] = true;
      if (grow(k, next)) return true;
      used[cell] = false;
    }
    return false;
  };

  const solveFrom = (k: number): boolean => {
    if (k === level.pairs.length) return used.every(Boolean);
    return grow(k, [level.pairs[k][0]]);
  };

  return solveFrom(0) && isSolved(level, paths) ? paths : null;
}

/** Draws `cells` for colour `color` on top of `base`, exactly as a finger drag would. */
export function drawPipe(level: PipeLevel, base: Paths, color: number, cells: number[]): Paths {
  let active = [cells[0]];
  for (const c of cells.slice(1)) active = extendPath(level, active, color, c);
  const next = cutOthers(
    base.map((p, k) => (k === color ? [] : p)),
    color,
    active
  );
  next[color] = active;
  return next;
}

export interface PipeDemoMove {
  color: number;
  cells: number[];
}

/** The shortest pipes of the solution first, leaving the longest one for the player. */
export function planPipeDemo(level: PipeLevel, count = 3): PipeDemoMove[] {
  const solution = solvePipeLevel(level);
  if (!solution) return [];
  const order = solution
    .map((cells, color) => ({ color, cells }))
    .sort((a, b) => a.cells.length - b.cells.length);
  return order.slice(0, Math.min(count, order.length - 1));
}

/** True when every planned pipe links its pair after being drawn. */
export function demoLinks(level: PipeLevel, plan: PipeDemoMove[]): boolean {
  let paths: Paths = level.pairs.map(() => []);
  for (const m of plan) {
    paths = drawPipe(level, paths, m.color, m.cells);
    if (!isConnected(level, paths[m.color], m.color)) return false;
  }
  return true;
}
