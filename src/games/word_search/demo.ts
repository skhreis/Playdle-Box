/**
 * Word Search's "watch a demo": a fixed easy 8×8 Animals grid and the first
 * words to find. Pure (no React) so scripts/sim can check every planned
 * selection really spells an unfound word.
 */
import { withSeed } from '../../lib/random';
import { WORD_THEMES } from '../words/themes';
import { Cell, createSearchRound, lineCells, matchSelection, SearchRound } from './engine';

export const WORD_SEARCH_DEMO_SEED = 7;

export interface WordSearchDemoMove {
  word: string;
  a: Cell;
  b: Cell;
  cells: Cell[];
}

export function wordSearchDemoDeal(): SearchRound {
  const theme = WORD_THEMES.find((t) => t.id === 'animals') ?? WORD_THEMES[0];
  return withSeed(WORD_SEARCH_DEMO_SEED, () => createSearchRound(theme, 8, 'easy'));
}

/** One word across, then one word down (longest first), each checked by the engine. */
export function planWordSearchDemo(round: SearchRound, count = 2): WordSearchDemoMove[] {
  const across = round.words.filter((w) => w.start.r === w.end.r).sort((x, y) => y.word.length - x.word.length);
  const down = round.words.filter((w) => w.start.c === w.end.c).sort((x, y) => y.word.length - x.word.length);
  const order = [across[0], down[0], ...across.slice(1), ...down.slice(1)].filter((w) => !!w);
  const plan: WordSearchDemoMove[] = [];
  const found = new Set<string>();
  for (const w of order) {
    if (plan.length >= count) break;
    const cells = lineCells(w.start, w.end, round.size);
    const word = matchSelection(round.grid, cells, round.words, found);
    if (word !== w.word) continue;
    found.add(word);
    plan.push({ word, a: w.start, b: w.end, cells });
  }
  return plan;
}
