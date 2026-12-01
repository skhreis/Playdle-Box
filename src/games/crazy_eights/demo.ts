/**
 * Crazy Eights' "watch a demo": a fixed deal and the moves you make in it.
 * The AI still plays at the chosen difficulty, but with a fixed random stream
 * (`demoAiAction`), so the whole opening plays out the same way every time.
 * Pure (no React) so scripts/sim can check the plan is always legal.
 */
import { rankLabel, SUIT_SYMBOLS, type CardData, type Suit } from '../../components/cards';
import { withSeed } from '../../lib/random';
import {
  AiAction,
  canDraw,
  chooseAiAction,
  createCrazyEightsGame,
  CrazyEightsState,
  Difficulty,
  drawCard,
  favouriteSuit,
  pass,
  playableCards,
  playCard,
  topCard,
} from './engine';

export const CRAZY_EIGHTS_DEMO_SEED = 696;

export type CrazyEightsLesson = 'suit' | 'rank' | 'eight';

export type CrazyEightsDemoMove =
  | { kind: 'play'; cardId: string; suit?: Suit; lesson: CrazyEightsLesson }
  | { kind: 'draw' };

export interface CrazyEightsDemoStep {
  /** The table just before your move. */
  before: CrazyEightsState;
  move: CrazyEightsDemoMove;
}

export const cardName = (c: CardData) => `${rankLabel(c.rank)}${SUIT_SYMBOLS[c.suit]}`;

export function crazyEightsDemoDeal(seed = CRAZY_EIGHTS_DEMO_SEED): CrazyEightsState {
  return withSeed(seed, () => createCrazyEightsGame());
}

/** The AI's choice during the demo: the real AI, with a random stream fixed by the position. */
export function demoAiAction(s: CrazyEightsState, difficulty: Difficulty, seed = CRAZY_EIGHTS_DEMO_SEED): AiAction {
  const key = seed * 7919 + s.discard.length * 131 + s.drawPile.length * 17 + s.turn * 5 + s.drawsThisTurn;
  return withSeed(key, () => chooseAiAction(s, difficulty));
}

/** Applies an AI action exactly as the board does. */
export function applyAiAction(s: CrazyEightsState, a: AiAction): CrazyEightsState {
  if (a.kind === 'play') return playCard(s, a.cardId, a.suit) ?? s;
  if (a.kind === 'draw') return drawCard(s)?.state ?? s;
  return pass(s);
}

/** Applies your demo move; null if it is not legal here. */
export function applyDemoMove(s: CrazyEightsState, m: CrazyEightsDemoMove): CrazyEightsState | null {
  if (s.turn !== 0 || s.winner !== null) return null;
  if (m.kind === 'draw') return canDraw(s, 0) ? (drawCard(s)?.state ?? null) : null;
  return playCard(s, m.cardId, m.suit);
}

/** Your move: show each idea once (rank match, suit match, the wild 8), draw when nothing fits. */
function chooseMove(s: CrazyEightsState, shown: Set<string>): CrazyEightsDemoMove | null {
  const top = topCard(s);
  const playable = playableCards(s, 0);
  const plain = playable.filter((c) => c.rank !== 8);
  const byRank = plain.filter((c) => c.rank === top.rank && c.suit !== s.activeSuit);
  const bySuit = plain
    .filter((c) => c.suit === s.activeSuit)
    .sort((a, b) => b.rank - a.rank);
  const eight = playable.find((c) => c.rank === 8);
  const play = (c: CardData, lesson: CrazyEightsLesson): CrazyEightsDemoMove => ({ kind: 'play', cardId: c.id, lesson });
  // Eights are saved for when nothing else fits (the tip the demo ends on).
  if (byRank.length && !shown.has('rank')) return play(byRank[0], 'rank');
  if (bySuit.length) return play(bySuit[0], 'suit');
  if (byRank.length) return play(byRank[0], 'rank');
  if (eight) {
    const rest = s.hands[0].filter((c) => c.id !== eight.id);
    return { kind: 'play', cardId: eight.id, suit: favouriteSuit(rest, s.activeSuit), lesson: 'eight' };
  }
  if (canDraw(s, 0)) return { kind: 'draw' };
  return null;
}

/** Your first `count` moves in the demo deal, with the AI's replies played in between. */
export function planCrazyEightsDemo(
  difficulty: Difficulty,
  count = 4,
  seed = CRAZY_EIGHTS_DEMO_SEED
): CrazyEightsDemoStep[] {
  const steps: CrazyEightsDemoStep[] = [];
  const shown = new Set<string>();
  let s = crazyEightsDemoDeal(seed);
  for (let guard = 0; guard < 80 && steps.length < count && s.winner === null; guard++) {
    if (s.turn !== 0) {
      s = applyAiAction(s, demoAiAction(s, difficulty, seed));
      continue;
    }
    const move = chooseMove(s, shown);
    if (!move) break;
    const next = applyDemoMove(s, move);
    if (!next) break;
    steps.push({ before: s, move });
    shown.add(move.kind === 'draw' ? 'draw' : move.lesson);
    s = next;
  }
  return steps;
}
