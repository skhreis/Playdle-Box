import {
  generateSudoku,
  SudokuDifficulty,
} from "../../src/games/sudoku/generator";
import {
  countSolutions as engineCount,
  generateKillerSudoku,
  KillerDifficulty,
} from "../../src/games/killer_sudoku/engine";
import { check, forSeeds, Sim } from "./lib";

/* ------------------------- independent 9x9 helpers ------------------------ */

const boxOf = (i: number) => Math.floor(i / 27) * 3 + Math.floor((i % 9) / 3);

export function validSolution(g: number[]): boolean {
  if (g.length !== 81) return false;
  for (let k = 0; k < 9; k++) {
    const r = new Set<number>();
    const c = new Set<number>();
    const b = new Set<number>();
    for (let j = 0; j < 9; j++) {
      r.add(g[k * 9 + j]);
      c.add(g[j * 9 + k]);
      b.add(
        g[
          (Math.floor(k / 3) * 3 + Math.floor(j / 3)) * 9 +
            (k % 3) * 3 +
            (j % 3)
        ],
      );
    }
    for (const s of [r, c, b]) {
      if (s.size !== 9) return false;
      for (let d = 1; d <= 9; d++) if (!s.has(d)) return false;
    }
  }
  return true;
}

interface Count {
  count: number;
  nodes: number;
  aborted: boolean;
}

/**
 * Plain bitmask backtracker (MRV), written independently of the engines.
 * `cage` (optional) adds killer constraints: distinct digits per cage and the
 * cage sum must be reachable with the remaining cells.
 */
function solveCount(
  givens: number[],
  limit: number,
  maxNodes: number,
  cage?: { cageOf: number[]; cells: number[][]; sums: number[] },
): Count {
  const g = givens.slice();
  const rows = new Array(9).fill(0);
  const cols = new Array(9).fill(0);
  const boxes = new Array(9).fill(0);
  const cUsed = cage ? new Array(cage.cells.length).fill(0) : [];
  const cSum = cage ? new Array(cage.cells.length).fill(0) : [];
  const cLeft = cage ? cage.cells.map((c) => c.length) : [];
  for (let i = 0; i < 81; i++) {
    if (!g[i]) continue;
    const bit = 1 << g[i];
    const r = Math.floor(i / 9);
    const c = i % 9;
    if ((rows[r] | cols[c] | boxes[boxOf(i)]) & bit)
      return { count: 0, nodes: 0, aborted: false };
    rows[r] |= bit;
    cols[c] |= bit;
    boxes[boxOf(i)] |= bit;
    if (cage) {
      const k = cage.cageOf[i];
      if (cUsed[k] & bit) return { count: 0, nodes: 0, aborted: false };
      cUsed[k] |= bit;
      cSum[k] += g[i];
      cLeft[k]--;
    }
  }
  // Can `left` distinct digits not in `used` sum to `need`?
  const reachable = (used: number, left: number, need: number): boolean => {
    if (left === 0) return need === 0;
    const free: number[] = [];
    for (let d = 1; d <= 9; d++) if (!(used & (1 << d))) free.push(d);
    if (free.length < left) return false;
    let lo = 0;
    let hi = 0;
    for (let j = 0; j < left; j++) {
      lo += free[j];
      hi += free[free.length - 1 - j];
    }
    return need >= lo && need <= hi;
  };
  let nodes = 0;
  let count = 0;
  let aborted = false;
  const rec = (): boolean => {
    if (++nodes > maxNodes) {
      aborted = true;
      return true;
    }
    let best = -1;
    let bestMask = 0;
    let bestN = 10;
    for (let i = 0; i < 81; i++) {
      if (g[i]) continue;
      let m =
        0x3fe & ~(rows[Math.floor(i / 9)] | cols[i % 9] | boxes[boxOf(i)]);
      if (cage) {
        const k = cage.cageOf[i];
        m &= ~cUsed[k];
        let mm = 0;
        for (let d = 1; d <= 9; d++) {
          if (!(m & (1 << d))) continue;
          if (
            reachable(
              cUsed[k] | (1 << d),
              cLeft[k] - 1,
              cage.sums[k] - cSum[k] - d,
            )
          )
            mm |= 1 << d;
        }
        m = mm;
      }
      let n = 0;
      for (let d = 1; d <= 9; d++) if (m & (1 << d)) n++;
      if (n === 0) return false;
      if (n < bestN) {
        bestN = n;
        best = i;
        bestMask = m;
        if (n === 1) break;
      }
    }
    if (best < 0) {
      count++;
      return count >= limit;
    }
    const r = Math.floor(best / 9);
    const c = best % 9;
    const b = boxOf(best);
    const k = cage ? cage.cageOf[best] : 0;
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << d;
      if (!(bestMask & bit)) continue;
      g[best] = d;
      rows[r] |= bit;
      cols[c] |= bit;
      boxes[b] |= bit;
      if (cage) {
        cUsed[k] |= bit;
        cSum[k] += d;
        cLeft[k]--;
      }
      const stop = rec();
      rows[r] &= ~bit;
      cols[c] &= ~bit;
      boxes[b] &= ~bit;
      if (cage) {
        cUsed[k] &= ~bit;
        cSum[k] -= d;
        cLeft[k]++;
      }
      g[best] = 0;
      if (stop) return true;
    }
    return false;
  };
  rec();
  return { count, nodes, aborted };
}

/** Naked + hidden singles only. True if that alone completes the grid. */
function singlesSolve(givens: number[]): boolean {
  const g = givens.slice();
  const units: number[][] = [];
  for (let k = 0; k < 9; k++) {
    units.push(Array.from({ length: 9 }, (_, j) => k * 9 + j));
    units.push(Array.from({ length: 9 }, (_, j) => j * 9 + k));
    units.push(
      Array.from(
        { length: 9 },
        (_, j) =>
          (Math.floor(k / 3) * 3 + Math.floor(j / 3)) * 9 +
          (k % 3) * 3 +
          (j % 3),
      ),
    );
  }
  const cand = (i: number) => {
    let m = 0x3fe;
    const r = Math.floor(i / 9);
    const c = i % 9;
    for (let j = 0; j < 81; j++) {
      if (!g[j]) continue;
      if (Math.floor(j / 9) === r || j % 9 === c || boxOf(j) === boxOf(i))
        m &= ~(1 << g[j]);
    }
    return m;
  };
  for (;;) {
    let progress = false;
    for (let i = 0; i < 81; i++) {
      if (g[i]) continue;
      const m = cand(i);
      if (m && !(m & (m - 1))) {
        g[i] = Math.log2(m);
        progress = true;
      }
    }
    for (const u of units) {
      for (let d = 1; d <= 9; d++) {
        if (u.some((i) => g[i] === d)) continue;
        const spots = u.filter((i) => !g[i] && cand(i) & (1 << d));
        if (spots.length === 1) {
          g[spots[0]] = d;
          progress = true;
        }
      }
    }
    if (!progress) break;
  }
  return g.every((v) => v !== 0);
}

/* ---------------------------------- sims ---------------------------------- */

const DIFFS: SudokuDifficulty[] = ["easy", "medium", "hard", "expert"];
const TARGET: Record<SudokuDifficulty, number> = {
  easy: 42,
  medium: 34,
  hard: 28,
  expert: 24,
};

const sims: Sim[] = [
  {
    name: "sudoku: valid, unique, difficulty spread (60 per level)",
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      for (const diff of DIFFS) {
        let clues = 0;
        let minClues = 99;
        let maxClues = 0;
        let nodes = 0;
        let singles = 0;
        let ms = 0;
        let worstMs = 0;
        let missedTarget = 0;
        const N = 60;
        forSeeds(N, failures, (seed) => {
          const t0 = Date.now();
          const p = generateSudoku(diff);
          const dt = Date.now() - t0;
          ms += dt;
          worstMs = Math.max(worstMs, dt);
          check(
            failures,
            validSolution(p.solution),
            `${diff} seed ${seed}: invalid solution`,
          );
          for (let i = 0; i < 81; i++) {
            if (p.puzzle[i] && p.puzzle[i] !== p.solution[i]) {
              failures.push(
                `${diff} seed ${seed}: given at ${i} disagrees with solution`,
              );
              break;
            }
          }
          const res = solveCount(p.puzzle, 2, 2_000_000);
          check(
            failures,
            !res.aborted && res.count === 1,
            `${diff} seed ${seed}: ${res.count} solutions`,
          );
          const n = p.puzzle.filter(Boolean).length;
          if (n > TARGET[diff]) missedTarget++;
          clues += n;
          minClues = Math.min(minClues, n);
          maxClues = Math.max(maxClues, n);
          nodes += res.nodes;
          if (singlesSolve(p.puzzle)) singles++;
        });
        lines.push(
          `${diff.padEnd(6)} clues avg ${(clues / N).toFixed(1)} [${minClues}-${maxClues}] (target ${TARGET[diff]}, missed ${missedTarget}), ` +
            `singles-solvable ${singles}/${N}, solver nodes avg ${(nodes / N).toFixed(0)}, gen avg ${(ms / N).toFixed(0)}ms worst ${worstMs}ms`,
        );
        check(
          failures,
          worstMs < 3000,
          `${diff}: worst generation ${worstMs}ms`,
        );
      }
      return { lines, failures };
    },
  },
  {
    name: "killer sudoku: cages, sums, uniqueness (40 per level)",
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      for (const diff of ["easy", "hard"] as KillerDifficulty[]) {
        let givens = 0;
        let zeroGiven = 0;
        let ms = 0;
        let worst = 0;
        let cageCount = 0;
        let singleCages = 0;
        let aborted = 0;
        let nodes = 0;
        const N = 40;
        forSeeds(N, failures, (seed) => {
          const t0 = Date.now();
          const p = generateKillerSudoku(diff);
          const dt = Date.now() - t0;
          ms += dt;
          worst = Math.max(worst, dt);
          const tag = `${diff} seed ${seed}`;
          check(
            failures,
            validSolution(p.solution),
            `${tag}: invalid solution`,
          );
          // Cages partition the grid, are connected, distinct digits, right sums.
          const seen = new Array(81).fill(0);
          p.cages.forEach((cage, k) => {
            const digits = new Set<number>();
            let sum = 0;
            for (const c of cage.cells) {
              seen[c]++;
              digits.add(p.solution[c]);
              sum += p.solution[c];
              check(
                failures,
                p.cageOf[c] === k,
                `${tag}: cageOf[${c}] != ${k}`,
              );
            }
            check(
              failures,
              digits.size === cage.cells.length,
              `${tag}: repeated digit in cage ${k}`,
            );
            check(
              failures,
              sum === cage.sum,
              `${tag}: cage ${k} sum ${cage.sum} != ${sum}`,
            );
            check(
              failures,
              cage.cells.length >= 1 && cage.cells.length <= 5,
              `${tag}: cage size ${cage.cells.length}`,
            );
            // connectivity
            const set = new Set(cage.cells);
            const stack = [cage.cells[0]];
            const vis = new Set([cage.cells[0]]);
            while (stack.length) {
              const x = stack.pop()!;
              for (const y of [
                x - 9,
                x + 9,
                x % 9 ? x - 1 : -1,
                x % 9 < 8 ? x + 1 : -1,
              ]) {
                if (set.has(y) && !vis.has(y)) {
                  vis.add(y);
                  stack.push(y);
                }
              }
            }
            check(
              failures,
              vis.size === set.size,
              `${tag}: cage ${k} not connected`,
            );
            if (cage.cells.length === 1) singleCages++;
          });
          check(
            failures,
            seen.every((v) => v === 1),
            `${tag}: cages do not partition the grid`,
          );
          cageCount += p.cages.length;
          for (let i = 0; i < 81; i++) {
            if (p.givens[i] && p.givens[i] !== p.solution[i])
              failures.push(`${tag}: given ${i} wrong`);
          }
          const g = p.givens.filter(Boolean).length;
          givens += g;
          if (g === 0) zeroGiven++;
          const res = solveCount(p.givens, 2, 3_000_000, {
            cageOf: p.cageOf,
            cells: p.cages.map((c) => c.cells),
            sums: p.cages.map((c) => c.sum),
          });
          nodes += res.nodes;
          if (res.aborted) {
            aborted++;
            // Fall back to the engine's solver with a huge budget.
            const e = engineCount(p.givens, p.cages, p.cageOf, 2, 5_000_000);
            check(
              failures,
              !e.aborted && e.count === 1,
              `${tag}: engine solver says ${e.count} (aborted ${e.aborted})`,
            );
          } else {
            check(failures, res.count === 1, `${tag}: ${res.count} solutions`);
          }
        });
        lines.push(
          `${diff.padEnd(4)} givens avg ${(givens / N).toFixed(1)}, zero-given ${zeroGiven}/${N}, cages avg ${(cageCount / N).toFixed(1)} ` +
            `(1-cell ${(singleCages / N).toFixed(1)}), check-solver nodes avg ${(nodes / N).toFixed(0)} (budget hit ${aborted}), ` +
            `gen avg ${(ms / N).toFixed(0)}ms worst ${worst}ms`,
        );
        check(failures, worst < 4000, `${diff}: worst generation ${worst}ms`);
      }
      return { lines, failures };
    },
  },
];
export default sims;
