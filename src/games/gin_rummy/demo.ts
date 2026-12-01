/**
 * Gin Rummy's "watch a demo": a fixed deal and your first two turns in it.
 * The AI still plays at the chosen difficulty, but with a fixed random stream
 * (`demoAiTurn`), so the whole opening plays out the same way every time.
 * Pure (no React) so scripts/sim can check the plan is always legal.
 */
import { rankLabel, SUIT_SYMBOLS, type CardData } from '../../components/cards';
import { withSeed } from '../../lib/random';
import {
  aiDiscard,
  aiDraw,
  bestArrangement,
  cardValue,
  createGinMatch,
  deadwoodAfterDiscard,
  Difficulty,
  discardCard,
  drawFromDiscard,
  drawFromStock,
  GinState,
} from './engine';

export const GIN_DEMO_SEED = 8;

export type GinDemoMove = { kind: 'draw'; from: 'stock' | 'discard' } | { kind: 'discard'; cardId: string };

export interface GinDemoStep {
  /** The table just before your move. */
  before: GinState;
  move: GinDemoMove;
}

export const cardName = (c: CardData) => `${rankLabel(c.rank)}${SUIT_SYMBOLS[c.suit]}`;

export function ginDemoDeal(seed = GIN_DEMO_SEED): GinState {
  return withSeed(seed, () => createGinMatch(100));
}

/** One AI draw or discard during the demo: the real AI, with a random stream fixed by the position. */
export function demoAiTurn(s: GinState, difficulty: Difficulty, seed = GIN_DEMO_SEED): GinState {
  const key = seed * 7919 + s.stock.length * 31 + s.discard.length * 7 + (s.phase === 'draw' ? 1 : 2);
  return withSeed(key, () => (s.phase === 'draw' ? aiDraw(s, difficulty) : aiDiscard(s, difficulty)));
}

/** Applies your demo move; null if it is not legal here. */
export function applyDemoMove(s: GinState, m: GinDemoMove): GinState | null {
  if (s.current !== 0) return null;
  if (m.kind === 'draw') {
    if (s.phase !== 'draw') return null;
    if (m.from === 'stock') return s.stock.length ? drawFromStock(s, 0) : null;
    return s.discard.length ? drawFromDiscard(s, 0) : null;
  }
  if (s.phase !== 'discard' || m.cardId === s.takenFromDiscard) return null;
  if (!s.hands[0].some((c) => c.id === m.cardId)) return null;
  return discardCard(s, 0, m.cardId);
}

/** The throw that leaves the least deadwood (the highest card on a tie). */
export function bestThrow(s: GinState): CardData {
  const hand = s.hands[0];
  let best: { card: CardData; dw: number } | null = null;
  for (const c of hand) {
    if (c.id === s.takenFromDiscard) continue;
    const dw = deadwoodAfterDiscard(hand, c.id);
    if (!best || dw < best.dw || (dw === best.dw && cardValue(c) > cardValue(best.card))) best = { card: c, dw };
  }
  return best!.card;
}

/** Deadwood of your 10 cards. */
export const deadwoodOf = (hand: CardData[]) => bestArrangement(hand).deadwoodValue;

/** Your first `turns` turns (draw like the medium AI, throw the worst deadwood), the AI in between. */
export function planGinDemo(difficulty: Difficulty, turns = 2, seed = GIN_DEMO_SEED): GinDemoStep[] {
  const steps: GinDemoStep[] = [];
  let s = ginDemoDeal(seed);
  for (let guard = 0; guard < 40 && steps.length < turns * 2; guard++) {
    if (s.phase !== 'draw' && s.phase !== 'discard') break;
    if (s.current !== 0) {
      s = demoAiTurn(s, difficulty, seed);
      continue;
    }
    let move: GinDemoMove;
    if (s.phase === 'draw') {
      move = { kind: 'draw', from: aiDraw(s, 'medium', 0).takenFromDiscard ? 'discard' : 'stock' };
    } else {
      move = { kind: 'discard', cardId: bestThrow(s).id };
    }
    const next = applyDemoMove(s, move);
    if (!next) break;
    steps.push({ before: s, move });
    s = next;
  }
  return steps;
}
