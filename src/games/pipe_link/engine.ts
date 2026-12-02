/**
 * Pipe Link engine (pure logic, no React).
 *
 * Level generation: build a random Hamiltonian path over the grid (start from
 * a serpentine and randomise it with "backbite" moves), then cut it into
 * segments of 3+ cells. Each segment is one colour, so the level always has a
 * full, non-crossing solution that fills every cell. Only the two endpoints of
 * each segment are shown to the player.
 */

export interface PipeLevel {
  size: number;
  /** pairs[k] = [cellA, cellB] endpoints of colour k. */
  pairs: [number, number][];
  /** endpointColor[cell] = colour index, or -1. */
  endpointColor: number[];
}

/** paths[k] = ordered cells drawn for colour k, starting at an endpoint. */
export type Paths = number[][];

function neighbors(i: number, n: number): number[] {
  const r = Math.floor(i / n);
  const c = i % n;
  const out: number[] = [];
  if (r > 0) out.push(i - n);
  if (r < n - 1) out.push(i + n);
  if (c > 0) out.push(i - 1);
  if (c < n - 1) out.push(i + 1);
  return out;
}

export function isAdjacent(a: number, b: number, n: number): boolean {
  const dr = Math.abs(Math.floor(a / n) - Math.floor(b / n));
  const dc = Math.abs((a % n) - (b % n));
  return dr + dc === 1;
}

function hamiltonianPath(n: number): number[] {
  let path: number[] = [];
  for (let r = 0; r < n; r++) {
    for (let k = 0; k < n; k++) path.push(r * n + (r % 2 === 0 ? k : n - 1 - k));
  }
  const steps = n * n * 40;
  for (let s = 0; s < steps; s++) {
    if (Math.random() < 0.5) path.reverse();
    const end = path[path.length - 1];
    const prev = path[path.length - 2];
    const opts = neighbors(end, n).filter((x) => x !== prev);
    const x = opts[Math.floor(Math.random() * opts.length)];
    const j = path.indexOf(x);
    path = path.slice(0, j + 1).concat(path.slice(j + 1).reverse());
  }
  return path;
}

function colourCount(n: number): number {
  if (n <= 5) return 4 + Math.floor(Math.random() * 2); // 4-5
  if (n === 6) return 5 + Math.floor(Math.random() * 2); // 5-6
  return 6 + Math.floor(Math.random() * 3); // 6-8
}

function cutLengths(total: number, k: number): number[] {
  const lengths = new Array<number>(k).fill(3);
  let rest = total - 3 * k;
  while (rest > 0) {
    lengths[Math.floor(Math.random() * k)]++;
    rest--;
  }
  return lengths;
}

export function generateLevel(n: number): PipeLevel {
  let best: { pairs: [number, number][]; bad: number } | null = null;
  for (let attempt = 0; attempt < 60; attempt++) {
    const path = hamiltonianPath(n);
    const k = colourCount(n);
    const lengths = cutLengths(n * n, k);
    const pairs: [number, number][] = [];
    let pos = 0;
    let bad = 0;
    for (const len of lengths) {
      const a = path[pos];
      const b = path[pos + len - 1];
      pairs.push([a, b]);
      // Endpoints right next to each other make a dull, ambiguous pair.
      if (isAdjacent(a, b, n)) bad++;
      pos += len;
    }
    if (!best || bad < best.bad) best = { pairs, bad };
    if (bad === 0) break;
  }
  const pairs = (best as { pairs: [number, number][] }).pairs;
  const endpointColor = new Array<number>(n * n).fill(-1);
  pairs.forEach(([a, b], k) => {
    endpointColor[a] = k;
    endpointColor[b] = k;
  });
  return { size: n, pairs, endpointColor };
}

export function isConnected(level: PipeLevel, path: number[] | undefined, k: number): boolean {
  if (!path || path.length < 2) return false;
  const [a, b] = level.pairs[k];
  const s = path[0];
  const e = path[path.length - 1];
  return (s === a && e === b) || (s === b && e === a);
}

export function isSolved(level: PipeLevel, paths: Paths): boolean {
  const n = level.size;
  const seen = new Array<boolean>(n * n).fill(false);
  for (let k = 0; k < level.pairs.length; k++) {
    if (!isConnected(level, paths[k], k)) return false;
    for (const c of paths[k]) seen[c] = true;
  }
  return seen.every(Boolean);
}

/** Cells in a straight Manhattan walk from a to b (excluding a). */
export function walk(a: number, b: number, n: number): number[] {
  const out: number[] = [];
  let r = Math.floor(a / n);
  let c = a % n;
  const tr = Math.floor(b / n);
  const tc = b % n;
  while (r !== tr || c !== tc) {
    // Step along the axis with the larger remaining gap first.
    if (Math.abs(tr - r) >= Math.abs(tc - c)) r += Math.sign(tr - r);
    else c += Math.sign(tc - c);
    out.push(r * n + c);
  }
  return out;
}

/**
 * Extends the active colour's path into `cell`, following the rules:
 * stepping back onto the path trims it, a finished path stops growing,
 * other colours' endpoints block, and crossing another path cuts it.
 * Returns the new active path (or the same array if nothing changed).
 */
export function extendPath(
  level: PipeLevel,
  active: number[],
  color: number,
  cell: number
): number[] {
  const n = level.size;
  const last = active[active.length - 1];
  if (cell === last) return active;
  const idx = active.indexOf(cell);
  if (idx >= 0) return active.slice(0, idx + 1);
  if (!isAdjacent(last, cell, n)) return active;
  // Finished path (reached the partner endpoint) does not grow further.
  if (active.length > 1 && level.endpointColor[last] === color) return active;
  const owner = level.endpointColor[cell];
  if (owner !== -1 && owner !== color) return active;
  return [...active, cell];
}

/** Other paths trimmed where the active path now runs through them. */
export function cutOthers(base: Paths, color: number, active: number[]): Paths {
  const occupied = new Set(active);
  return base.map((p, k) => {
    if (k === color || !p) return p;
    const hit = p.findIndex((c) => occupied.has(c));
    return hit === -1 ? p : p.slice(0, hit);
  });
}
