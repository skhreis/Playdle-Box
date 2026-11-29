/**
 * Light Switch rules, no React.
 *
 * Tapping a light flips it and its four orthogonal neighbours. Puzzles are
 * made by tapping distinct random cells on an all-dark board, so every round
 * is solvable and the number of generating taps is the par.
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
    if (lights.filter(Boolean).length >= Math.max(3, size)) return { size, lights, par: taps };
  }
}
