import { CROSSWORD_DICTIONARY, WordEntry } from './dictionary';

export type CrosswordSize = 'mini' | 'standard' | 'big';
export type Direction = 'across' | 'down';

export interface PlacedWord {
  id: string;
  number: number;
  word: string;
  clue: string;
  row: number;
  col: number;
  direction: Direction;
}

export interface CrosswordPuzzle {
  rows: number;
  cols: number;
  grid: (string | null)[][]; // null = black square, 'A'-'Z' = letter
  numbers: (number | null)[][];
  words: PlacedWord[];
  size: CrosswordSize;
}

const SIZE_CONFIG: Record<CrosswordSize, { dim: number; maxWords: number; maxWordLen: number }> = {
  mini: { dim: 7, maxWords: 9, maxWordLen: 6 },
  standard: { dim: 9, maxWords: 15, maxWordLen: 7 },
  big: { dim: 11, maxWords: 22, maxWordLen: 8 },
};

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface RawPlaced {
  word: string;
  clue: string;
  row: number;
  col: number;
  direction: Direction;
}

function canPlaceWord(
  grid: (string | null)[][],
  dim: number,
  word: string,
  row: number,
  col: number,
  direction: Direction
): { ok: boolean; intersections: number } {
  const dr = direction === 'down' ? 1 : 0;
  const dc = direction === 'across' ? 1 : 0;

  if (row < 0 || col < 0) return { ok: false, intersections: 0 };
  const endR = row + dr * (word.length - 1);
  const endC = col + dc * (word.length - 1);
  if (endR >= dim || endC >= dim) return { ok: false, intersections: 0 };

  // Cell directly before start and directly after end must be empty
  const beforeR = row - dr;
  const beforeC = col - dc;
  if (beforeR >= 0 && beforeC >= 0 && grid[beforeR][beforeC] !== null) {
    return { ok: false, intersections: 0 };
  }
  const afterR = endR + dr;
  const afterC = endC + dc;
  if (afterR < dim && afterC < dim && grid[afterR][afterC] !== null) {
    return { ok: false, intersections: 0 };
  }

  let intersections = 0;
  let prevExisting = false;

  for (let i = 0; i < word.length; i++) {
    const r = row + dr * i;
    const c = col + dc * i;
    const ch = word[i];
    const existing = grid[r][c];

    if (existing !== null) {
      if (existing !== ch) return { ok: false, intersections: 0 };
      // Two letters in a row already on the grid means this word would run
      // along (or swallow) an existing word in the same direction, e.g.
      // VALLEY over ALLEY: the grid would show one word for two clues.
      if (prevExisting) return { ok: false, intersections: 0 };
      prevExisting = true;
      intersections += 1;
    } else {
      prevExisting = false;
      // Check perpendicular neighbors so we don't accidentally form invalid adjacent words
      if (direction === 'across') {
        if (r > 0 && grid[r - 1][c] !== null) return { ok: false, intersections: 0 };
        if (r < dim - 1 && grid[r + 1][c] !== null) return { ok: false, intersections: 0 };
      } else {
        if (c > 0 && grid[r][c - 1] !== null) return { ok: false, intersections: 0 };
        if (c < dim - 1 && grid[r][c + 1] !== null) return { ok: false, intersections: 0 };
      }
    }
  }

  return { ok: intersections > 0, intersections };
}

function placeWordOnGrid(
  grid: (string | null)[][],
  word: string,
  row: number,
  col: number,
  direction: Direction
) {
  const dr = direction === 'down' ? 1 : 0;
  const dc = direction === 'across' ? 1 : 0;
  for (let i = 0; i < word.length; i++) {
    grid[row + dr * i][col + dc * i] = word[i];
  }
}

function attemptGenerate(size: CrosswordSize): {
  grid: (string | null)[][];
  placed: RawPlaced[];
  score: number;
} {
  const { dim, maxWords, maxWordLen } = SIZE_CONFIG[size];
  const grid: (string | null)[][] = Array.from({ length: dim }, () =>
    Array<string | null>(dim).fill(null)
  );
  const placed: RawPlaced[] = [];
  const usedWords = new Set<string>();

  const pool: WordEntry[] = shuffle(
    CROSSWORD_DICTIONARY.filter((e) => e.word.length <= maxWordLen && e.word.length <= dim)
  );

  // Place seed word near center horizontally
  const seed = pool.find((e) => e.word.length >= Math.min(5, dim - 1)) ?? pool[0];
  const seedRow = Math.floor(dim / 2);
  const seedCol = Math.max(0, Math.floor((dim - seed.word.length) / 2));
  placeWordOnGrid(grid, seed.word, seedRow, seedCol, 'across');
  placed.push({
    word: seed.word,
    clue: seed.clue,
    row: seedRow,
    col: seedCol,
    direction: 'across',
  });
  usedWords.add(seed.word);

  let totalIntersections = 0;

  // Multi-pass greedy placement
  for (let pass = 0; pass < 3 && placed.length < maxWords; pass++) {
    for (const entry of pool) {
      if (placed.length >= maxWords) break;
      if (usedWords.has(entry.word)) continue;

      let best: { row: number; col: number; dir: Direction; score: number } | null = null;

      // Try intersecting with every placed word
      for (const existing of placed) {
        const nextDir: Direction = existing.direction === 'across' ? 'down' : 'across';
        for (let ei = 0; ei < existing.word.length; ei++) {
          const ch = existing.word[ei];
          for (let wi = 0; wi < entry.word.length; wi++) {
            if (entry.word[wi] !== ch) continue;

            const interR = existing.row + (existing.direction === 'down' ? ei : 0);
            const interC = existing.col + (existing.direction === 'across' ? ei : 0);
            const startR = nextDir === 'down' ? interR - wi : interR;
            const startC = nextDir === 'across' ? interC - wi : interC;

            const check = canPlaceWord(grid, dim, entry.word, startR, startC, nextDir);
            if (check.ok) {
              // Favor more intersections and words closer to center
              const centerBias =
                1 /
                (1 +
                  Math.abs(startR - dim / 2) * 0.15 +
                  Math.abs(startC - dim / 2) * 0.15);
              const candidateScore = check.intersections * 10 + centerBias;
              if (!best || candidateScore > best.score) {
                best = { row: startR, col: startC, dir: nextDir, score: candidateScore };
              }
            }
          }
        }
      }

      if (best) {
        placeWordOnGrid(grid, entry.word, best.row, best.col, best.dir);
        placed.push({
          word: entry.word,
          clue: entry.clue,
          row: best.row,
          col: best.col,
          direction: best.dir,
        });
        usedWords.add(entry.word);
        totalIntersections += Math.floor(best.score / 10);
      }
    }
  }

  return {
    grid,
    placed,
    score: placed.length * 10 + totalIntersections * 5,
  };
}

export function generateCrossword(size: CrosswordSize = 'standard'): CrosswordPuzzle {
  let best = attemptGenerate(size);
  for (let i = 0; i < 6; i++) {
    const candidate = attemptGenerate(size);
    if (candidate.score > best.score) {
      best = candidate;
    }
  }

  // Trim empty outer borders so the grid feels tight and crisp
  const dim = best.grid.length;
  let minR = dim;
  let maxR = 0;
  let minC = dim;
  let maxC = 0;

  for (let r = 0; r < dim; r++) {
    for (let c = 0; c < dim; c++) {
      if (best.grid[r][c] !== null) {
        minR = Math.min(minR, r);
        maxR = Math.max(maxR, r);
        minC = Math.min(minC, c);
        maxC = Math.max(maxC, c);
      }
    }
  }

  const rows = maxR - minR + 1;
  const cols = maxC - minC + 1;
  const grid: (string | null)[][] = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => best.grid[minR + r][minC + c])
  );

  const shifted = best.placed.map((p) => ({
    ...p,
    row: p.row - minR,
    col: p.col - minC,
  }));

  // Assign standard top-to-bottom, left-to-right crossword clue numbers
  const numbers: (number | null)[][] = Array.from({ length: rows }, () =>
    Array<number | null>(cols).fill(null)
  );

  const startMap = new Map<string, number>();
  let nextNum = 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const startsHere = shifted.some((w) => w.row === r && w.col === c);
      if (startsHere) {
        numbers[r][c] = nextNum;
        startMap.set(`${r},${c}`, nextNum);
        nextNum += 1;
      }
    }
  }

  const words: PlacedWord[] = shifted
    .map((w) => {
      const num = startMap.get(`${w.row},${w.col}`) ?? 1;
      return {
        id: `${num}-${w.direction}`,
        number: num,
        word: w.word,
        clue: w.clue,
        row: w.row,
        col: w.col,
        direction: w.direction,
      };
    })
    .sort((a, b) => a.number - b.number || (a.direction === 'across' ? -1 : 1));

  return { rows, cols, grid, numbers, words, size };
}
