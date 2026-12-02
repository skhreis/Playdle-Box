export type SudokuDifficulty = 'easy' | 'medium' | 'hard' | 'expert';

export interface SudokuPuzzle {
  puzzle: number[]; // 81 cells, 0 = empty
  solution: number[]; // 81 cells, 1-9
  difficulty: SudokuDifficulty;
}

const TARGET_CLUES: Record<SudokuDifficulty, number> = {
  easy: 42,
  medium: 34,
  hard: 28,
  expert: 24,
};

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function isValidPlacement(board: number[], idx: number, num: number): boolean {
  const row = Math.floor(idx / 9);
  const col = idx % 9;

  for (let c = 0; c < 9; c++) {
    if (board[row * 9 + c] === num) return false;
  }
  for (let r = 0; r < 9; r++) {
    if (board[r * 9 + col] === num) return false;
  }

  const boxRow = Math.floor(row / 3) * 3;
  const boxCol = Math.floor(col / 3) * 3;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if (board[(boxRow + r) * 9 + (boxCol + c)] === num) return false;
    }
  }
  return true;
}

function fillBoard(board: number[]): boolean {
  const emptyIdx = board.indexOf(0);
  if (emptyIdx === -1) return true;

  const candidates = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  for (const num of candidates) {
    if (isValidPlacement(board, emptyIdx, num)) {
      board[emptyIdx] = num;
      if (fillBoard(board)) return true;
      board[emptyIdx] = 0;
    }
  }
  return false;
}

/**
 * Counts solutions up to `limit` (used with limit=2 to guarantee a unique solution).
 * Picks the empty cell with the fewest legal candidates (MRV heuristic) for speed.
 */
function countSolutions(board: number[], limit = 2): number {
  let bestIdx = -1;
  let bestCandidates: number[] | null = null;

  for (let i = 0; i < 81; i++) {
    if (board[i] !== 0) continue;
    const cands: number[] = [];
    for (let n = 1; n <= 9; n++) {
      if (isValidPlacement(board, i, n)) cands.push(n);
    }
    if (cands.length === 0) return 0;
    if (bestCandidates === null || cands.length < bestCandidates.length) {
      bestCandidates = cands;
      bestIdx = i;
      if (cands.length === 1) break;
    }
  }

  if (bestIdx === -1) return 1;

  let total = 0;
  for (const num of bestCandidates!) {
    board[bestIdx] = num;
    total += countSolutions(board, limit - total);
    board[bestIdx] = 0;
    if (total >= limit) return total;
  }
  return total;
}

export function generateSudoku(difficulty: SudokuDifficulty): SudokuPuzzle {
  // A random removal order sometimes gets stuck above the clue target (common
  // for expert): try a few boards and keep the one with the fewest clues.
  let best = generateOnce(difficulty);
  for (let attempt = 1; attempt < 4; attempt++) {
    const clues = best.puzzle.filter(Boolean).length;
    if (clues <= TARGET_CLUES[difficulty]) break;
    const next = generateOnce(difficulty);
    if (next.puzzle.filter(Boolean).length < clues) best = next;
  }
  return best;
}

function generateOnce(difficulty: SudokuDifficulty): SudokuPuzzle {
  const solution = new Array<number>(81).fill(0);
  fillBoard(solution);

  const puzzle = [...solution];
  const targetClues = TARGET_CLUES[difficulty];
  const indices = shuffle(Array.from({ length: 81 }, (_, i) => i));

  let cluesRemaining = 81;
  for (const idx of indices) {
    if (cluesRemaining <= targetClues) break;
    const backup = puzzle[idx];
    puzzle[idx] = 0;

    const testBoard = [...puzzle];
    if (countSolutions(testBoard, 2) === 1) {
      cluesRemaining -= 1;
    } else {
      puzzle[idx] = backup;
    }
  }

  return { puzzle, solution, difficulty };
}

export function getRowColBox(idx: number) {
  const row = Math.floor(idx / 9);
  const col = idx % 9;
  const box = Math.floor(row / 3) * 3 + Math.floor(col / 3);
  return { row, col, box };
}
