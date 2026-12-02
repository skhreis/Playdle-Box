import {
  AI_DEPTH,
  applyMove,
  Board,
  chooseAiMove,
  countPieces,
  Difficulty,
  DRAW_PLIES,
  initialBoard,
  isDark,
  legalMoves,
  Move,
  Side,
} from '../../src/games/checkers/engine';
import { check, forSeeds, pct, Sim } from './lib';

const MAX_PLIES = 600;

/** Rotates the board 180° and swaps colours, so side 1 can use the AI (which plays side -1). */
function mirror(b: Board): Board {
  return b
    .slice()
    .reverse()
    .map((v) => (v === 0 ? 0 : -v));
}
function mirrorMove(m: Move): Move {
  return { from: 63 - m.from, path: m.path.map((x) => 63 - x), captures: m.captures.map((x) => 63 - x) };
}

function sameMove(a: Move, b: Move): boolean {
  return a.from === b.from && a.path.join() === b.path.join() && a.captures.join() === b.captures.join();
}

/** Plays a game; returns the winning side or 0 for a draw. `bottom` moves first. */
function playGame(bottom: Difficulty, top: Difficulty, failures: string[], tag: string): Side | 0 | null {
  let board = initialBoard();
  let side: Side = 1;
  let quiet = 0;
  for (let ply = 0; ply < MAX_PLIES; ply++) {
    const moves = legalMoves(board, side);
    if (moves.length === 0) return side === 1 ? -1 : 1;
    if (quiet >= DRAW_PLIES) return 0;
    const diff = side === 1 ? bottom : top;
    const move =
      side === -1 ? chooseAiMove(board, AI_DEPTH[diff]) : (() => {
        const m = chooseAiMove(mirror(board), AI_DEPTH[diff]);
        return m && mirrorMove(m);
      })();
    if (!move || !moves.some((m) => sameMove(m, move))) {
      failures.push(`${tag}: illegal or missing AI move at ply ${ply}`);
      return null;
    }
    // Captures are mandatory and take the whole chain
    if (moves.some((m) => m.captures.length) && !move.captures.length) failures.push(`${tag}: skipped a capture`);
    const before = countPieces(board, side === 1 ? -1 : 1);
    board = applyMove(board, move);
    const after = countPieces(board, side === 1 ? -1 : 1);
    check(failures, before - after === move.captures.length, `${tag}: capture count mismatch`);
    check(failures, board.every((v, sq) => v === 0 || isDark(sq)), `${tag}: piece on a light square`);
    check(failures, countPieces(board, 1) <= 12 && countPieces(board, -1) <= 12, `${tag}: too many pieces`);
    // Men never stand on their own crowning row
    check(failures, !board.some((v, sq) => (v === 1 && sq < 8) || (v === -1 && sq >= 56)), `${tag}: uncrowned man on the king row`);
    quiet = move.captures.length ? 0 : quiet + 1;
    side = side === 1 ? -1 : 1;
  }
  failures.push(`${tag}: game did not end in ${MAX_PLIES} plies`);
  return null;
}

function matchup(a: Difficulty, b: Difficulty, games: number, failures: string[]) {
  let score = 0;
  let wins = 0;
  let draws = 0;
  let decided = 0;
  forSeeds(games, failures, (seed) => {
    const aBottom = seed % 2 === 0;
    const w = playGame(aBottom ? a : b, aBottom ? b : a, failures, `${a} vs ${b} seed ${seed}`);
    if (w === null) return;
    decided++;
    if (w === 0) {
      draws++;
      score += 0.5;
    } else if ((w === 1) === aBottom) {
      wins++;
      score += 1;
    }
  });
  return {
    rate: decided ? score / decided : 0,
    line: `${a} vs ${b}: ${a} scores ${pct(score, decided)} (wins ${wins}, draws ${draws}, losses ${decided - wins - draws} of ${decided})`,
  };
}

const sims: Sim[] = [
  {
    name: 'difficulty ladder + rules',
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      const pairs: [Difficulty, Difficulty, number, number][] = [
        ['medium', 'easy', 0.6, 80],
        ['hard', 'medium', 0.6, 40],
        ['hard', 'easy', 0.7, 30],
      ];
      for (const [a, b, min, games] of pairs) {
        const r = matchup(a, b, games, failures);
        lines.push(r.line);
        check(failures, r.rate >= min, `${a} should score >= ${min * 100}% vs ${b} (got ${(r.rate * 100).toFixed(1)}%)`);
      }
      return { lines, failures };
    },
  },
];
export default sims;
