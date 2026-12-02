import {
  affected,
  allOff,
  generateLights,
  toggleAt,
} from "../../src/games/light_switch/engine";
import { check, forSeeds, Sim } from "./lib";

/**
 * Minimum number of taps that turns every light off (GF(2) elimination, then
 * every combination of the null space), or -1 when unsolvable.
 */
export function minTapsRef(
  lights: boolean[],
  size: number,
): { min: number; nullity: number; taps: number[] } {
  const n = size * size;
  // Row i: which taps flip cell i, plus the light value.
  const rows: number[][] = [];
  for (let i = 0; i < n; i++) {
    const row = new Array(n + 1).fill(0);
    row[n] = lights[i] ? 1 : 0;
    rows.push(row);
  }
  for (let t = 0; t < n; t++)
    for (const cell of affected(size, t)) rows[cell][t] = 1;
  const pivots: number[] = [];
  let r = 0;
  for (let c = 0; c < n && r < n; c++) {
    let p = r;
    while (p < n && !rows[p][c]) p++;
    if (p === n) continue;
    [rows[r], rows[p]] = [rows[p], rows[r]];
    for (let k = 0; k < n; k++) {
      if (k !== r && rows[k][c])
        for (let j = c; j <= n; j++) rows[k][j] ^= rows[r][j];
    }
    pivots.push(c);
    r++;
  }
  for (let k = r; k < n; k++)
    if (rows[k][n]) return { min: -1, nullity: n - r, taps: [] };
  const free: number[] = [];
  for (let c = 0; c < n; c++) if (!pivots.includes(c)) free.push(c);
  let best: number[] = [];
  let bestW = Infinity;
  for (let mask = 0; mask < 1 << free.length; mask++) {
    const x = new Array(n).fill(0);
    free.forEach((f, j) => (x[f] = (mask >> j) & 1));
    pivots.forEach((c, k) => {
      let v = rows[k][n];
      for (const f of free) if (rows[k][f]) v ^= x[f];
      x[c] = v;
    });
    const w = x.reduce((a, b) => a + b, 0);
    if (w < bestW) {
      bestW = w;
      best = x;
    }
  }
  return {
    min: bestW,
    nullity: free.length,
    taps: best.map((v, i) => (v ? i : -1)).filter((i) => i >= 0),
  };
}

const sims: Sim[] = [
  {
    name: "light switch: solvable, par is the true minimum",
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      for (const size of [4, 5, 6]) {
        const N = 1000;
        let parSum = 0;
        let lit = 0;
        let parTooHigh = 0;
        let nullity = 0;
        const parHist: Record<number, number> = {};
        forSeeds(N, failures, (seed) => {
          const tag = `${size}x${size} seed ${seed}`;
          const p = generateLights(size);
          const ref = minTapsRef(p.lights, size);
          nullity = ref.nullity;
          check(failures, ref.min >= 0, `${tag}: unsolvable`);
          if (ref.min < 0) return;
          // Applying the reference solution with the engine's toggle clears the board.
          let l = p.lights;
          for (const t of ref.taps) l = toggleAt(l, size, t);
          check(
            failures,
            allOff(l),
            `${tag}: reference taps did not clear the board`,
          );
          if (p.par !== ref.min) {
            parTooHigh++;
            if (parTooHigh <= 3)
              failures.push(`${tag}: par ${p.par} but ${ref.min} taps suffice`);
          }
          check(failures, !allOff(p.lights), `${tag}: board starts dark`);
          parSum += p.par;
          parHist[p.par] = (parHist[p.par] ?? 0) + 1;
          lit += p.lights.filter(Boolean).length;
        });
        lines.push(
          `${size}x${size} (null space dim ${nullity}): par avg ${(parSum / N).toFixed(2)} ${JSON.stringify(parHist)}, ` +
            `lit avg ${(lit / N).toFixed(1)}, par above true minimum ${parTooHigh}/${N}`,
        );
      }
      return { lines, failures };
    },
  },
];
export default sims;
