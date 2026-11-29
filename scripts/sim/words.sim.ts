import { WORD_THEMES } from "../../src/games/words/themes";
import {
  dictionaryWords,
  isDictionaryWord,
} from "../../src/games/words/dictionary";
import {
  createSearchRound,
  GridSize,
  lineCells,
  matchSelection,
  SearchDifficulty,
} from "../../src/games/word_search/engine";
import {
  baseCandidates,
  BaseLength,
  createWheelRound,
  MAX_TARGETS,
  MIN_TARGETS,
} from "../../src/games/word_wheel/engine";
import {
  BALLOON_COUNT,
  isSolved,
  pickBalloonWord,
  WordLength,
  wrongCount,
} from "../../src/games/word_balloons/engine";
import { check, forSeeds, Sim } from "./lib";

const ALL_DIRS: [number, number][] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [-1, 1],
  [0, -1],
  [-1, 0],
  [-1, -1],
  [1, -1],
];
const ALLOWED: Record<SearchDifficulty, string[]> = {
  easy: ["0,1", "1,0"],
  normal: ["0,1", "1,0", "1,1", "-1,1"],
  hard: ALL_DIRS.map((d) => d.join(",")),
};

/** Every (start, dir) where `word` reads in the grid, any of 8 directions. */
function occurrences(grid: string[][], word: string): string[] {
  const n = grid.length;
  const out: string[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      for (const [dr, dc] of ALL_DIRS) {
        let ok = true;
        for (let i = 0; i < word.length && ok; i++) {
          const rr = r + dr * i;
          const cc = c + dc * i;
          if (
            rr < 0 ||
            cc < 0 ||
            rr >= n ||
            cc >= n ||
            grid[rr][cc] !== word[i]
          )
            ok = false;
        }
        if (ok) out.push(`${r},${c},${dr},${dc}`);
      }
    }
  }
  return out;
}

const sims: Sim[] = [
  {
    name: "word lists: themes and dictionary sanity",
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      const seenAcross = new Map<string, string>();
      const shared: string[] = [];
      for (const t of WORD_THEMES) {
        const seen = new Set<string>();
        for (const w of t.words) {
          check(
            failures,
            /^[A-Z]{3,8}$/.test(w),
            `theme ${t.id}: bad word "${w}"`,
          );
          check(failures, !seen.has(w), `theme ${t.id}: duplicate ${w}`);
          seen.add(w);
          const other = seenAcross.get(w);
          // Harmless (either theme is a true hint), but worth knowing.
          if (other) shared.push(`${w} (${other}/${t.id})`);
          seenAcross.set(w, t.id);
        }
        check(
          failures,
          t.nameEn.length > 0 && t.nameAr.length > 0,
          `theme ${t.id}: missing name`,
        );
      }
      lines.push(
        `${WORD_THEMES.length} themes, ${seenAcross.size} distinct theme words; in two themes: ${shared.join(" ") || "none"}`,
      );
      const dict = dictionaryWords();
      check(
        failures,
        dict.every((w) => /^[A-Z]{3,7}$/.test(w)),
        "dictionary has a non A-Z 3-7 word",
      );
      check(
        failures,
        dict.every(
          (w) => isDictionaryWord(w) && isDictionaryWord(w.toLowerCase()),
        ),
        "isDictionaryWord mismatch",
      );
      const byLen: Record<number, number> = {};
      for (const w of dict) byLen[w.length] = (byLen[w.length] ?? 0) + 1;
      const set = new Set(dict);
      const plurals = dict.filter(
        (w) => w.endsWith("S") && !w.endsWith("SS") && set.has(w.slice(0, -1)),
      );
      lines.push(
        `dictionary ${dict.length} words ${JSON.stringify(byLen)}; regular plurals of listed words: ${plurals.length} ${plurals.slice(0, 12).join(" ")}`,
      );
      return { lines, failures };
    },
  },
  {
    name: "word search: placement, directions, uniqueness, selection matching",
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      for (const diff of ["easy", "normal", "hard"] as SearchDifficulty[]) {
        for (const size of [8, 10, 12] as GridSize[]) {
          const want = { 8: 6, 10: 8, 12: 10 }[size];
          let short = 0;
          let dupes = 0;
          let words = 0;
          let rounds = 0;
          for (const theme of WORD_THEMES) {
            forSeeds(25, failures, (seed) => {
              const tag = `${diff} ${size} ${theme.id} seed ${seed}`;
              const r = createSearchRound(theme, size, diff);
              rounds++;
              words += r.words.length;
              if (r.words.length < want) short++;
              check(
                failures,
                r.grid.length === size &&
                  r.grid.every((row) => row.length === size),
                `${tag}: grid shape`,
              );
              check(
                failures,
                r.grid.flat().every((ch) => /^[A-Z]$/.test(ch)),
                `${tag}: blank or bad cell`,
              );
              const names = r.words.map((w) => w.word);
              check(
                failures,
                new Set(names).size === names.length,
                `${tag}: repeated word`,
              );
              for (const w of r.words) {
                check(
                  failures,
                  theme.words.includes(w.word),
                  `${tag}: ${w.word} not in theme`,
                );
                const len = w.word.length - 1;
                const dr = len ? (w.end.r - w.start.r) / len : 0;
                const dc = len ? (w.end.c - w.start.c) / len : 0;
                check(
                  failures,
                  ALLOWED[diff].includes(`${dr},${dc}`),
                  `${tag}: ${w.word} direction ${dr},${dc} not allowed`,
                );
                const cells = lineCells(w.start, w.end, size);
                check(
                  failures,
                  cells.map((c) => r.grid[c.r][c.c]).join("") === w.word,
                  `${tag}: ${w.word} not at its cells`,
                );
                const occ = occurrences(r.grid, w.word);
                // A palindrome reads twice from the same cells.
                const rev = w.word.split("").reverse().join("");
                const expected = rev === w.word ? 2 : 1;
                // All 8 directions are scanned, so a reversed copy (which the
                // player can select backwards) is counted too.
                const total = occ.length;
                if (total !== expected) {
                  dupes++;
                  if (dupes <= 3)
                    failures.push(`${tag}: ${w.word} readable ${total} times`);
                }
                // Selection in both directions finds it; once found it is not matched again.
                check(
                  failures,
                  matchSelection(r.grid, cells, r.words, new Set()) === w.word,
                  `${tag}: forward select failed`,
                );
                const back = lineCells(w.end, w.start, size);
                check(
                  failures,
                  matchSelection(r.grid, back, r.words, new Set()) === w.word,
                  `${tag}: backward select failed`,
                );
                check(
                  failures,
                  matchSelection(r.grid, cells, r.words, new Set([w.word])) ===
                    null,
                  `${tag}: found word matched twice`,
                );
                // One cell short is not a match (unless it spells another word).
                const partial = cells.slice(0, -1);
                const pm = matchSelection(r.grid, partial, r.words, new Set());
                check(
                  failures,
                  pm === null || pm !== w.word,
                  `${tag}: partial selection matched ${w.word}`,
                );
              }
            });
          }
          lines.push(
            `${diff.padEnd(6)} ${size}x${size}: words avg ${(words / rounds).toFixed(2)}/${want}, short rounds ${short}/${rounds}, words readable more than once ${dupes}`,
          );
        }
      }
      return { lines, failures };
    },
  },
  {
    name: "word wheel: targets complete, in dictionary, from wheel letters",
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      const dict = dictionaryWords();
      for (const len of [6, 7] as BaseLength[]) {
        const t0 = Date.now();
        const cands = baseCandidates(len);
        const candMs = Date.now() - t0;
        let targets = 0;
        let prev: string | undefined;
        let repeats = 0;
        const N = 300;
        forSeeds(N, failures, (seed) => {
          const tag = `len ${len} seed ${seed}`;
          const r = createWheelRound(len, prev);
          if (r.base === prev) repeats++;
          prev = r.base;
          check(
            failures,
            r.base.length === len,
            `${tag}: base ${r.base} length`,
          );
          check(
            failures,
            [...r.letters].sort().join("") === [...r.base].sort().join(""),
            `${tag}: letters are not the base letters`,
          );
          check(
            failures,
            r.letters.join("") !== r.base,
            `${tag}: wheel spells the base word`,
          );
          check(
            failures,
            r.targets.includes(r.base),
            `${tag}: base not a target`,
          );
          check(
            failures,
            r.targets.length >= MIN_TARGETS && r.targets.length <= MAX_TARGETS,
            `${tag}: ${r.targets.length} targets`,
          );
          const pool: Record<string, number> = {};
          for (const ch of r.base) pool[ch] = (pool[ch] ?? 0) + 1;
          const makeable = (w: string) => {
            const p = { ...pool };
            for (const ch of w) {
              if (!p[ch]) return false;
              p[ch]--;
            }
            return true;
          };
          for (const w of r.targets) {
            check(
              failures,
              isDictionaryWord(w),
              `${tag}: ${w} not in dictionary`,
            );
            check(
              failures,
              w.length >= 3 && makeable(w),
              `${tag}: ${w} cannot be made from ${r.base}`,
            );
          }
          const all = dict.filter((w) => w.length <= len && makeable(w));
          check(
            failures,
            all.length === r.targets.length,
            `${tag}: ${all.length} makeable words but ${r.targets.length} targets`,
          );
          check(
            failures,
            new Set(r.targets).size === r.targets.length,
            `${tag}: duplicate targets`,
          );
          const sorted = [...r.targets].sort(
            (a, b) => a.length - b.length || a.localeCompare(b),
          );
          check(
            failures,
            sorted.join() === r.targets.join(),
            `${tag}: targets not sorted`,
          );
          targets += r.targets.length;
        });
        check(
          failures,
          repeats === 0,
          `len ${len}: same base twice in a row ${repeats} times`,
        );
        lines.push(
          `${len} letters: ${cands.length} base words (built in ${candMs}ms), targets avg ${(targets / N).toFixed(1)}`,
        );
      }
      return { lines, failures };
    },
  },
  {
    name: "word balloons: word pools, theme, length, guessing",
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      const RANGE: Record<WordLength, [number, number]> = {
        short: [3, 5],
        medium: [6, 6],
        long: [7, 8],
      };
      for (const len of ["short", "medium", "long"] as WordLength[]) {
        const [lo, hi] = RANGE[len];
        const pool = WORD_THEMES.flatMap((t) =>
          t.words.filter((w) => w.length >= lo && w.length <= hi),
        );
        let wins = 0;
        let freqWins = 0;
        let repeatsRecent = 0;
        const N = 2000;
        const recent: string[] = [];
        forSeeds(N, failures, (seed) => {
          const tag = `${len} seed ${seed}`;
          const r = pickBalloonWord(len, recent);
          if (recent.includes(r.word)) repeatsRecent++;
          recent.unshift(r.word);
          recent.splice(12);
          check(
            failures,
            r.word.length >= lo && r.word.length <= hi,
            `${tag}: ${r.word} wrong length`,
          );
          const theme = WORD_THEMES.find((t) => t.id === r.themeId);
          check(
            failures,
            !!theme && theme.words.includes(r.word),
            `${tag}: ${r.word} not in theme ${r.themeId}`,
          );
          check(
            failures,
            theme?.nameEn === r.themeEn && theme?.nameAr === r.themeAr,
            `${tag}: theme names`,
          );
          // Play: guess letters in random order; stop at win or 6 misses.
          const guessed = new Set<string>();
          const order = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
            .split("")
            .sort(() => Math.random() - 0.5);
          let outcome = "";
          for (const ch of order) {
            guessed.add(ch);
            const misses = wrongCount(r.word, guessed);
            const expMiss = [...guessed].filter(
              (g) => !r.word.includes(g),
            ).length;
            check(
              failures,
              misses === expMiss,
              `${tag}: wrongCount ${misses} != ${expMiss}`,
            );
            const solved = isSolved(r.word, guessed);
            check(
              failures,
              solved === [...r.word].every((c) => guessed.has(c)),
              `${tag}: isSolved wrong`,
            );
            if (solved) {
              outcome = "win";
              break;
            }
            if (misses >= BALLOON_COUNT) {
              outcome = "loss";
              break;
            }
          }
          check(failures, outcome !== "", `${tag}: game never ended`);
          if (outcome === "win") wins++;
          // English-frequency guesser that knows nothing about the word list.
          const g2 = new Set<string>();
          for (const ch of "EAOIRTNSLCUDPMHGBYFKWVZXJQ") {
            g2.add(ch);
            if (isSolved(r.word, g2)) {
              freqWins++;
              break;
            }
            if (wrongCount(r.word, g2) >= BALLOON_COUNT) break;
          }
        });
        check(
          failures,
          pool.length > 12 ? repeatsRecent === 0 : true,
          `${len}: picked a recent word ${repeatsRecent} times`,
        );
        lines.push(
          `${len.padEnd(6)} (${lo}-${hi}): pool ${pool.length} words, win rate: random letters ${((wins / N) * 100).toFixed(1)}%, letter-frequency order ${((freqWins / N) * 100).toFixed(0)}%, recent repeats ${repeatsRecent}`,
        );
      }
      return { lines, failures };
    },
  },
];
export default sims;
