/**
 * Word Wheel logic (no React).
 *
 * A round picks a 6 or 7 letter base word from the built-in dictionary and
 * lists every dictionary word of 3+ letters that its letters can make (each
 * letter used at most as often as it appears). Only base words whose target
 * set has 8–20 words are used, so every round is a fair, finite puzzle.
 */
import { dictionaryWords } from '../words/dictionary';

export const MIN_TARGETS = 8;
export const MAX_TARGETS = 20;

export type BaseLength = 6 | 7;

export interface WheelRound {
  base: string;
  /** Letters in wheel order. */
  letters: string[];
  /** Sorted by length, then alphabetically. */
  targets: string[];
}

type Counts = Int8Array;

function countLetters(word: string): Counts {
  const c = new Int8Array(26);
  for (let i = 0; i < word.length; i++) c[word.charCodeAt(i) - 65]++;
  return c;
}

function fits(word: Counts, pool: Counts): boolean {
  for (let i = 0; i < 26; i++) if (word[i] > pool[i]) return false;
  return true;
}

export function sortTargets(words: string[]): string[] {
  return [...words].sort((a, b) => a.length - b.length || a.localeCompare(b));
}

/** All dictionary words that can be built from `letters`. */
export function wordsFromLetters(letters: string): string[] {
  const pool = countLetters(letters);
  const out: string[] = [];
  for (const w of dictionaryWords()) {
    if (w.length <= letters.length && fits(countLetters(w), pool)) out.push(w);
  }
  return sortTargets(out);
}

const candidateCache: Partial<Record<BaseLength, string[]>> = {};

/** Base words of the given length whose target set is 8–20 words. */
export function baseCandidates(length: BaseLength): string[] {
  const cached = candidateCache[length];
  if (cached) return cached;
  const words = dictionaryWords();
  const counted = words.map((w) => ({ w, c: countLetters(w) }));
  const result: string[] = [];
  for (const { w, c } of counted) {
    if (w.length !== length) continue;
    let n = 0;
    for (const other of counted) {
      if (other.w.length <= length && fits(other.c, c)) {
        n++;
        if (n > MAX_TARGETS) break;
      }
    }
    if (n >= MIN_TARGETS && n <= MAX_TARGETS) result.push(w);
  }
  candidateCache[length] = result;
  return result;
}

export function shuffleLetters(letters: string[], avoidSame = true): string[] {
  const next = [...letters];
  for (let attempt = 0; attempt < 8; attempt++) {
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    if (!avoidSame || next.join('') !== letters.join('')) break;
  }
  return next;
}

export function createWheelRound(length: BaseLength, previousBase?: string): WheelRound {
  let pool = baseCandidates(length);
  if (pool.length === 0) pool = baseCandidates(length === 6 ? 7 : 6);
  const choices = pool.length > 1 ? pool.filter((w) => w !== previousBase) : pool;
  const base = choices[Math.floor(Math.random() * choices.length)];
  const targets = wordsFromLetters(base);
  let letters = shuffleLetters(base.split(''));
  // Never show the base word spelled out around the wheel.
  if (letters.join('') === base) letters = shuffleLetters(letters);
  return { base, letters, targets };
}
