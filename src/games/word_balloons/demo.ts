/**
 * Word Balloons' "watch a demo": a fixed word and three guesses (right,
 * wrong, right). Pure (no React) so scripts/sim can check the guesses.
 */
import { withSeed } from '../../lib/random';
import { BALLOON_COUNT, BalloonRound, isSolved, pickBalloonWord, wrongCount } from './engine';

export const WORD_BALLOONS_DEMO_SEED = 3;

export interface BalloonDemoGuess {
  letter: string;
  hit: boolean;
}

export function wordBalloonsDemoDeal(): BalloonRound {
  return withSeed(WORD_BALLOONS_DEMO_SEED, () => pickBalloonWord('medium', []));
}

const VOWELS = 'EAOIU';
const COMMON = 'ETAOINSRHLDCUMP';

/** A vowel in the word, a common letter that is not, then another letter that is. */
export function planWordBalloonsDemo(round: BalloonRound): BalloonDemoGuess[] {
  const word = round.word;
  const guessed = new Set<string>();
  const plan: BalloonDemoGuess[] = [];
  const legal = (l: string | undefined): l is string =>
    !!l &&
    !guessed.has(l) &&
    !isSolved(word, guessed) &&
    wrongCount(word, guessed) < BALLOON_COUNT &&
    !isSolved(word, new Set([...guessed, l]));
  const take = (l: string | undefined) => {
    if (!legal(l)) return;
    guessed.add(l);
    plan.push({ letter: l, hit: word.includes(l) });
  };
  take(VOWELS.split('').find((v) => word.includes(v)));
  take(COMMON.split('').find((l) => !word.includes(l)));
  take(COMMON.split('').find((l) => word.includes(l) && !guessed.has(l)));
  return plan;
}
