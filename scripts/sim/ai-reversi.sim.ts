import {
  applyMove,
  Board,
  chooseAiMove,
  count,
  Difficulty,
  flipsFor,
  initialBoard,
  legalMoves,
  Side,
} from '../../src/games/reversi/engine';
import { check, forSeeds, pct, Sim } from './lib';

/** Swaps colours so side 1 can use the AI (which plays side -1). */
const mirror = (b: Board): Board => b.map((v) => -v);

/** Plays a game; returns the winning side or 0 for a draw. Side 1 moves first. */
function playGame(first: Difficulty, second: Difficulty, failures: string[], tag: string): Side | 0 | null {
  let board = initialBoard();
  let side: Side = 1;
  for (let ply = 0; ply < 130; ply++) {
    const moves = legalMoves(board, side);
    if (moves.length === 0) {
      const other: Side = side === 1 ? -1 : 1;
      if (legalMoves(board, other).length === 0) {
        const a = count(board, 1);
        const b = count(board, -1);
        return a === b ? 0 : a > b ? 1 : -1;
      }
      side = other;
      continue;
    }
    const sq = side === -1 ? chooseAiMove(board, second) : chooseAiMove(mirror(board), first);
    if (sq === null || !moves.includes(sq)) {
      failures.push(`${tag}: illegal AI move ${sq}`);
      return null;
    }
    const flips = flipsFor(board, sq, side);
    const before = count(board, side) + count(board, side === 1 ? -1 : 1);
    board = applyMove(board, sq, side).board;
    check(failures, count(board, side) + count(board, side === 1 ? -1 : 1) === before + 1, `${tag}: disc count wrong`);
    check(failures, flips.length > 0 && flips.every((f) => board[f] === side), `${tag}: flips not applied`);
    side = side === 1 ? -1 : 1;
  }
  failures.push(`${tag}: game did not end`);
  return null;
}

function matchup(a: Difficulty, b: Difficulty, games: number, failures: string[]) {
  let score = 0;
  let wins = 0;
  let draws = 0;
  let decided = 0;
  forSeeds(games, failures, (seed) => {
    const aFirst = seed % 2 === 0;
    const w = playGame(aFirst ? a : b, aFirst ? b : a, failures, `${a} vs ${b} seed ${seed}`);
    if (w === null) return;
    decided++;
    if (w === 0) {
      draws++;
      score += 0.5;
    } else if ((w === 1) === aFirst) {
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
        ['medium', 'easy', 0.7, 100],
        ['hard', 'medium', 0.6, 50],
        ['hard', 'easy', 0.8, 40],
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
