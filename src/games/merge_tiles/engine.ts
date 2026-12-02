/**
 * Merge Tiles engine (pure logic, no React).
 *
 * Tiles carry stable ids so the screen can animate them: a tile that slides
 * keeps its id; when two tiles merge, both slide into the target cell as
 * "ghosts" and a new tile with a new id and the doubled value appears there.
 */

export type Direction = 'up' | 'down' | 'left' | 'right';

export interface Tile {
  id: number;
  value: number;
  r: number;
  c: number;
  /** How the tile came to be, for its entrance animation. */
  kind: 'spawn' | 'merge' | 'move';
}

export interface MoveResult {
  tiles: Tile[];
  /** Tiles absorbed by a merge, moved onto their target cell. */
  ghosts: Tile[];
  gained: number;
  moved: boolean;
  /** Values produced by merges this move. */
  merges: number[];
}

export const WIN_VALUE = 2048;

let nextId = 1;
const newId = () => nextId++;

export function spawnTile(tiles: Tile[], size: number): Tile | null {
  const taken = new Set(tiles.map((t) => t.r * size + t.c));
  const free: number[] = [];
  for (let i = 0; i < size * size; i++) if (!taken.has(i)) free.push(i);
  if (!free.length) return null;
  const cell = free[Math.floor(Math.random() * free.length)];
  return {
    id: newId(),
    value: Math.random() < 0.9 ? 2 : 4,
    r: Math.floor(cell / size),
    c: cell % size,
    kind: 'spawn',
  };
}

export function newBoard(size: number): Tile[] {
  const tiles: Tile[] = [];
  for (let k = 0; k < 2; k++) {
    const t = spawnTile(tiles, size);
    if (t) tiles.push(t);
  }
  return tiles;
}

export function move(tiles: Tile[], size: number, dir: Direction): MoveResult {
  const grid: (Tile | null)[][] = Array.from({ length: size }, () =>
    new Array<Tile | null>(size).fill(null)
  );
  for (const t of tiles) grid[t.r][t.c] = t;

  const out: Tile[] = [];
  const ghosts: Tile[] = [];
  const merges: number[] = [];
  let gained = 0;
  let moved = false;

  for (let line = 0; line < size; line++) {
    // Cells of this line in the order tiles travel toward.
    const cells: [number, number][] = [];
    for (let k = 0; k < size; k++) {
      if (dir === 'left') cells.push([line, k]);
      else if (dir === 'right') cells.push([line, size - 1 - k]);
      else if (dir === 'up') cells.push([k, line]);
      else cells.push([size - 1 - k, line]);
    }
    const lineTiles = cells.map(([r, c]) => grid[r][c]).filter((t): t is Tile => t !== null);
    let slot = 0;
    let k = 0;
    while (k < lineTiles.length) {
      const a = lineTiles[k];
      const b = lineTiles[k + 1];
      const [r, c] = cells[slot];
      if (b && a.value === b.value) {
        const value = a.value * 2;
        ghosts.push({ ...a, r, c, kind: 'move' }, { ...b, r, c, kind: 'move' });
        out.push({ id: newId(), value, r, c, kind: 'merge' });
        merges.push(value);
        gained += value;
        moved = true;
        k += 2;
      } else {
        if (a.r !== r || a.c !== c) moved = true;
        out.push({ ...a, r, c, kind: 'move' });
        k += 1;
      }
      slot++;
    }
  }
  return { tiles: out, ghosts, gained, moved, merges };
}

export function canMove(tiles: Tile[], size: number): boolean {
  if (tiles.length < size * size) return true;
  const grid: number[][] = Array.from({ length: size }, () => new Array<number>(size).fill(0));
  for (const t of tiles) grid[t.r][t.c] = t.value;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const v = grid[r][c];
      if (c + 1 < size && grid[r][c + 1] === v) return true;
      if (r + 1 < size && grid[r + 1][c] === v) return true;
    }
  }
  return false;
}
