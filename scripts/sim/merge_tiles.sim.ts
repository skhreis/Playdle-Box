import {
  canMove,
  Direction,
  move,
  newBoard,
  spawnTile,
  Tile,
  WIN_VALUE,
} from "../../src/games/merge_tiles/engine";
import { check, forSeeds, Sim } from "./lib";

const DIRS: Direction[] = ["up", "down", "left", "right"];

function toGrid(tiles: Tile[], n: number): number[][] {
  const g = Array.from({ length: n }, () => new Array(n).fill(0));
  for (const t of tiles) g[t.r][t.c] = t.value;
  return g;
}

/** Reference 2048 slide on a number grid. */
function refMove(
  g: number[][],
  n: number,
  dir: Direction,
): { grid: number[][]; gained: number; merges: number[] } {
  const out = Array.from({ length: n }, () => new Array(n).fill(0));
  let gained = 0;
  const merges: number[] = [];
  for (let line = 0; line < n; line++) {
    const pos = (k: number): [number, number] =>
      dir === "left"
        ? [line, k]
        : dir === "right"
          ? [line, n - 1 - k]
          : dir === "up"
            ? [k, line]
            : [n - 1 - k, line];
    const vals: number[] = [];
    for (let k = 0; k < n; k++) {
      const [r, c] = pos(k);
      if (g[r][c]) vals.push(g[r][c]);
    }
    const res: number[] = [];
    for (let i = 0; i < vals.length; i++) {
      if (i + 1 < vals.length && vals[i] === vals[i + 1]) {
        res.push(vals[i] * 2);
        gained += vals[i] * 2;
        merges.push(vals[i] * 2);
        i++;
      } else res.push(vals[i]);
    }
    res.forEach((v, k) => {
      const [r, c] = pos(k);
      out[r][c] = v;
    });
  }
  return { grid: out, gained, merges };
}

const same = (a: number[][], b: number[][]) =>
  JSON.stringify(a) === JSON.stringify(b);

function checkMove(
  failures: string[],
  tag: string,
  tiles: Tile[],
  n: number,
  dir: Direction,
) {
  const g = toGrid(tiles, n);
  const res = move(tiles, n, dir);
  const ref = refMove(g, n, dir);
  check(
    failures,
    same(toGrid(res.tiles, n), ref.grid),
    `${tag}: ${dir} grid differs from reference`,
  );
  check(
    failures,
    res.gained === ref.gained,
    `${tag}: ${dir} gained ${res.gained} != ${ref.gained}`,
  );
  check(
    failures,
    res.moved === !same(g, ref.grid),
    `${tag}: ${dir} moved flag wrong`,
  );
  check(
    failures,
    res.ghosts.length === 2 * ref.merges.length,
    `${tag}: ${dir} ghost count`,
  );
  const cells = new Set(res.tiles.map((t) => t.r * n + t.c));
  check(
    failures,
    cells.size === res.tiles.length,
    `${tag}: ${dir} two tiles share a cell`,
  );
  const ids = new Set(res.tiles.map((t) => t.id));
  check(
    failures,
    ids.size === res.tiles.length,
    `${tag}: ${dir} duplicate tile ids`,
  );
  // Tiles that only slid keep their id and value.
  const before = new Map(tiles.map((t) => [t.id, t.value]));
  for (const t of res.tiles) {
    if (t.kind === "move")
      check(
        failures,
        before.get(t.id) === t.value,
        `${tag}: moved tile changed value/id`,
      );
    if (t.kind === "merge")
      check(failures, !before.has(t.id), `${tag}: merged tile reused an id`);
  }
  return res;
}

const sims: Sim[] = [
  {
    name: "merge tiles: slides vs reference, spawn, game over, win",
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      for (const n of [4, 5]) {
        for (const policy of ["random", "greedy"] as const) {
          const N = policy === "random" ? 300 : 60;
          let totalMoves = 0;
          let bestTile = 0;
          let wins = 0;
          let scoreSum = 0;
          const tops: Record<number, number> = {};
          forSeeds(N, failures, (seed) => {
            const tag = `${n}x${n} ${policy} seed ${seed}`;
            let tiles = newBoard(n);
            check(
              failures,
              tiles.length === 2,
              `${tag}: new board has ${tiles.length} tiles`,
            );
            let score = 0;
            let won = false;
            for (let step = 0; step < 20000; step++) {
              const g = toGrid(tiles, n);
              const anyRef = DIRS.some((d) => !same(refMove(g, n, d).grid, g));
              check(
                failures,
                canMove(tiles, n) === anyRef,
                `${tag}: canMove=${canMove(tiles, n)} but reference says ${anyRef}`,
              );
              if (!anyRef) break;
              let dir: Direction;
              if (policy === "random") {
                const ok = DIRS.filter((d) => !same(refMove(g, n, d).grid, g));
                dir = ok[Math.floor(Math.random() * ok.length)];
              } else {
                // Greedy: most empty cells after the move, prefer down/left corner.
                let best = -1;
                dir = "down";
                for (const d of [
                  "down",
                  "left",
                  "right",
                  "up",
                ] as Direction[]) {
                  const r = refMove(g, n, d);
                  if (same(r.grid, g)) continue;
                  const empty =
                    r.grid.flat().filter((v) => v === 0).length * 10 +
                    r.gained / 8;
                  if (empty > best) {
                    best = empty;
                    dir = d;
                  }
                }
              }
              const res = checkMove(failures, tag, tiles, n, dir);
              check(
                failures,
                res.moved,
                `${tag}: legal move reported not moved`,
              );
              score += res.gained;
              if (res.merges.some((v) => v >= WIN_VALUE)) won = true;
              const taken = new Set(res.tiles.map((t) => t.r * n + t.c));
              const sp = spawnTile(res.tiles, n);
              check(failures, sp !== null, `${tag}: no spawn after a move`);
              if (sp) {
                check(
                  failures,
                  !taken.has(sp.r * n + sp.c),
                  `${tag}: spawned onto a taken cell`,
                );
                check(
                  failures,
                  sp.value === 2 || sp.value === 4,
                  `${tag}: spawned ${sp.value}`,
                );
              }
              tiles = sp ? [...res.tiles, sp] : res.tiles;
              totalMoves++;
              if (failures.length > 20) break;
            }
            const top = Math.max(...tiles.map((t) => t.value));
            bestTile = Math.max(bestTile, top);
            tops[top] = (tops[top] ?? 0) + 1;
            scoreSum += score;
            if (won) wins++;
            check(
              failures,
              tiles.length === n * n,
              `${tag}: game over with free cells`,
            );
          });
          lines.push(
            `${n}x${n} ${policy.padEnd(6)} ${N} games: avg ${(totalMoves / N).toFixed(0)} moves, avg score ${(scoreSum / N).toFixed(0)}, ` +
              `best tile ${bestTile}, wins ${wins}, top tiles ${JSON.stringify(tops)}`,
          );
        }
      }
      // Dense random boards (all directions vs reference), including chains like 2 2 2 2 and 4 4 8.
      let boards = 0;
      forSeeds(3000, failures, (seed) => {
        const n = seed % 2 ? 4 : 5;
        const tiles: Tile[] = [];
        let id = 1e6;
        for (let r = 0; r < n; r++) {
          for (let c = 0; c < n; c++) {
            if (Math.random() < 0.25) continue;
            tiles.push({
              id: id++,
              value: 2 ** (1 + Math.floor(Math.random() * 4)),
              r,
              c,
              kind: "move",
            });
          }
        }
        for (const d of DIRS)
          checkMove(failures, `dense seed ${seed}`, tiles, n, d);
        boards++;
      });
      lines.push(
        `${boards} dense random boards x 4 directions match the reference`,
      );
      // Win: two 1024 tiles merge into WIN_VALUE.
      const winBoard: Tile[] = [
        { id: 1, value: 1024, r: 0, c: 0, kind: "move" },
        { id: 2, value: 1024, r: 0, c: 3, kind: "move" },
      ];
      const w = move(winBoard, 4, "left");
      check(
        failures,
        w.merges.includes(WIN_VALUE) && w.gained === WIN_VALUE,
        "win merge not reported",
      );
      // Full board with no pairs is game over; one pair is not.
      const stuck: Tile[] = [];
      for (let r = 0; r < 4; r++)
        for (let c = 0; c < 4; c++)
          stuck.push({
            id: r * 4 + c + 10,
            value: (r + c) % 2 ? 2 : 4,
            r,
            c,
            kind: "move",
          });
      check(
        failures,
        !canMove(stuck, 4),
        "checkerboard full board should be stuck",
      );
      stuck[0] = { ...stuck[0], value: 2 };
      stuck[1] = { ...stuck[1], value: 2 };
      check(
        failures,
        canMove(stuck, 4),
        "board with a pair should not be stuck",
      );
      lines.push("win at 2048 and stuck/not-stuck edge cases checked");
      return { lines, failures };
    },
  },
];
export default sims;
