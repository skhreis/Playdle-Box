/**
 * Hearts' "watch a demo": a fixed deal, the 3 cards you pass and your first
 * cards in it. The other seats still play at the chosen difficulty, but with a
 * fixed random stream (`demoPass`, `demoAiCard`), so the whole opening plays
 * out the same way every time. Pure (no React) so scripts/sim can check it.
 */
import { rankLabel, SUIT_SYMBOLS, type CardData } from '../../components/cards';
import { withSeed } from '../../lib/random';
import {
  cardPenaltyPoints,
  chooseAiPassCards,
  chooseSmartCard,
  createHeartsMatch,
  Difficulty,
  executePass,
  getLegalCards,
  HeartsState,
  playCard,
  resolveCompletedTrick,
} from './engine';

export const HEARTS_DEMO_SEED = 1351;

/** How your card relates to the trick. `dump`: void in the led suit, so a point card goes to someone else. */
export type HeartsLesson = 'open' | 'lead' | 'follow' | 'dump' | 'throw';

export interface HeartsDemoPlay {
  before: HeartsState;
  cardId: string;
  lesson: HeartsLesson;
}

export interface HeartsDemoPlan {
  /** The 3 cards you pass (the most dangerous ones). */
  pass: string[];
  plays: HeartsDemoPlay[];
}

export const cardName = (c: CardData) => `${rankLabel(c.rank)}${SUIT_SYMBOLS[c.suit]}`;

export function heartsDemoDeal(seed = HEARTS_DEMO_SEED): HeartsState {
  return withSeed(seed, () => createHeartsMatch(50));
}

/** The pass as the screen makes it, with the AI's passes on a fixed random stream. */
export function demoPass(s: HeartsState, ids: string[], difficulty: Difficulty, seed = HEARTS_DEMO_SEED): HeartsState {
  return withSeed(seed * 7919 + 1, () => executePass(s, ids, ['medium', difficulty, difficulty, difficulty]));
}

/** An AI card during the demo: the real AI, with a random stream fixed by the position. */
export function demoAiCard(s: HeartsState, difficulty: Difficulty, seed = HEARTS_DEMO_SEED): CardData {
  const key = seed * 7919 + (s.played?.length ?? 0) * 31 + s.currentPlayer * 7 + 2;
  return withSeed(key, () => chooseSmartCard(s, s.currentPlayer, difficulty));
}

export function isLegalDemoCard(s: HeartsState, cardId: string): boolean {
  return s.phase === 'playing' && s.currentPlayer === 0 && getLegalCards(s, 0).some((c) => c.id === cardId);
}

function lessonOf(s: HeartsState, card: CardData): HeartsLesson {
  if (s.trick.length === 0) return s.trickNumber === 1 ? 'open' : 'lead';
  if (card.suit === s.trick[0].card.suit) return 'follow';
  return cardPenaltyPoints(card) > 0 ? 'dump' : 'throw';
}

/** Your pass and first `plays` cards (the medium AI's choices), with the other seats in between. */
export function planHeartsDemo(difficulty: Difficulty, plays = 3, seed = HEARTS_DEMO_SEED): HeartsDemoPlan {
  const deal = heartsDemoDeal(seed);
  const pass = chooseAiPassCards(deal.hands[0], 'medium');
  const out: HeartsDemoPlay[] = [];
  let s = deal.phase === 'passing' ? demoPass(deal, pass, difficulty, seed) : deal;
  for (let guard = 0; guard < 120 && out.length < plays; guard++) {
    if (s.phase === 'trick_end') {
      s = resolveCompletedTrick(s);
      continue;
    }
    if (s.phase !== 'playing') break;
    if (s.currentPlayer !== 0) {
      s = playCard(s, s.currentPlayer, demoAiCard(s, difficulty, seed).id);
      continue;
    }
    const card = chooseSmartCard(s, 0, 'medium');
    if (!isLegalDemoCard(s, card.id)) break;
    out.push({ before: s, cardId: card.id, lesson: lessonOf(s, card) });
    s = playCard(s, 0, card.id);
  }
  return { pass, plays: out };
}
