/**
 * Dominoes' "watch a demo": a fixed 2-player deal and your first tiles in it.
 * The AI still plays at the chosen difficulty, but with a fixed random stream
 * (`demoAiChoice`), so the whole opening plays out the same way every time.
 * Pure (no React) so scripts/sim can check the plan is always legal.
 */
import { withSeed } from '../../lib/random';
import {
  aiChoice,
  canPlay,
  deal,
  Difficulty,
  End,
  pass,
  play,
  playableEnds,
  roundOutcome,
  RoundState,
} from './engine';

export const DOMINOES_DEMO_SEED = 6;
export const DOMINOES_DEMO_PLAYERS = 2;

export interface DominoesDemoStep {
  /** The line just before your tile. */
  before: RoundState;
  tileId: number;
  end: End;
}

export function dominoesDemoDeal(seed = DOMINOES_DEMO_SEED): RoundState {
  return withSeed(seed, () => deal(DOMINOES_DEMO_PLAYERS));
}

/** The AI's tile during the demo: the real AI, with a random stream fixed by the position. */
export function demoAiChoice(
  r: RoundState,
  difficulty: Difficulty,
  seed = DOMINOES_DEMO_SEED
): { tileId: number; end: End } | null {
  const key = seed * 7919 + r.line.length * 31 + r.current * 7 + r.passes;
  return withSeed(key, () => aiChoice(r, difficulty));
}

/** One AI turn as the table plays it: a tile, or a pass. */
export function demoAiTurn(r: RoundState, difficulty: Difficulty, seed = DOMINOES_DEMO_SEED): RoundState {
  const choice = demoAiChoice(r, difficulty, seed);
  return choice ? play(r, choice.tileId, choice.end) : pass(r);
}

export function isLegalDemoTile(r: RoundState, tileId: number, end: End): boolean {
  if (r.current !== 0) return false;
  const tile = r.hands[0].find((t) => t.id === tileId);
  return !!tile && playableEnds(r, tile).includes(end);
}

/** Your first `count` tiles (the heaviest that fits, doubles first on a tie), the AI in between. */
export function planDominoesDemo(difficulty: Difficulty, count = 3, seed = DOMINOES_DEMO_SEED): DominoesDemoStep[] {
  const steps: DominoesDemoStep[] = [];
  let r = dominoesDemoDeal(seed);
  for (let guard = 0; guard < 60 && steps.length < count && !roundOutcome(r); guard++) {
    if (r.current !== 0) {
      r = demoAiTurn(r, difficulty, seed);
      continue;
    }
    if (!canPlay(r, 0)) {
      // The table passes for you when nothing fits.
      r = pass(r);
      continue;
    }
    const choice = aiChoice(r, 'medium');
    if (!choice || !isLegalDemoTile(r, choice.tileId, choice.end)) break;
    steps.push({ before: r, tileId: choice.tileId, end: choice.end });
    r = play(r, choice.tileId, choice.end);
  }
  return steps;
}
