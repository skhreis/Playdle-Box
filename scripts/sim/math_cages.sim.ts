import {
  cageSatisfied,
  generateMathCages,
  MathCage,
} from "../../src/games/math_cages/engine";
import { check, forSeeds, Sim } from "./lib";

/** Independent cell-by-cell backtracker with partial cage pruning. */
function countMath(
  n: number,
  cages: MathCage[],
  cageOf: number[],
  limit = 2,
): { count: number; nodes: number } {
  const g = new Array(n * n).fill(0);
  let count = 0;
  let nodes = 0;
  const partialOk = (cage: MathCage): boolean => {
    const vals = cage.cells.map((c) => g[c]);
    const filled = vals.filter(Boolean);
    if (filled.length === vals.length)
      return cageSatisfied(cage.op, cage.target, vals);
    if (cage.op === "+") return filled.reduce((a, b) => a + b, 0) < cage.target;
    if (cage.op === "*")
      return cage.target % filled.reduce((a, b) => a * b, 1) === 0;
    return true;
  };
  const rec = (i: number): boolean => {
    nodes++;
    if (i === n * n) {
      count++;
      return count >= limit;
    }
    const r = Math.floor(i / n);
    const c = i % n;
    for (let d = 1; d <= n; d++) {
      let ok = true;
      for (let k = 0; k < n && ok; k++) {
        if (k < c && g[r * n + k] === d) ok = false;
        if (k < r && g[k * n + c] === d) ok = false;
      }
      if (!ok) continue;
      g[i] = d;
      if (partialOk(cages[cageOf[i]]) && rec(i + 1)) return true;
      g[i] = 0;
    }
    return false;
  };
  rec(0);
  return { count, nodes };
}

const sims: Sim[] = [
  {
    name: "math cages: Latin solution, cage targets, unique (60 per size)",
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      for (const size of [4, 5, 6]) {
        const N = 60;
        let ms = 0;
        let worst = 0;
        let singles = 0;
        let cagesTotal = 0;
        let nodes = 0;
        let fallback = 0;
        const ops: Record<string, number> = {};
        forSeeds(N, failures, (seed) => {
          const t0 = Date.now();
          const p = generateMathCages(size);
          const dt = Date.now() - t0;
          ms += dt;
          worst = Math.max(worst, dt);
          const tag = `size ${size} seed ${seed}`;
          for (let k = 0; k < size; k++) {
            const row = new Set<number>();
            const col = new Set<number>();
            for (let j = 0; j < size; j++) {
              row.add(p.solution[k * size + j]);
              col.add(p.solution[j * size + k]);
            }
            check(
              failures,
              row.size === size && col.size === size,
              `${tag}: not a Latin square`,
            );
          }
          check(
            failures,
            p.solution.every((v) => v >= 1 && v <= size),
            `${tag}: digit out of range`,
          );
          const seen = new Array(size * size).fill(0);
          p.cages.forEach((cage, k) => {
            for (const c of cage.cells) {
              seen[c]++;
              check(failures, p.cageOf[c] === k, `${tag}: cageOf mismatch`);
            }
            const vals = cage.cells.map((c) => p.solution[c]);
            check(
              failures,
              cageSatisfied(cage.op, cage.target, vals),
              `${tag}: cage ${k} ${cage.op}${cage.target} not met by ${vals}`,
            );
            if (cage.op === "-" || cage.op === "/")
              check(
                failures,
                cage.cells.length === 2,
                `${tag}: ${cage.op} on ${cage.cells.length} cells`,
              );
            if (cage.op === "=")
              check(
                failures,
                cage.cells.length === 1,
                `${tag}: '=' on multi-cell cage`,
              );
            if (cage.cells.length === 1)
              check(
                failures,
                cage.op === "=",
                `${tag}: single cell with ${cage.op}`,
              );
            ops[cage.op] = (ops[cage.op] ?? 0) + 1;
            if (cage.cells.length === 1) singles++;
          });
          check(
            failures,
            seen.every((v) => v === 1),
            `${tag}: cages do not partition`,
          );
          cagesTotal += p.cages.length;
          if (p.cages.length === size * size) fallback++;
          const res = countMath(size, p.cages, p.cageOf);
          nodes += res.nodes;
          check(failures, res.count === 1, `${tag}: ${res.count} solutions`);
        });
        lines.push(
          `${size}x${size}: cages avg ${(cagesTotal / N).toFixed(1)}, 1-cell avg ${(singles / N).toFixed(1)}, all-singles fallback ${fallback}, ` +
            `solver nodes avg ${(nodes / N).toFixed(0)}, gen avg ${(ms / N).toFixed(0)}ms worst ${worst}ms, ops ${JSON.stringify(ops)}`,
        );
        check(
          failures,
          fallback === 0,
          `${size}: fell back to the all-singles board ${fallback} times`,
        );
        check(failures, worst < 3000, `${size}: worst generation ${worst}ms`);
      }
      return { lines, failures };
    },
  },
];
export default sims;
