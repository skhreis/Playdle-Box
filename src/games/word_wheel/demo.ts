/**
 * Word Wheel's "watch a demo": a fixed 6-letter wheel and the first words to
 * spell. Pure (no React) so scripts/sim can check every planned word is a
 * target that the wheel's letters can spell.
 */
import { withSeed } from '../../lib/random';
import { createWheelRound, WheelRound } from './engine';

export const WORD_WHEEL_DEMO_SEED = 5;

export interface WordWheelDemoMove {
  word: string;
  /** Wheel positions to tap, in order. */
  path: number[];
}

export function wordWheelDemoDeal(): WheelRound {
  return withSeed(WORD_WHEEL_DEMO_SEED, () => createWheelRound(6));
}

/** Wheel positions that spell `word` (each letter used once), or null. */
export function pathFor(letters: string[], word: string): number[] | null {
  const used = new Set<number>();
  const path: number[] = [];
  for (const ch of word) {
    const i = letters.findIndex((l, k) => l === ch && !used.has(k));
    if (i < 0) return null;
    used.add(i);
    path.push(i);
  }
  return path;
}

/** A short word first, then the full wheel word. */
export function planWordWheelDemo(round: WheelRound): WordWheelDemoMove[] {
  const shortWord = round.targets.find((t) => t.length === 3) ?? round.targets[0];
  const plan: WordWheelDemoMove[] = [];
  for (const word of [shortWord, round.base]) {
    if (!word || !round.targets.includes(word) || plan.some((m) => m.word === word)) continue;
    const path = pathFor(round.letters, word);
    if (path) plan.push({ word, path });
  }
  return plan;
}
