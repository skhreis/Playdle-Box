/**
 * Word Balloons logic (no React). A friendly hangman: guess the hidden word
 * letter by letter; every wrong letter pops one of the balloons.
 */
import { WORD_THEMES } from '../words/themes';

export const BALLOON_COUNT = 6;

export type WordLength = 'short' | 'medium' | 'long';

export interface BalloonRound {
  word: string;
  themeId: string;
  themeEn: string;
  themeAr: string;
}

const RANGES: Record<WordLength, [number, number]> = {
  short: [3, 5],
  medium: [6, 6],
  long: [7, 8],
};

export function pickBalloonWord(length: WordLength, recent: string[]): BalloonRound {
  const [lo, hi] = RANGES[length];
  const pool: BalloonRound[] = [];
  for (const t of WORD_THEMES) {
    for (const w of t.words) {
      if (w.length >= lo && w.length <= hi) {
        pool.push({ word: w, themeId: t.id, themeEn: t.nameEn, themeAr: t.nameAr });
      }
    }
  }
  const fresh = pool.filter((p) => !recent.includes(p.word));
  const from = fresh.length ? fresh : pool;
  return from[Math.floor(Math.random() * from.length)];
}

export function isSolved(word: string, guessed: ReadonlySet<string>): boolean {
  return word.split('').every((ch) => guessed.has(ch));
}

export function wrongCount(word: string, guessed: ReadonlySet<string>): number {
  let n = 0;
  guessed.forEach((ch) => {
    if (!word.includes(ch)) n++;
  });
  return n;
}
