import {
  cutOthers,
  extendPath,
  generateLevel,
  isAdjacent,
  isConnected,
  isSolved,
  PipeLevel,
} from "../../src/games/pipe_link/engine";
import { check, forSeeds, Sim } from "./lib";

/**
 * Flow solver: grows one colour at a time from endpoint A towards B, must fill
 * every cell. Counts solutions up to `limit`. Returns the first solution's paths.
 */
function solveFlow(level: PipeLevel, limit = 2, maxNodes = 2_000_000) {
  const n = level.size;
  const K = level.pairs.length;
  const owner = new Array(n * n).fill(-1);
  level.pairs.forEach(([a, b], k) => {
    owner[a] = k;
    owner[b] = k;
  });
  const nb = (i: number) => {
    const r = Math.floor(i / n);
    const c = i % n;
    const o: number[] = [];
    if (r > 0) o.push(i - n);
    if (r < n - 1) o.push(i + n);
    if (c > 0) o.push(i - 1);
    if (c < n - 1) o.push(i + 1);
    return o;
  };
  const paths: number[][] = level.pairs.map(([a]) => [a]);
  const done = new Array(K).fill(false);
  let count = 0;
  let nodes = 0;
  let aborted = false;
  let first: number[][] | null = null;

  const deadEnd = (): boolean => {
    // An empty cell needs two usable neighbours (empty, or an open head/goal).
    const live = new Set<number>();
    for (let k = 0; k < K; k++) {
      if (done[k]) continue;
      live.add(paths[k][paths[k].length - 1]);
      live.add(level.pairs[k][1]);
    }
    for (let i = 0; i < n * n; i++) {
      if (owner[i] !== -1) continue;
      let free = 0;
      for (const j of nb(i)) if (owner[j] === -1 || live.has(j)) free++;
      if (free < 2) return true;
    }
    // Each open colour's head must reach its goal through empty cells.
    for (let k = 0; k < K; k++) {
      if (done[k]) continue;
      const head = paths[k][paths[k].length - 1];
      const goal = level.pairs[k][1];
      const seen = new Set([head]);
      const st = [head];
      let ok = false;
      while (st.length && !ok) {
        const x = st.pop()!;
        for (const y of nb(x)) {
          if (y === goal) ok = true;
          if (owner[y] === -1 && !seen.has(y)) {
            seen.add(y);
            st.push(y);
          }
        }
      }
      if (!ok) return true;
    }
    return false;
  };

  const rec = (): boolean => {
    if (++nodes > maxNodes) {
      aborted = true;
      return true;
    }
    // Pick the open colour whose head has the fewest moves.
    let pick = -1;
    let moves: number[] = [];
    for (let k = 0; k < K; k++) {
      if (done[k]) continue;
      const head = paths[k][paths[k].length - 1];
      const goal = level.pairs[k][1];
      const m = nb(head).filter((y) => y === goal || owner[y] === -1);
      if (m.length === 0) return false;
      if (pick < 0 || m.length < moves.length) {
        pick = k;
        moves = m;
      }
    }
    if (pick < 0) {
      if (owner.every((o) => o !== -1)) {
        count++;
        if (!first) first = paths.map((p) => p.slice());
        return count >= limit;
      }
      return false;
    }
    const goal = level.pairs[pick][1];
    for (const y of moves) {
      paths[pick].push(y);
      if (y === goal) done[pick] = true;
      else owner[y] = pick;
      if (!deadEnd() && rec()) return true;
      if (y === goal) done[pick] = false;
      else owner[y] = -1;
      paths[pick].pop();
    }
    return false;
  };
  rec();
  return { count, aborted, nodes, first: first as number[][] | null };
}

const sims: Sim[] = [
  {
    name: "pipe link: endpoints, full-board solution exists, play rules",
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      for (const size of [5, 6, 7]) {
        const N = size === 7 ? 120 : 200;
        let unique = 0;
        let adjacentPairs = 0;
        let aborted = 0;
        let ms = 0;
        let worst = 0;
        let colours = 0;
        let nodes = 0;
        forSeeds(N, failures, (seed) => {
          const tag = `${size}x${size} seed ${seed}`;
          const t0 = Date.now();
          const lv = generateLevel(size);
          const dt = Date.now() - t0;
          ms += dt;
          worst = Math.max(worst, dt);
          colours += lv.pairs.length;
          const ends = lv.pairs.flat();
          check(
            failures,
            new Set(ends).size === ends.length,
            `${tag}: endpoints overlap`,
          );
          check(
            failures,
            lv.endpointColor.filter((c) => c >= 0).length === ends.length,
            `${tag}: endpointColor count`,
          );
          lv.pairs.forEach(([a, b], k) => {
            check(
              failures,
              lv.endpointColor[a] === k && lv.endpointColor[b] === k,
              `${tag}: endpoint colour ${k} wrong`,
            );
            if (isAdjacent(a, b, size)) adjacentPairs++;
          });
          const res = solveFlow(lv);
          nodes += res.nodes;
          if (res.aborted) aborted++;
          check(
            failures,
            res.count >= 1 || res.aborted,
            `${tag}: no full-board solution`,
          );
          if (res.count === 1 && !res.aborted) unique++;
          if (!res.first) return;
          const sol = res.first;
          check(
            failures,
            isSolved(lv, sol),
            `${tag}: solver solution not accepted by isSolved`,
          );
          // Replay the solution through extendPath one cell at a time.
          let paths: number[][] = lv.pairs.map(() => []);
          for (let k = 0; k < sol.length; k++) {
            let active = [sol[k][0]];
            for (let s = 1; s < sol[k].length; s++) {
              const next = extendPath(lv, active, k, sol[k][s]);
              check(
                failures,
                next.length === active.length + 1,
                `${tag}: extendPath refused a legal step`,
              );
              active = next;
            }
            // A finished path refuses to grow; another colour's endpoint blocks.
            const last = active[active.length - 1];
            for (let j = 0; j < size * size; j++) {
              if (isAdjacent(last, j, size) && !active.includes(j)) {
                check(
                  failures,
                  extendPath(lv, active, k, j) === active,
                  `${tag}: finished path kept growing`,
                );
              }
            }
            check(
              failures,
              isConnected(lv, active, k),
              `${tag}: colour ${k} not connected after replay`,
            );
            paths = cutOthers(paths, k, active);
            paths[k] = active;
          }
          check(
            failures,
            isSolved(lv, paths),
            `${tag}: replayed paths not solved`,
          );
          // Cutting: drawing colour 0 through colour 1's path trims colour 1.
          const trimmed = cutOthers(paths, 0, [...paths[0], paths[1][1]]);
          check(
            failures,
            trimmed[1].length === 1,
            `${tag}: cutOthers did not trim at the crossing`,
          );
          check(
            failures,
            !isSolved(lv, trimmed),
            `${tag}: trimmed board still solved`,
          );
        });
        lines.push(
          `${size}x${size}: colours avg ${(colours / N).toFixed(1)}, unique solution ${unique}/${N}, ` +
            `adjacent endpoint pairs ${adjacentPairs}, solver nodes avg ${(nodes / N).toFixed(0)} (budget hit ${aborted}), gen avg ${(ms / N).toFixed(1)}ms worst ${worst}ms`,
        );
      }
      return { lines, failures };
    },
  },
];
export default sims;
