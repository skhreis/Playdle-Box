/**
 * Reversi engine. Pure logic, no React.
 *
 * Board: 64 squares, index = row * 8 + col. 1 = player, -1 = AI, 0 = empty.
 */

export type Side = 1 | -1;
export type Board = number[];

export const SIZE = 8;

const DIRS: [number, number][] = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];

export function initialBoard(): Board {
  const b: Board = new Array(64).fill(0);
  b[27] = -1;
  b[36] = -1;
  b[28] = 1;
  b[35] = 1;
  return b;
}

/** Discs flipped by playing `sq`, ordered outward from the placed disc. */
export function flipsFor(board: Board, sq: number, side: Side): number[] {
  if (board[sq] !== 0) return [];
  const r0 = Math.floor(sq / SIZE);
  const c0 = sq % SIZE;
  const rays: number[][] = [];
  for (const [dr, dc] of DIRS) {
    const line: number[] = [];
    let r = r0 + dr;
    let c = c0 + dc;
    while (r >= 0 && r < SIZE && c >= 0 && c < SIZE && board[r * SIZE + c] === -side) {
      line.push(r * SIZE + c);
      r += dr;
      c += dc;
    }
    if (line.length && r >= 0 && r < SIZE && c >= 0 && c < SIZE && board[r * SIZE + c] === side) {
      rays.push(line);
    }
  }
  // Interleave rays by distance so the flip ripples outward
  const out: number[] = [];
  const longest = Math.max(0, ...rays.map((l) => l.length));
  for (let i = 0; i < longest; i++) for (const l of rays) if (i < l.length) out.push(l[i]);
  return out;
}

export function legalMoves(board: Board, side: Side): number[] {
  const moves: number[] = [];
  for (let sq = 0; sq < 64; sq++) {
    if (board[sq] === 0 && flipsFor(board, sq, side).length) moves.push(sq);
  }
  return moves;
}

export function applyMove(board: Board, sq: number, side: Side): { board: Board; flips: number[] } {
  const flips = flipsFor(board, sq, side);
  const b = board.slice();
  b[sq] = side;
  for (const f of flips) b[f] = side;
  return { board: b, flips };
}

export function count(board: Board, side: Side): number {
  let n = 0;
  for (const v of board) if (v === side) n++;
  return n;
}

/* ---------------------------------- AI ---------------------------------- */

const WEIGHTS = [
  120, -20, 20, 5, 5, 20, -20, 120,
  -20, -40, -5, -5, -5, -5, -40, -20,
  20, -5, 15, 3, 3, 15, -5, 20,
  5, -5, 3, 3, 3, 3, -5, 5,
  5, -5, 3, 3, 3, 3, -5, 5,
  20, -5, 15, 3, 3, 15, -5, 20,
  -20, -40, -5, -5, -5, -5, -40, -20,
  120, -20, 20, 5, 5, 20, -20, 120,
];

/** Evaluation from the AI's (side -1) point of view. */
function evaluate(board: Board): number {
  let pos = 0;
  let empties = 0;
  for (let i = 0; i < 64; i++) {
    const v = board[i];
    if (v === 0) empties++;
    else pos += WEIGHTS[i] * -v;
  }
  if (empties === 0) {
    return (count(board, -1) - count(board, 1)) * 1000;
  }
  const mob = legalMoves(board, -1).length - legalMoves(board, 1).length;
  return pos + mob * 6;
}

function search(board: Board, depth: number, alpha: number, beta: number, side: Side, passed: boolean): number {
  if (depth === 0) return evaluate(board);
  const moves = legalMoves(board, side);
  if (moves.length === 0) {
    if (passed) return (count(board, -1) - count(board, 1)) * 1000;
    return search(board, depth - 1, alpha, beta, side === 1 ? -1 : 1, true);
  }
  if (side === -1) {
    let best = -Infinity;
    for (const m of moves) {
      const v = search(applyMove(board, m, -1).board, depth - 1, alpha, beta, 1, false);
      if (v > best) best = v;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }
  let best = Infinity;
  for (const m of moves) {
    const v = search(applyMove(board, m, 1).board, depth - 1, alpha, beta, -1, false);
    if (v < best) best = v;
    if (best < beta) beta = best;
    if (alpha >= beta) break;
  }
  return best;
}

export type Difficulty = 'easy' | 'medium' | 'hard';

export function chooseAiMove(board: Board, difficulty: Difficulty): number | null {
  const moves = legalMoves(board, -1);
  if (moves.length === 0) return null;
  const shuffled = moves.slice().sort(() => Math.random() - 0.5);
  if (difficulty === 'easy') {
    // Greedy: the move that flips the most discs right now
    let best = shuffled[0];
    let bestN = -1;
    for (const m of shuffled) {
      const n = flipsFor(board, m, -1).length;
      if (n > bestN) {
        bestN = n;
        best = m;
      }
    }
    return best;
  }
  const empties = board.filter((v) => v === 0).length;
  let depth = difficulty === 'medium' ? 3 : 4;
  // Hard plays the ending out exactly when it is small enough
  if (difficulty === 'hard' && empties <= 9) depth = empties;
  // Order by positional weight for better pruning
  shuffled.sort((a, b) => WEIGHTS[b] - WEIGHTS[a]);
  let best = shuffled[0];
  let bestVal = -Infinity;
  let alpha = -Infinity;
  for (const m of shuffled) {
    const v = search(applyMove(board, m, -1).board, depth - 1, alpha, Infinity, 1, false);
    if (v > bestVal) {
      bestVal = v;
      best = m;
    }
    if (v > alpha) alpha = v;
  }
  return best;
}
