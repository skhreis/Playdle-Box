import {
  CrosswordSize,
  generateCrossword,
} from "../../src/games/crossword/generator";
import { CROSSWORD_DICTIONARY } from "../../src/games/crossword/dictionary";
import { check, forSeeds, Sim } from "./lib";

const SIZES: {
  size: CrosswordSize;
  dim: number;
  maxWords: number;
  maxLen: number;
}[] = [
  { size: "mini", dim: 7, maxWords: 9, maxLen: 6 },
  { size: "standard", dim: 9, maxWords: 15, maxLen: 7 },
  { size: "big", dim: 11, maxWords: 22, maxLen: 8 },
];

const sims: Sim[] = [
  {
    name: "crossword: dictionary sanity",
    run: () => {
      const failures: string[] = [];
      const seen = new Set<string>();
      for (const e of CROSSWORD_DICTIONARY) {
        check(failures, /^[A-Z]{3,8}$/.test(e.word), `bad word "${e.word}"`);
        check(failures, e.clue.trim().length > 0, `empty clue for ${e.word}`);
        check(failures, !seen.has(e.word), `duplicate entry ${e.word}`);
        check(
          failures,
          !e.clue
            .toUpperCase()
            .split(/[^A-Z]+/)
            .includes(e.word),
          `clue for ${e.word} contains the answer`,
        );
        seen.add(e.word);
      }
      const byLen: Record<number, number> = {};
      for (const e of CROSSWORD_DICTIONARY)
        byLen[e.word.length] = (byLen[e.word.length] ?? 0) + 1;
      return {
        lines: [
          `${CROSSWORD_DICTIONARY.length} entries, by length ${JSON.stringify(byLen)}`,
        ],
        failures,
      };
    },
  },
  {
    name: "crossword: grids consistent, numbering, no accidental words (200 per size)",
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      const dict = new Map(CROSSWORD_DICTIONARY.map((e) => [e.word, e.clue]));
      for (const cfg of SIZES) {
        const N = 200;
        let words = 0;
        let minWords = 99;
        let accidental = 0;
        let ms = 0;
        let worst = 0;
        let fill = 0;
        forSeeds(N, failures, (seed) => {
          const tag = `${cfg.size} seed ${seed}`;
          const t0 = Date.now();
          const p = generateCrossword(cfg.size);
          const dt = Date.now() - t0;
          ms += dt;
          worst = Math.max(worst, dt);
          check(
            failures,
            p.rows <= cfg.dim && p.cols <= cfg.dim,
            `${tag}: grid ${p.rows}x${p.cols} exceeds ${cfg.dim}`,
          );
          check(
            failures,
            p.grid.length === p.rows &&
              p.grid.every((r) => r.length === p.cols),
            `${tag}: grid shape`,
          );
          check(
            failures,
            p.words.length <= cfg.maxWords,
            `${tag}: ${p.words.length} words > max`,
          );
          words += p.words.length;
          minWords = Math.min(minWords, p.words.length);
          const used = new Set<string>();
          const covered = p.grid.map((r) => r.map(() => 0));
          const ids = new Set<string>();
          for (const w of p.words) {
            check(
              failures,
              dict.get(w.word) === w.clue,
              `${tag}: ${w.word} not in dictionary with that clue`,
            );
            check(failures, !used.has(w.word), `${tag}: ${w.word} used twice`);
            check(
              failures,
              w.word.length <= cfg.maxLen,
              `${tag}: ${w.word} longer than ${cfg.maxLen}`,
            );
            check(failures, !ids.has(w.id), `${tag}: duplicate id ${w.id}`);
            check(
              failures,
              w.id === `${w.number}-${w.direction}`,
              `${tag}: id ${w.id} != number/direction`,
            );
            check(
              failures,
              p.numbers[w.row]?.[w.col] === w.number,
              `${tag}: ${w.word} number ${w.number} not at its start`,
            );
            ids.add(w.id);
            used.add(w.word);
            for (let i = 0; i < w.word.length; i++) {
              const r = w.row + (w.direction === "down" ? i : 0);
              const c = w.col + (w.direction === "across" ? i : 0);
              const ch = p.grid[r]?.[c];
              if (ch !== w.word[i]) {
                failures.push(`${tag}: ${w.word} letter ${i} is ${ch}`);
                break;
              }
              covered[r][c]++;
            }
          }
          // Every letter belongs to a word; grid has no letters outside words.
          let letters = 0;
          for (let r = 0; r < p.rows; r++) {
            for (let c = 0; c < p.cols; c++) {
              if (p.grid[r][c] === null) continue;
              letters++;
              check(
                failures,
                covered[r][c] >= 1,
                `${tag}: stray letter at ${r},${c}`,
              );
            }
          }
          fill += letters / (p.rows * p.cols);
          // Every maximal run of 2+ letters is exactly one placed word.
          const starts = new Map(
            p.words.map((w) => [`${w.row},${w.col},${w.direction}`, w]),
          );
          let bad = 0;
          for (const dir of ["across", "down"] as const) {
            const outer = dir === "across" ? p.rows : p.cols;
            const inner = dir === "across" ? p.cols : p.rows;
            for (let a = 0; a < outer; a++) {
              let run = "";
              let s = 0;
              for (let b = 0; b <= inner; b++) {
                const ch =
                  b < inner
                    ? dir === "across"
                      ? p.grid[a][b]
                      : p.grid[b][a]
                    : null;
                if (ch !== null) {
                  if (!run) s = b;
                  run += ch;
                  continue;
                }
                if (run.length >= 2) {
                  const key =
                    dir === "across" ? `${a},${s},${dir}` : `${s},${a},${dir}`;
                  const w = starts.get(key);
                  if (!w || w.word !== run) {
                    bad++;
                    if (bad === 1)
                      failures.push(
                        `${tag}: accidental ${dir} run "${run}" at ${key}`,
                      );
                  }
                }
                run = "";
              }
            }
          }
          if (bad) accidental++;
          // Numbers: 1..k in reading order, only on word starts.
          let expect = 1;
          for (let r = 0; r < p.rows; r++) {
            for (let c = 0; c < p.cols; c++) {
              const num = p.numbers[r][c];
              const isStart = p.words.some((w) => w.row === r && w.col === c);
              check(
                failures,
                (num !== null) === isStart,
                `${tag}: number/start mismatch at ${r},${c}`,
              );
              if (num !== null) {
                check(
                  failures,
                  num === expect,
                  `${tag}: number ${num} expected ${expect}`,
                );
                expect++;
              }
            }
          }
          // Connected: flood from one letter reaches all letters.
          const first = p.words[0];
          const seen = new Set<string>([`${first.row},${first.col}`]);
          const st = [[first.row, first.col]];
          while (st.length) {
            const [r, c] = st.pop()!;
            for (const [dr, dc] of [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ]) {
              const nr = r + dr;
              const nc = c + dc;
              if (
                nr < 0 ||
                nc < 0 ||
                nr >= p.rows ||
                nc >= p.cols ||
                p.grid[nr][nc] === null
              )
                continue;
              const k = `${nr},${nc}`;
              if (!seen.has(k)) {
                seen.add(k);
                st.push([nr, nc]);
              }
            }
          }
          check(failures, seen.size === letters, `${tag}: grid not connected`);
        });
        lines.push(
          `${cfg.size.padEnd(8)}: words avg ${(words / N).toFixed(1)} (min ${minWords}, max ${cfg.maxWords}), fill ${((fill / N) * 100).toFixed(0)}%, ` +
            `grids with accidental words ${accidental}/${N}, gen avg ${(ms / N).toFixed(1)}ms worst ${worst}ms`,
        );
      }
      return { lines, failures };
    },
  },
];
export default sims;
