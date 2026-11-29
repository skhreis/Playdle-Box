/**
 * Word Search logic (no React).
 *
 * Words from one theme are placed in a square grid along straight lines,
 * then the gaps are filled with random letters. Easy uses only right and
 * down; Normal adds the two forward diagonals; Hard uses all 8 directions.
 */
import { WordTheme } from '../words/themes';

export type GridSize = 8 | 10 | 12;
export type SearchDifficulty = 'easy' | 'normal' | 'hard';

export interface Cell {
  r: number;
  c: number;
}

export interface PlacedWord {
  word: string;
  start: Cell;
  end: Cell;
}

export interface SearchRound {
  size: GridSize;
  grid: string[][];
  words: PlacedWord[];
  themeId: string;
}

const DIRS: Record<SearchDifficulty, [number, number][]> = {
  easy: [
    [0, 1],
    [1, 0],
  ],
  normal: [
    [0, 1],
    [1, 0],
    [1, 1],
    [-1, 1],
  ],
  hard: [
    [0, 1],
    [1, 0],
    [1, 1],
    [-1, 1],
    [0, -1],
    [-1, 0],
    [-1, -1],
    [1, -1],
  ],
};

const WORD_COUNT: Record<GridSize, number> = { 8: 6, 10: 8, 12: 10 };

const LETTERS = 'ABCDEFGHIJKLMNOPRSTUVWY';

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function tryPlace(
  grid: (string | null)[][],
  word: string,
  dirs: [number, number][],
  size: number
): PlacedWord | null {
  const options: { r: number; c: number; dr: number; dc: number }[] = [];
  for (const [dr, dc] of dirs) {
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const er = r + dr * (word.length - 1);
        const ec = c + dc * (word.length - 1);
        if (er < 0 || er >= size || ec < 0 || ec >= size) continue;
        let ok = true;
        for (let i = 0; i < word.length; i++) {
          const ch = grid[r + dr * i][c + dc * i];
          if (ch !== null && ch !== word[i]) {
            ok = false;
            break;
          }
        }
        if (ok) options.push({ r, c, dr, dc });
      }
    }
  }
  if (options.length === 0) return null;
  const o = options[Math.floor(Math.random() * options.length)];
  for (let i = 0; i < word.length; i++) grid[o.r + o.dr * i][o.c + o.dc * i] = word[i];
  return {
    word,
    start: { r: o.r, c: o.c },
    end: { r: o.r + o.dr * (word.length - 1), c: o.c + o.dc * (word.length - 1) },
  };
}

export function createSearchRound(
  theme: WordTheme,
  size: GridSize,
  difficulty: SearchDifficulty
): SearchRound {
  const dirs = DIRS[difficulty];
  const want = WORD_COUNT[size];
  const usable = theme.words.filter((w) => w.length <= size && w.length >= 3);

  let best: { grid: (string | null)[][]; words: PlacedWord[] } | null = null;
  let bestFilled: string[][] | null = null;
  for (let attempt = 0; attempt < 40; attempt++) {
    const grid: (string | null)[][] = Array.from({ length: size }, () =>
      Array<string | null>(size).fill(null)
    );
    // Longest first packs better; pick a random subset each attempt.
    const pick = shuffle(usable)
      .slice(0, want + 3)
      .sort((a, b) => b.length - a.length);
    const placed: PlacedWord[] = [];
    for (const w of pick) {
      if (placed.length >= want) break;
      // Skip words contained in (or containing) another placed word.
      if (placed.some((p) => p.word.includes(w) || w.includes(p.word))) continue;
      const res = tryPlace(grid, w, dirs, size);
      if (res) placed.push(res);
    }
    if (best && placed.length < best.words.length) continue;
    // Random filler can spell a listed word a second time (KIWI, SEAL...);
    // refill a few times and keep only grids where each word reads once.
    let clean: string[][] | null = null;
    for (let fill = 0; fill < 12 && !clean; fill++) {
      const filled = fillGrid(grid);
      if (placed.every((p) => readings(filled, p.word) === (isPalindrome(p.word) ? 2 : 1))) {
        clean = filled;
      }
    }
    if (!best || placed.length > best.words.length || (clean && !bestFilled)) {
      best = { grid, words: placed };
      bestFilled = clean;
    }
    if (placed.length >= want && clean) break;
  }

  const grid = bestFilled ?? fillGrid(best!.grid);
  return { size, grid, words: best!.words, themeId: theme.id };
}

function fillGrid(grid: (string | null)[][]): string[][] {
  return grid.map((row) =>
    row.map((ch) => ch ?? LETTERS[Math.floor(Math.random() * LETTERS.length)])
  );
}

function isPalindrome(word: string): boolean {
  return word === word.split('').reverse().join('');
}

/** How many times `word` reads along a straight line, in any of 8 directions. */
function readings(grid: string[][], word: string): number {
  const n = grid.length;
  let count = 0;
  for (const [dr, dc] of DIRS.hard) {
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        let i = 0;
        while (i < word.length) {
          const rr = r + dr * i;
          const cc = c + dc * i;
          if (rr < 0 || cc < 0 || rr >= n || cc >= n || grid[rr][cc] !== word[i]) break;
          i++;
        }
        if (i === word.length) count++;
      }
    }
  }
  return count;
}

/** Cells on the straight line from a to b, snapped to the nearest of 8 directions. */
export function lineCells(a: Cell, b: Cell, size: number): Cell[] {
  const dr = b.r - a.r;
  const dc = b.c - a.c;
  if (dr === 0 && dc === 0) return [a];
  const angle = Math.atan2(dr, dc);
  const step = Math.round(angle / (Math.PI / 4));
  const sr = Math.round(Math.sin((step * Math.PI) / 4));
  const sc = Math.round(Math.cos((step * Math.PI) / 4));
  let len = Math.max(Math.abs(dr), Math.abs(dc));
  // Clamp to the grid.
  while (len > 0) {
    const er = a.r + sr * len;
    const ec = a.c + sc * len;
    if (er >= 0 && er < size && ec >= 0 && ec < size) break;
    len--;
  }
  const cells: Cell[] = [];
  for (let i = 0; i <= len; i++) cells.push({ r: a.r + sr * i, c: a.c + sc * i });
  return cells;
}

/** The unfound word spelled by the selection (either direction), if any. */
export function matchSelection(
  grid: string[][],
  cells: Cell[],
  words: PlacedWord[],
  found: ReadonlySet<string>
): string | null {
  if (cells.length < 3) return null;
  const s = cells.map((c) => grid[c.r][c.c]).join('');
  const rev = s.split('').reverse().join('');
  for (const w of words) {
    if (found.has(w.word)) continue;
    if (w.word === s || w.word === rev) return w.word;
  }
  return null;
}
