/**
 * Mahjong solitaire engine. Pure logic, no React.
 *
 * Positions use half-tile units so tiles can sit offset by half a tile (the
 * classic wings and the top tile). A tile covers [x, x + 2) x [y, y + 2).
 * A tile is free when nothing lies on top of it and its left or right side
 * is open.
 *
 * Deals are always solvable: tiles are dealt by simulating a full clearance.
 * Two random free positions are taken off the full layout at a time and given
 * a matching pair, so that same removal order is a guaranteed solution (kept
 * in `solution`).
 */

export type LayoutId = 'full' | 'quick';

export interface Slot {
  x: number;
  y: number;
  z: number;
}

export interface MjTile extends Slot {
  id: number;
  face: string;
}

export interface Deal {
  layout: LayoutId;
  transposed: boolean;
  tiles: MjTile[];
  /** Neighbour indexes per tile for fast free checks. */
  above: number[][];
  left: number[][];
  right: number[][];
  /** A clearance order (pairs of tile indexes) that is known to work. */
  solution: [number, number][];
}

/* --------------------------------- Layouts -------------------------------- */

function rect(x0: number, y0: number, w: number, h: number, z: number): Slot[] {
  const out: Slot[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.push({ x: x0 + x, y: y0 + y, z });
  return out;
}

function rows(widths: number[], maxW: number): Slot[] {
  const out: Slot[] = [];
  widths.forEach((w, y) => {
    const x0 = (maxW - w) / 2;
    for (let x = 0; x < w; x++) out.push({ x: x0 + x, y, z: 0 });
  });
  return out;
}

/** Slots in tile units (may be .5). */
function layoutSlots(id: LayoutId): Slot[] {
  if (id === 'full') {
    return [
      ...rows([12, 8, 10, 12, 12, 10, 8, 12], 12),
      { x: -1, y: 3.5, z: 0 },
      { x: 12, y: 3.5, z: 0 },
      { x: 13, y: 3.5, z: 0 },
      ...rect(3, 1, 6, 6, 1),
      ...rect(4, 2, 4, 4, 2),
      ...rect(5, 3, 2, 2, 3),
      { x: 5.5, y: 3.5, z: 4 },
    ];
  }
  return [
    ...rows([6, 8, 10, 10, 8, 6], 10),
    { x: -1, y: 2.5, z: 0 },
    { x: 10, y: 2.5, z: 0 },
    ...rect(3, 1, 4, 4, 1),
    ...rect(4, 2, 2, 2, 2),
    { x: 4, y: 2.5, z: 3 },
    { x: 5, y: 2.5, z: 3 },
  ];
}

/** Layout in half units, optionally transposed for tall screens. */
export function layoutPositions(id: LayoutId, transposed: boolean): Slot[] {
  return layoutSlots(id).map((s) => {
    const x = Math.round(s.x * 2);
    const y = Math.round(s.y * 2);
    return transposed ? { x: y, y: x, z: s.z } : { x, y, z: s.z };
  });
}

export function layoutBounds(slots: Slot[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = 0;
  for (const s of slots) {
    minX = Math.min(minX, s.x);
    minY = Math.min(minY, s.y);
    maxX = Math.max(maxX, s.x + 2);
    maxY = Math.max(maxY, s.y + 2);
    maxZ = Math.max(maxZ, s.z);
  }
  return { minX, minY, cols: (maxX - minX) / 2, rows: (maxY - minY) / 2, maxZ };
}

/* ---------------------------------- Faces --------------------------------- */

export const REGULAR_FACES: string[] = [
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `d${n}`),
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `b${n}`),
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `c${n}`),
  'wE', 'wS', 'wW', 'wN',
  'rR', 'rG', 'rW',
];

/** Flowers match any flower, seasons match any season. */
export function matchKey(face: string): string {
  if (face[0] === 'f') return 'F';
  if (face[0] === 's') return 'S';
  return face;
}

function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pairsFor(layout: LayoutId): [string, string][] {
  const pairs: [string, string][] = [];
  const copies = layout === 'full' ? 2 : 1;
  for (const f of REGULAR_FACES) for (let i = 0; i < copies; i++) pairs.push([f, f]);
  const flowers = shuffle(['f1', 'f2', 'f3', 'f4']);
  const seasons = shuffle(['s1', 's2', 's3', 's4']);
  for (let i = 0; i < copies; i++) {
    pairs.push([flowers[i * 2], flowers[i * 2 + 1]]);
    pairs.push([seasons[i * 2], seasons[i * 2 + 1]]);
  }
  return shuffle(pairs);
}

/* ------------------------------ Free checks ------------------------------ */

function neighbours(slots: Slot[]) {
  const above: number[][] = slots.map(() => []);
  const left: number[][] = slots.map(() => []);
  const right: number[][] = slots.map(() => []);
  slots.forEach((a, i) => {
    slots.forEach((b, j) => {
      if (i === j) return;
      const overlapY = Math.abs(a.y - b.y) < 2;
      if (b.z === a.z + 1 && Math.abs(a.x - b.x) < 2 && overlapY) above[i].push(j);
      if (b.z === a.z && overlapY) {
        if (b.x === a.x - 2) left[i].push(j);
        if (b.x === a.x + 2) right[i].push(j);
      }
    });
  });
  return { above, left, right };
}

export function isFree(
  i: number,
  present: boolean[],
  n: { above: number[][]; left: number[][]; right: number[][] }
): boolean {
  if (!present[i]) return false;
  if (n.above[i].some((j) => present[j])) return false;
  const leftOpen = !n.left[i].some((j) => present[j]);
  const rightOpen = !n.right[i].some((j) => present[j]);
  return leftOpen || rightOpen;
}

export function freeTiles(deal: Deal, present: boolean[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < deal.tiles.length; i++) if (isFree(i, present, deal)) out.push(i);
  return out;
}

/** True when at least one matching pair is free. */
export function hasMove(deal: Deal, present: boolean[]): boolean {
  const seen = new Set<string>();
  for (const i of freeTiles(deal, present)) {
    const k = matchKey(deal.tiles[i].face);
    if (seen.has(k)) return true;
    seen.add(k);
  }
  return false;
}

/* --------------------------------- Dealing -------------------------------- */

function pickWeighted(candidates: number[], slots: Slot[], exclude: number): number {
  const pool = candidates.filter((c) => c !== exclude);
  let total = 0;
  for (const c of pool) total += slots[c].z + 1;
  let r = Math.random() * total;
  for (const c of pool) {
    r -= slots[c].z + 1;
    if (r <= 0) return c;
  }
  return pool[pool.length - 1];
}

export function createDeal(layout: LayoutId, transposed: boolean): Deal {
  const slots = layoutPositions(layout, transposed);
  const n = neighbours(slots);
  for (let attempt = 0; attempt < 5000; attempt++) {
    const pairs = pairsFor(layout);
    const faces: string[] = new Array(slots.length).fill('');
    const present = slots.map(() => true);
    const solution: [number, number][] = [];
    let ok = true;
    for (const [fa, fb] of pairs) {
      const free: number[] = [];
      for (let i = 0; i < slots.length; i++) if (isFree(i, present, n)) free.push(i);
      if (free.length < 2) {
        ok = false;
        break;
      }
      const a = pickWeighted(free, slots, -1);
      const b = pickWeighted(free, slots, a);
      faces[a] = fa;
      faces[b] = fb;
      present[a] = false;
      present[b] = false;
      solution.push([a, b]);
    }
    if (!ok) continue;
    return {
      layout,
      transposed,
      tiles: slots.map((s, i) => ({ ...s, id: i, face: faces[i] })),
      ...n,
      solution,
    };
  }
  throw new Error('Could not deal a mahjong layout');
}

/** Picks the orientation that gives the biggest tiles in the given area. */
export function preferTransposed(layout: LayoutId, width: number, height: number): boolean {
  const score = (t: boolean) => {
    const s = tileSize(layoutBounds(layoutPositions(layout, t)), width, height);
    return s.tw * s.th;
  };
  return score(true) > score(false);
}

export const DEPTH = 0.09;
export const EDGE = 0.1;

/** Tile width/height in pixels that fits the layout in the area. */
export function tileSize(
  b: { cols: number; rows: number; maxZ: number },
  width: number,
  height: number
): { tw: number; th: number } {
  const extra = b.maxZ * DEPTH + EDGE;
  let best = { tw: 0, th: 0 };
  for (const k of [1.32, 1.22, 1.12]) {
    const twW = width / (b.cols + extra);
    const twH = height / (b.rows * k + extra);
    const tw = Math.floor(Math.min(twW, twH));
    if (tw * tw * k > best.tw * best.th) best = { tw, th: Math.floor(tw * k) };
  }
  return best;
}
