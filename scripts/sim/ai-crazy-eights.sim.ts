import {
  canDraw,
  canPass,
  chooseAiAction,
  createCrazyEightsGame,
  CrazyEightsState,
  Difficulty,
  drawCard,
  isPlayable,
  pass,
  playCard,
  PLAYERS,
} from "../../src/games/crazy_eights/engine";
import { check, forSeeds, pct, Sim } from "./lib";

const MAX_STEPS = 3000;

function allIds(g: CrazyEightsState): string[] {
  return [...g.hands.flat(), ...g.drawPile, ...g.discard].map((c) => c.id);
}

/** Plays one round with the given seat difficulties; returns the winner. */
function playRound(
  seats: Difficulty[],
  failures: string[],
  tag: string,
): number | null {
  let g = createCrazyEightsGame();
  for (let step = 0; step < MAX_STEPS; step++) {
    const ids = allIds(g);
    if (ids.length !== 52 || new Set(ids).size !== 52) {
      failures.push(
        `${tag}: card conservation broken (${ids.length} cards, ${new Set(ids).size} unique)`,
      );
      return null;
    }
    if (g.winner !== null) {
      if (!g.blocked)
        check(
          failures,
          g.hands[g.winner].length === 0,
          `${tag}: winner still holds cards`,
        );
      else {
        const min = Math.min(...g.hands.map((h) => h.length));
        check(
          failures,
          g.hands[g.winner].length === min,
          `${tag}: blocked winner does not hold fewest cards`,
        );
      }
      return g.winner;
    }
    const p = g.turn;
    const action = chooseAiAction(g, seats[p]);
    if (action.kind === "play") {
      const card = g.hands[p].find((c) => c.id === action.cardId);
      if (!card || !isPlayable(g, card)) {
        failures.push(`${tag}: AI chose an illegal card ${action.cardId}`);
        return null;
      }
      const next = playCard(g, action.cardId, action.suit);
      if (!next) {
        failures.push(`${tag}: playCard refused AI move ${action.cardId}`);
        return null;
      }
      check(
        failures,
        next.activeSuit === (card.rank === 8 ? action.suit : card.suit),
        `${tag}: wrong active suit`,
      );
      g = next;
    } else if (action.kind === "draw") {
      if (!canDraw(g, p)) {
        failures.push(`${tag}: AI drew when not allowed`);
        return null;
      }
      g = drawCard(g)!.state;
    } else {
      if (!canPass(g, p)) {
        failures.push(`${tag}: AI passed with a move available`);
        return null;
      }
      g = pass(g);
    }
  }
  failures.push(`${tag}: round did not end in ${MAX_STEPS} steps`);
  return null;
}

/**
 * Two seats play `a` and two play `b` (A B A B, rotated each game).
 * Returns the share of rounds won by an `a` seat; 50% is an even match.
 */
function matchup(a: Difficulty, b: Difficulty, games: number, failures: string[]) {
  let aWins = 0;
  let decided = 0;
  forSeeds(games, failures, (seed) => {
    const seats: Difficulty[] = [];
    for (let i = 0; i < PLAYERS; i++) seats.push((i + seed) % 2 === 0 ? a : b);
    const w = playRound(seats, failures, `${a} vs ${b} seed ${seed}`);
    if (w === null) return;
    decided++;
    if (seats[w] === a) aWins++;
  });
  const rate = decided ? aWins / decided : 0;
  return { rate, line: `2 ${a} vs 2 ${b} seats: ${a} wins ${pct(aWins, decided)} of ${decided} rounds` };
}

const sims: Sim[] = [
  {
    name: "rules + invariants, all difficulties",
    run: () => {
      const failures: string[] = [];
      const diffs: Difficulty[] = ["easy", "medium", "hard"];
      forSeeds(300, failures, (seed) => {
        const seats = [0, 1, 2, 3].map((i) => diffs[(i + seed) % 3]);
        playRound(seats, failures, `mixed seed ${seed}`);
      });
      return {
        lines: ["300 four-player rounds with mixed difficulties"],
        failures,
      };
    },
  },
  {
    name: "difficulty ladder",
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      // Crazy Eights is mostly luck: even a random player against a Monte
      // Carlo searcher only drops to about 40/60, so the steps are smaller here.
      const pairs: [Difficulty, Difficulty, number, number][] = [
        ["medium", "easy", 0.535, 3000],
        ["hard", "medium", 0.54, 600],
        ["hard", "easy", 0.57, 600],
      ];
      for (const [a, b, min, games] of pairs) {
        const r = matchup(a, b, games, failures);
        lines.push(r.line);
        check(
          failures,
          r.rate >= min,
          `${a} should beat ${b} in >= ${(min * 100).toFixed(0)}% (got ${(r.rate * 100).toFixed(1)}%)`,
        );
      }
      return { lines, failures };
    },
  },
];
export default sims;
