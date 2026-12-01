/**
 * Spades' "watch a demo": a fixed deal, your bid and your first cards in it.
 * The other seats still play at the chosen difficulty, but with a fixed random
 * stream (`demoAiTurn`), so the whole opening plays out the same way every time.
 * Pure (no React) so scripts/sim can check the plan is always legal.
 */
import { rankLabel, SUIT_SYMBOLS, type CardData } from '../../components/cards';
import { withSeed } from '../../lib/random';
import {
  aiBid,
  aiChooseCard,
  createSpadesMatch,
  Difficulty,
  legalCards,
  placeBid,
  playCard,
  resolveTrick,
  SpadesState,
} from './engine';

export const SPADES_DEMO_SEED = 223;

/** The difficulty sets the opponents (West, East); your partner always plays at medium. */
export function seatDifficulty(seat: number, difficulty: Difficulty): Difficulty {
  return seat === 2 ? 'medium' : difficulty;
}

/** How your card relates to the trick: you led it, followed suit, trumped with a spade, or threw off. */
export type SpadesLesson = 'lead' | 'follow' | 'trump' | 'throw';

export type SpadesDemoMove = { kind: 'bid'; bid: number } | { kind: 'play'; cardId: string; lesson: SpadesLesson };

export interface SpadesDemoStep {
  /** The table just before your move. */
  before: SpadesState;
  move: SpadesDemoMove;
}

export const cardName = (c: CardData) => `${rankLabel(c.rank)}${SUIT_SYMBOLS[c.suit]}`;

export function spadesDemoDeal(seed = SPADES_DEMO_SEED): SpadesState {
  return withSeed(seed, () => createSpadesMatch(300));
}

/** One AI bid or card during the demo: the real AI, with a random stream fixed by the position. */
export function demoAiTurn(s: SpadesState, difficulty: Difficulty, seed = SPADES_DEMO_SEED): SpadesState {
  const p = s.current;
  const key = seed * 7919 + s.played.length * 31 + p * 7 + s.bids.filter((b) => b !== null).length * 3;
  return withSeed(key, () => {
    if (s.phase === 'bidding') return placeBid(s, p, aiBid(s, p, seatDifficulty(p, difficulty)));
    return playCard(s, p, aiChooseCard(s, p, seatDifficulty(p, difficulty)).id);
  });
}

/** Applies your demo move; null if it is not legal here. */
export function applyDemoMove(s: SpadesState, m: SpadesDemoMove): SpadesState | null {
  if (s.current !== 0) return null;
  if (m.kind === 'bid') return s.phase === 'bidding' ? placeBid(s, 0, m.bid) : null;
  if (s.phase !== 'playing' || !legalCards(s, 0).some((c) => c.id === m.cardId)) return null;
  return playCard(s, 0, m.cardId);
}

function lessonOf(s: SpadesState, card: CardData): SpadesLesson {
  if (s.trick.length === 0) return 'lead';
  const led = s.trick[0].card.suit;
  if (card.suit === led) return 'follow';
  return card.suit === 'spades' ? 'trump' : 'throw';
}

/**
 * Your bid (the medium AI's estimate, never Nil) and your first `plays`
 * cards (the medium AI's choice), with the other seats played in between.
 */
export function planSpadesDemo(difficulty: Difficulty, plays = 3, seed = SPADES_DEMO_SEED): SpadesDemoStep[] {
  const steps: SpadesDemoStep[] = [];
  let s = spadesDemoDeal(seed);
  for (let guard = 0; guard < 120 && steps.length < plays + 1; guard++) {
    if (s.phase === 'trick_end') {
      s = resolveTrick(s);
      continue;
    }
    if (s.phase !== 'bidding' && s.phase !== 'playing') break;
    if (s.current !== 0) {
      s = demoAiTurn(s, difficulty, seed);
      continue;
    }
    let move: SpadesDemoMove;
    if (s.phase === 'bidding') {
      move = { kind: 'bid', bid: Math.max(1, aiBid(s, 0, 'medium')) };
    } else {
      const card = aiChooseCard(s, 0, 'medium');
      move = { kind: 'play', cardId: card.id, lesson: lessonOf(s, card) };
    }
    const next = applyDemoMove(s, move);
    if (!next) break;
    steps.push({ before: s, move });
    s = next;
  }
  return steps;
}
