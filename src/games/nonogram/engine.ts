/**
 * Nonogram generation and line logic, no React.
 *
 * A puzzle is only accepted when the line solver (repeated single-line
 * deduction, no guessing) fills every cell. That proves the clues have exactly
 * one solution and that it can be reached by pure logic.
 */

/** 1 filled, 0 empty, -1 unknown (solver only). */
export type Cell = 1 | 0 | -1;

export interface NonoPuzzle {
  size: number;
  /** Row-major, true = filled. */
  solution: boolean[];
  rowClues: number[][];
  colClues: number[][];
}

/** Run lengths of filled cells. An empty line has no runs. */
export function lineClue(line: ArrayLike<boolean | number>): number[] {
  const out: number[] = [];
  let run = 0;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === true || line[i] === 1) run++;
    else if (run > 0) {
      out.push(run);
      run = 0;
    }
  }
  if (run > 0) out.push(run);
  return out;
}

export function sameClue(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/**
 * Every cell that is filled (or empty) in ALL placements of `clue` that agree
 * with `known`. Returns null if no placement fits.
 */
export function solveLine(clue: number[], known: Cell[]): Cell[] | null {
  const n = known.length;
  const k = clue.length;
  // Pad with one forced-empty cell so every block is followed by a gap.
  const m = n + 1;
  const at = (i: number): Cell => (i < n ? known[i] : 0);
  const fits = (s: number, j: number) => {
    const len = clue[j];
    if (s + len + 1 > m) return false;
    for (let t = s; t < s + len; t++) if (at(t) === 0) return false;
    return at(s + len) !== 1;
  };

  // bwd[i][j]: cells i..m-1 can hold exactly blocks j..k-1.
  const bwd: boolean[][] = Array.from({ length: m + 2 }, () => new Array(k + 1).fill(false));
  bwd[m][k] = true;
  for (let i = m - 1; i >= 0; i--) {
    for (let j = k; j >= 0; j--) {
      let ok = at(i) !== 1 && bwd[i + 1][j];
      if (!ok && j < k && fits(i, j)) ok = bwd[i + clue[j] + 1][j + 1];
      bwd[i][j] = ok;
    }
  }
  if (!bwd[0][0]) return null;

  // fwd[i][j]: cells 0..i-1 can hold exactly blocks 0..j-1 (next block may start at i).
  const fwd: boolean[][] = Array.from({ length: m + 2 }, () => new Array(k + 1).fill(false));
  fwd[0][0] = true;
  const canFill = new Array(m).fill(false);
  const canEmpty = new Array(m).fill(false);
  for (let i = 0; i < m; i++) {
    for (let j = 0; j <= k; j++) {
      if (!fwd[i][j]) continue;
      if (at(i) !== 1 && bwd[i + 1][j]) {
        fwd[i + 1][j] = true;
        canEmpty[i] = true;
      }
      if (j < k && fits(i, j)) {
        const end = i + clue[j];
        if (bwd[end + 1][j + 1]) {
          fwd[end + 1][j + 1] = true;
          for (let t = i; t < end; t++) canFill[t] = true;
          canEmpty[end] = true;
        }
      }
    }
  }
  const out: Cell[] = new Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = canFill[i] && !canEmpty[i] ? 1 : !canFill[i] && canEmpty[i] ? 0 : -1;
  }
  return out;
}

/** Repeated line logic. Returns the deduced grid and whether it is complete. */
export function lineSolve(
  size: number,
  rowClues: number[][],
  colClues: number[][]
): { grid: Cell[]; solved: boolean } {
  const grid: Cell[] = new Array(size * size).fill(-1);
  const rowDirty = new Array(size).fill(true);
  const colDirty = new Array(size).fill(true);
  let progress = true;
  while (progress) {
    progress = false;
    for (let r = 0; r < size; r++) {
      if (!rowDirty[r]) continue;
      rowDirty[r] = false;
      const line: Cell[] = [];
      for (let c = 0; c < size; c++) line.push(grid[r * size + c]);
      const res = solveLine(rowClues[r], line);
      if (!res) return { grid, solved: false };
      for (let c = 0; c < size; c++) {
        if (line[c] === -1 && res[c] !== -1) {
          grid[r * size + c] = res[c];
          colDirty[c] = true;
          progress = true;
        }
      }
    }
    for (let c = 0; c < size; c++) {
      if (!colDirty[c]) continue;
      colDirty[c] = false;
      const line: Cell[] = [];
      for (let r = 0; r < size; r++) line.push(grid[r * size + c]);
      const res = solveLine(colClues[c], line);
      if (!res) return { grid, solved: false };
      for (let r = 0; r < size; r++) {
        if (line[r] === -1 && res[r] !== -1) {
          grid[r * size + c] = res[r];
          rowDirty[r] = true;
          progress = true;
        }
      }
    }
  }
  return { grid, solved: grid.every((v) => v !== -1) };
}

export function cluesFor(size: number, cells: boolean[]) {
  const rowClues: number[][] = [];
  const colClues: number[][] = [];
  for (let r = 0; r < size; r++) rowClues.push(lineClue(cells.slice(r * size, r * size + size)));
  for (let c = 0; c < size; c++) {
    const col: boolean[] = [];
    for (let r = 0; r < size; r++) col.push(cells[r * size + c]);
    colClues.push(lineClue(col));
  }
  return { rowClues, colClues };
}

/** Random picture with soft blobs, roughly `fill` dense. */
function randomPicture(size: number, fill: number, rng: () => number): boolean[] {
  const n = size * size;
  let cells = Array.from({ length: n }, () => rng() < fill);
  if (size >= 10) {
    // One smoothing pass turns noise into shapes that read like a picture.
    const next = cells.slice();
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        let on = 0;
        let total = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nc < 0 || nr >= size || nc >= size) continue;
            total++;
            if (cells[nr * size + nc]) on++;
          }
        }
        const ratio = on / total;
        if (ratio > 0.6) next[r * size + c] = true;
        else if (ratio < 0.35) next[r * size + c] = false;
      }
    }
    cells = next;
  }
  return cells;
}

function density(cells: boolean[]): number {
  return cells.filter(Boolean).length / cells.length;
}

/**
 * Builds a puzzle with a unique, line-solvable solution and ~50-60% fill.
 * When the solver gets stuck, one undetermined cell of the picture is flipped
 * and the clues are rebuilt, which quickly converges to a solvable picture.
 */
export function generateNonogram(size: number, rng: () => number = Math.random): NonoPuzzle {
  for (let attempt = 0; attempt < 40; attempt++) {
    let cells = randomPicture(size, 0.52 + rng() * 0.05, rng);
    for (let step = 0; step < size * size; step++) {
      const d = density(cells);
      if (d >= 0.48 && d <= 0.61) {
        const { rowClues, colClues } = cluesFor(size, cells);
        const res = lineSolve(size, rowClues, colClues);
        if (res.solved) return { size, solution: cells, rowClues, colClues };
        const unknown: number[] = [];
        res.grid.forEach((v, i) => {
          if (v === -1) unknown.push(i);
        });
        // Prefer flips that keep the density inside the target band.
        const wantFill = d < 0.54;
        const preferred = unknown.filter((i) => cells[i] !== wantFill);
        const pool = preferred.length > 0 ? preferred : unknown;
        const pick = pool[Math.floor(rng() * pool.length)];
        cells = cells.slice();
        cells[pick] = !cells[pick];
      } else {
        // Nudge density back into range.
        const target = d < 0.48;
        const pool: number[] = [];
        cells.forEach((v, i) => {
          if (v !== target) pool.push(i);
        });
        const pick = pool[Math.floor(rng() * pool.length)];
        cells = cells.slice();
        cells[pick] = target;
      }
    }
  }
  // Practically unreachable; a full grid is trivially unique.
  const solution = new Array(size * size).fill(true);
  return { size, solution, ...cluesFor(size, solution) };
}

/** True when the player's fills satisfy every row and column clue. */
export function isSolved(puzzle: NonoPuzzle, filled: boolean[]): boolean {
  const { rowClues, colClues } = cluesFor(puzzle.size, filled);
  for (let i = 0; i < puzzle.size; i++) {
    if (!sameClue(rowClues[i], puzzle.rowClues[i])) return false;
    if (!sameClue(colClues[i], puzzle.colClues[i])) return false;
  }
  return true;
}
