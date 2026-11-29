/**
 * Light Switch rules, no React.
 *
 * Tapping a light flips it and its four orthogonal neighbours. Puzzles are
 * made by tapping distinct random cells on an all-dark board, so every round
 * is solvable. The par is the true minimum number of taps (on 4x4 and 5x5
 * some tap sets have shorter equivalents), found by GF(2) elimination.
 */

export interface LightPuzzle {
  size: number;
  lights: boolean[];
  par: number;
}

export function toggleAt(lights: boolean[], size: number, idx: number): boolean[] {
  const next = lights.slice();
  const r = Math.floor(idx / size);
  const c = idx % size;
  const flip = (rr: number, cc: number) => {
    if (rr < 0 || cc < 0 || rr >= size || cc >= size) return;
    const i = rr * size + cc;
    next[i] = !next[i];
  };
  flip(r, c);
  flip(r - 1, c);
  flip(r + 1, c);
  flip(r, c - 1);
  flip(r, c + 1);
  return next;
}

/** Cells flipped by a tap at `idx` (including itself). */
export function affected(size: number, idx: number): number[] {
  const r = Math.floor(idx / size);
  const c = idx % size;
  const out = [idx];
  if (r > 0) out.push(idx - size);
  if (r < size - 1) out.push(idx + size);
  if (c > 0) out.push(idx - 1);
  if (c < size - 1) out.push(idx + 1);
  return out;
}

export function allOff(lights: boolean[]): boolean {
  return lights.every((l) => !l);
}

/**
 * Fewest taps that turn every light off, or -1 if impossible. Solves the
 * GF(2) system "taps x flips = lights" and tries every null-space combination
 * (at most 2^4 on the board sizes used here).
 */
export function minTaps(lights: boolean[], size: number): number {
  const n = size * size;
  const rows: number[][] = [];
  for (let i = 0; i < n; i++) {
    const row = new Array<number>(n + 1).fill(0);
    row[n] = lights[i] ? 1 : 0;
    rows.push(row);
  }
  for (let t = 0; t < n; t++) for (const cell of affected(size, t)) rows[cell][t] = 1;
  const pivots: number[] = [];
  let rank = 0;
  for (let c = 0; c < n && rank < n; c++) {
    let p = rank;
    while (p < n && !rows[p][c]) p++;
    if (p === n) continue;
    [rows[rank], rows[p]] = [rows[p], rows[rank]];
    for (let k = 0; k < n; k++) {
      if (k !== rank && rows[k][c]) for (let j = c; j <= n; j++) rows[k][j] ^= rows[rank][j];
    }
    pivots.push(c);
    rank++;
  }
  for (let k = rank; k < n; k++) if (rows[k][n]) return -1;
  const free: number[] = [];
  for (let c = 0; c < n; c++) if (!pivots.includes(c)) free.push(c);
  let best = Infinity;
  for (let mask = 0; mask < 1 << free.length; mask++) {
    let w = 0;
    for (let j = 0; j < free.length; j++) w += (mask >> j) & 1;
    pivots.forEach((_, k) => {
      let v = rows[k][n];
      free.forEach((f, j) => {
        if (rows[k][f] && (mask >> j) & 1) v ^= 1;
      });
      w += v;
    });
    if (w < best) best = w;
  }
  return best;
}

function tapRange(size: number): [number, number] {
  if (size <= 4) return [4, 6];
  if (size === 5) return [6, 9];
  return [8, 12];
}

export function generateLights(size: number, rng: () => number = Math.random): LightPuzzle {
  const [lo, hi] = tapRange(size);
  for (;;) {
    const taps = lo + Math.floor(rng() * (hi - lo + 1));
    const pool = Array.from({ length: size * size }, (_, i) => i);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    let lights: boolean[] = new Array(size * size).fill(false);
    for (let t = 0; t < taps; t++) lights = toggleAt(lights, size, pool[t]);
    // Some tap sets cancel out completely; also skip near-empty boards.
    if (lights.filter(Boolean).length < Math.max(3, size)) continue;
    // Shorter equivalent solutions would make the round easier than intended.
    const par = minTaps(lights, size);
    if (par >= lo) return { size, lights, par };
  }
}
