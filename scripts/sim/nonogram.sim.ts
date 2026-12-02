import {
  cluesFor,
  generateNonogram,
  isSolved,
  lineSolve,
} from "../../src/games/nonogram/engine";
import { check, forSeeds, Sim } from "./lib";

/** All line patterns (0/1) of length n for a clue. */
function placements(clue: number[], n: number): number[][] {
  const out: number[][] = [];
  const line = new Array(n).fill(0);
  const rec = (j: number, from: number) => {
    if (j === clue.length) {
      out.push(line.slice());
      return;
    }
    let rest = 0;
    for (let t = j + 1; t < clue.length; t++) rest += clue[t] + 1;
    for (let s = from; s + clue[j] + rest <= n; s++) {
      for (let t = s; t < s + clue[j]; t++) line[t] = 1;
      rec(j + 1, s + clue[j] + 1);
      for (let t = s; t < s + clue[j]; t++) line[t] = 0;
    }
  };
  rec(0, 0);
  return out;
}

/** Independent uniqueness check: propagate with enumerated placements, branch when stuck. */
function countNono(
  size: number,
  rows: number[][],
  cols: number[][],
  limit = 2,
): number {
  const rowP = rows.map((c) => placements(c, size));
  const colP = cols.map((c) => placements(c, size));
  let count = 0;
  const rec = (grid: number[]): boolean => {
    const g = grid.slice();
    for (let changed = true; changed;) {
      changed = false;
      for (let line = 0; line < 2 * size; line++) {
        const isRow = line < size;
        const k = isRow ? line : line - size;
        const idx = (t: number) => (isRow ? k * size + t : t * size + k);
        const ps = (isRow ? rowP : colP)[k].filter((p) =>
          p.every((v, t) => g[idx(t)] === -1 || g[idx(t)] === v),
        );
        if (!ps.length) return false;
        for (let t = 0; t < size; t++) {
          if (g[idx(t)] !== -1) continue;
          const v = ps[0][t];
          if (ps.every((p) => p[t] === v)) {
            g[idx(t)] = v;
            changed = true;
          }
        }
      }
    }
    const u = g.indexOf(-1);
    if (u < 0) {
      count++;
      return count >= limit;
    }
    for (const v of [1, 0]) {
      g[u] = v;
      if (rec(g)) return true;
    }
    return false;
  };
  rec(new Array(size * size).fill(-1));
  return count;
}

const sims: Sim[] = [
  {
    name: "nonogram: clues match, line-solvable, unique (per size)",
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      for (const [size, N] of [
        [5, 300],
        [10, 80],
        [15, 30],
      ] as [number, number][]) {
        let ms = 0;
        let worst = 0;
        let fill = 0;
        let fallback = 0;
        let emptyLines = 0;
        forSeeds(N, failures, (seed) => {
          const tag = `${size}x${size} seed ${seed}`;
          const t0 = Date.now();
          const p = generateNonogram(size);
          const dt = Date.now() - t0;
          ms += dt;
          worst = Math.max(worst, dt);
          const c = cluesFor(size, p.solution);
          check(
            failures,
            JSON.stringify(c.rowClues) === JSON.stringify(p.rowClues),
            `${tag}: row clues mismatch`,
          );
          check(
            failures,
            JSON.stringify(c.colClues) === JSON.stringify(p.colClues),
            `${tag}: col clues mismatch`,
          );
          check(
            failures,
            isSolved(p, p.solution),
            `${tag}: solution not accepted`,
          );
          const ls = lineSolve(size, p.rowClues, p.colClues);
          check(failures, ls.solved, `${tag}: not line-solvable`);
          if (ls.solved) {
            check(
              failures,
              ls.grid.every((v, i) => (v === 1) === p.solution[i]),
              `${tag}: line solver result differs`,
            );
          }
          const sols = countNono(size, p.rowClues, p.colClues);
          check(failures, sols === 1, `${tag}: ${sols} solutions`);
          const d = p.solution.filter(Boolean).length / (size * size);
          fill += d;
          if (d === 1) fallback++;
          emptyLines += [...p.rowClues, ...p.colClues].filter(
            (x) => x.length === 0,
          ).length;
          // A different picture with the same clues is accepted too (isSolved
          // checks clues), and a wrong one is rejected.
          const wrong = p.solution.slice();
          wrong[0] = !wrong[0];
          check(failures, !isSolved(p, wrong), `${tag}: wrong grid accepted`);
        });
        check(
          failures,
          fallback === 0,
          `${size}: full-grid fallback used ${fallback} times`,
        );
        lines.push(
          `${size}x${size}: fill avg ${((fill / N) * 100).toFixed(0)}%, empty lines avg ${(emptyLines / N).toFixed(2)}, ` +
            `gen avg ${(ms / N).toFixed(1)}ms worst ${worst}ms, all unique + line-solvable`,
        );
        check(failures, worst < 2000, `${size}: worst generation ${worst}ms`);
      }
      return { lines, failures };
    },
  },
];
export default sims;
