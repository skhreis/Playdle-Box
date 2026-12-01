/**
 * Crossword's "watch a demo": a fixed mini grid, one across answer and a down
 * answer that crosses it. Pure (no React) so scripts/sim can check that every
 * typed letter lands on a white square and matches the solution.
 */
import { withSeed } from '../../lib/random';
import { CrosswordPuzzle, generateCrossword, PlacedWord } from './generator';

export const CROSSWORD_DEMO_SEED = 4;

export interface CrosswordDemoMove {
  word: PlacedWord;
  /** Cells still empty when this word is typed (crossing letters are already there). */
  cells: { r: number; c: number; letter: string }[];
}

export function crosswordDemoDeal(): CrosswordPuzzle {
  return withSeed(CROSSWORD_DEMO_SEED, () => generateCrossword('mini'));
}

export function wordCells(w: PlacedWord): { r: number; c: number }[] {
  return w.word.split('').map((_, i) => ({
    r: w.row + (w.direction === 'down' ? i : 0),
    c: w.col + (w.direction === 'across' ? i : 0),
  }));
}

/** True when every letter of `w` agrees with the solution grid. */
export function fitsGrid(p: CrosswordPuzzle, w: PlacedWord): boolean {
  return wordCells(w).every((cell, i) => p.grid[cell.r]?.[cell.c] === w.word[i]);
}

function crosses(a: PlacedWord, b: PlacedWord): boolean {
  const set = new Set(wordCells(a).map((c) => `${c.r},${c.c}`));
  return a.direction !== b.direction && wordCells(b).some((c) => set.has(`${c.r},${c.c}`));
}

/** A short across word, then a down word that shares one of its letters. */
export function planCrosswordDemo(p: CrosswordPuzzle): CrosswordDemoMove[] {
  const byLen = (x: PlacedWord, y: PlacedWord) => x.word.length - y.word.length || x.number - y.number;
  const across = p.words.filter((w) => w.direction === 'across' && fitsGrid(p, w)).sort(byLen);
  for (const first of across) {
    const second = p.words
      .filter((w) => w.direction === 'down' && fitsGrid(p, w) && crosses(first, w))
      .sort(byLen)[0];
    if (!second) continue;
    const filled = new Set(wordCells(first).map((c) => `${c.r},${c.c}`));
    return [first, second].map((w, k) => ({
      word: w,
      cells: wordCells(w)
        .map((c, i) => ({ ...c, letter: w.word[i] }))
        .filter((c) => k === 0 || !filled.has(`${c.r},${c.c}`)),
    }));
  }
  return [];
}
