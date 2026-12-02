import {
  chordCell,
  createMineBoard,
  isCleared,
  MineBoard,
  MineDifficulty,
  mineConfig,
  neighbors,
  revealCell,
  toggleFlag,
} from "../../src/games/minesweeper/engine";
import { check, forSeeds, Sim } from "./lib";

/** Expected revealed set after opening `start` on a placed board (independent BFS). */
function expectedOpen(b: MineBoard, start: number): Set<number> {
  const out = new Set<number>();
  if (b.revealed[start] || b.flagged[start]) return out;
  out.add(start);
  if (b.mines[start]) return out;
  const stack = [start];
  while (stack.length) {
    const x = stack.pop()!;
    if (b.adj[x] !== 0) continue;
    for (const y of neighbors(x, b.rows, b.cols)) {
      if (out.has(y) || b.revealed[y] || b.flagged[y] || b.mines[y]) continue;
      out.add(y);
      stack.push(y);
    }
  }
  return out;
}

function checkReveal(
  failures: string[],
  tag: string,
  before: MineBoard,
  after: MineBoard,
  idx: number,
  opened: number,
) {
  const exp = expectedOpen(before, idx);
  const got = new Set<number>();
  for (let i = 0; i < after.revealed.length; i++)
    if (after.revealed[i] && !before.revealed[i]) got.add(i);
  const same = exp.size === got.size && [...exp].every((x) => got.has(x));
  check(
    failures,
    same,
    `${tag}: flood fill opened ${got.size}, expected ${exp.size}`,
  );
  const safeOpened = [...exp].filter((x) => !before.mines[x]).length;
  check(
    failures,
    opened === safeOpened,
    `${tag}: opened count ${opened} != ${safeOpened}`,
  );
}

/**
 * Plays with pure deduction (single-number rules, subset rule, global count).
 * Returns true if the board is cleared without ever guessing.
 */
function playByLogic(
  failures: string[],
  tag: string,
  start: MineBoard,
  first: number,
): { solved: boolean; board: MineBoard } {
  let b = revealCell(start, first, Math.random).board;
  const { rows, cols } = b;
  const n = rows * cols;
  for (let guard = 0; guard < n * 4; guard++) {
    if (isCleared(b)) return { solved: true, board: b };
    const safe = new Set<number>();
    const mine = new Set<number>();
    const cons: { cells: number[]; k: number }[] = [];
    for (let i = 0; i < n; i++) {
      if (!b.revealed[i] || b.adj[i] === 0) continue;
      const nb = neighbors(i, rows, cols);
      const unk = nb.filter((j) => !b.revealed[j] && !b.flagged[j]);
      const flags = nb.filter((j) => b.flagged[j]).length;
      if (!unk.length) continue;
      const k = b.adj[i] - flags;
      if (k === 0) unk.forEach((j) => safe.add(j));
      else if (k === unk.length) unk.forEach((j) => mine.add(j));
      else cons.push({ cells: unk, k });
    }
    if (!safe.size && !mine.size) {
      for (const a of cons) {
        for (const c of cons) {
          if (a === c || a.cells.length >= c.cells.length) continue;
          if (!a.cells.every((x) => c.cells.includes(x))) continue;
          const rest = c.cells.filter((x) => !a.cells.includes(x));
          const k = c.k - a.k;
          if (k === 0) rest.forEach((x) => safe.add(x));
          else if (k === rest.length) rest.forEach((x) => mine.add(x));
        }
      }
    }
    if (!safe.size && !mine.size) {
      const hidden: number[] = [];
      let flags = 0;
      for (let i = 0; i < n; i++) {
        if (b.flagged[i]) flags++;
        else if (!b.revealed[i]) hidden.push(i);
      }
      const left = b.mineCount - flags;
      if (left === 0) hidden.forEach((x) => safe.add(x));
      else if (left === hidden.length) hidden.forEach((x) => mine.add(x));
    }
    if (!safe.size && !mine.size) return { solved: false, board: b };
    for (const m of mine) {
      check(
        failures,
        b.mines[m],
        `${tag}: logic flagged a non-mine (bad numbers?)`,
      );
      b = toggleFlag(b, m);
    }
    for (const s of safe) {
      if (b.revealed[s]) continue;
      check(
        failures,
        !b.mines[s],
        `${tag}: logic opened a mine (bad numbers?)`,
      );
      const out = revealCell(b, s);
      checkReveal(failures, tag, b, out.board, s, out.opened);
      b = out.board;
    }
  }
  return { solved: isCleared(b), board: b };
}

const DIFFS: MineDifficulty[] = ["easy", "medium", "hard"];

const sims: Sim[] = [
  {
    name: "minesweeper: placement, first click, numbers, flood fill, win (400 per level)",
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      for (const diff of DIFFS) {
        for (const landscape of diff === "hard" ? [false, true] : [false]) {
          const cfg = mineConfig(diff, landscape);
          const N = 400;
          let opening = 0;
          let solved = 0;
          forSeeds(N, failures, (seed) => {
            const tag = `${diff}${landscape ? "/land" : ""} seed ${seed}`;
            const b0 = createMineBoard(cfg);
            const first = Math.floor(Math.random() * cfg.rows * cfg.cols);
            const out = revealCell(b0, first, Math.random);
            const b = out.board;
            check(
              failures,
              !out.hitMine && !b.mines[first],
              `${tag}: first click hit a mine`,
            );
            check(
              failures,
              b.mines.filter(Boolean).length === cfg.mines &&
                b.mineCount === cfg.mines,
              `${tag}: mine count`,
            );
            for (const j of neighbors(first, cfg.rows, cfg.cols))
              check(failures, !b.mines[j], `${tag}: mine next to first click`);
            check(
              failures,
              b.adj[first] === 0 && out.opened > 1,
              `${tag}: first click did not open an area`,
            );
            for (let i = 0; i < b.mines.length; i++) {
              if (b.mines[i]) continue;
              const k = neighbors(i, cfg.rows, cfg.cols).filter(
                (j) => b.mines[j],
              ).length;
              if (k !== b.adj[i]) {
                failures.push(`${tag}: adj[${i}]=${b.adj[i]} expected ${k}`);
                break;
              }
            }
            checkReveal(
              failures,
              tag,
              { ...b0, ...b, revealed: b0.revealed },
              b,
              first,
              out.opened,
            );
            opening += out.opened;
            // Replay the same board by logic (re-seed so placement repeats).
            const res = playByLogic(failures, tag, b0, first);
            if (res.solved) solved++;
            // Finish by opening every safe cell: must read as cleared, and
            // chording a fully-flagged board must never open a mine.
            let fin = res.board;
            for (let i = 0; i < fin.mines.length; i++) {
              if (fin.mines[i] && !fin.flagged[i]) fin = toggleFlag(fin, i);
              if (!fin.mines[i] && fin.flagged[i]) fin = toggleFlag(fin, i);
            }
            for (let i = 0; i < fin.mines.length; i++) {
              if (fin.revealed[i] && fin.adj[i] > 0) {
                const c = chordCell(fin, i);
                check(
                  failures,
                  !c.hitMine,
                  `${tag}: chord with correct flags hit a mine`,
                );
                fin = c.board;
              }
            }
            for (let i = 0; i < fin.mines.length; i++) {
              if (!fin.mines[i] && !fin.revealed[i])
                fin = revealCell(fin, i).board;
            }
            check(
              failures,
              isCleared(fin),
              `${tag}: all safe cells open but not cleared`,
            );
            check(
              failures,
              !isCleared(createMineBoard(cfg)),
              `${tag}: empty board reads as cleared`,
            );
          });
          lines.push(
            `${diff}${landscape ? " (landscape)" : ""} ${cfg.rows}x${cfg.cols}/${cfg.mines}: first click opens avg ${(opening / N).toFixed(1)} cells, ` +
              `solvable without guessing ${solved}/${N} (${((solved / N) * 100).toFixed(0)}%)`,
          );
        }
      }
      // Chord with a wrong flag must hit the mine and report it.
      const cfg = mineConfig("easy", false);
      let wrongChords = 0;
      forSeeds(200, failures, (seed) => {
        let b = revealCell(createMineBoard(cfg), 40).board;
        const i = b.revealed.findIndex((r, k) => r && b.adj[k] > 0);
        if (i < 0) return;
        const nb = neighbors(i, b.rows, b.cols).filter((j) => !b.revealed[j]);
        const safe = nb.filter((j) => !b.mines[j]);
        const mines = nb.filter((j) => b.mines[j]);
        if (!safe.length) return;
        // Flag `adj` cells, at least one wrong: a safe one instead of a mine.
        const flags = [safe[0], ...mines.slice(1)].slice(0, b.adj[i]);
        if (flags.length !== b.adj[i]) return;
        for (const f of flags) b = toggleFlag(b, f);
        const c = chordCell(b, i);
        wrongChords++;
        check(
          failures,
          c.hitMine && c.board.exploded >= 0 && b.mines[c.board.exploded],
          `seed ${seed}: wrong-flag chord did not explode`,
        );
      });
      lines.push(`wrong-flag chords tested ${wrongChords}, all exploded`);
      return { lines, failures };
    },
  },
];
export default sims;
