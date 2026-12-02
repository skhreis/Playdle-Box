/**
 * Recorded how-to-play clips, one per game and language (assets/videos).
 * Each shows the game's opening played step by step, with captions explaining
 * the moves and how they lead to a win.
 */
import type { AnyGameId } from '../games/registry';

export const HOW_TO_VIDEOS: Record<AnyGameId, { en: number; ar: number }> = {
  solitaire: {
    en: require('../../assets/videos/solitaire-en.mp4'),
    ar: require('../../assets/videos/solitaire-ar.mp4'),
  },
  sudoku: {
    en: require('../../assets/videos/sudoku-en.mp4'),
    ar: require('../../assets/videos/sudoku-ar.mp4'),
  },
  crossword: {
    en: require('../../assets/videos/crossword-en.mp4'),
    ar: require('../../assets/videos/crossword-ar.mp4'),
  },
  hearts: {
    en: require('../../assets/videos/hearts-en.mp4'),
    ar: require('../../assets/videos/hearts-ar.mp4'),
  },
  spider: {
    en: require('../../assets/videos/spider-en.mp4'),
    ar: require('../../assets/videos/spider-ar.mp4'),
  },
  freecell: {
    en: require('../../assets/videos/freecell-en.mp4'),
    ar: require('../../assets/videos/freecell-ar.mp4'),
  },
  pyramid: {
    en: require('../../assets/videos/pyramid-en.mp4'),
    ar: require('../../assets/videos/pyramid-ar.mp4'),
  },
  tripeaks: {
    en: require('../../assets/videos/tripeaks-en.mp4'),
    ar: require('../../assets/videos/tripeaks-ar.mp4'),
  },
  crazy_eights: {
    en: require('../../assets/videos/crazy_eights-en.mp4'),
    ar: require('../../assets/videos/crazy_eights-ar.mp4'),
  },
  spades: {
    en: require('../../assets/videos/spades-en.mp4'),
    ar: require('../../assets/videos/spades-ar.mp4'),
  },
  gin_rummy: {
    en: require('../../assets/videos/gin_rummy-en.mp4'),
    ar: require('../../assets/videos/gin_rummy-ar.mp4'),
  },
  minesweeper: {
    en: require('../../assets/videos/minesweeper-en.mp4'),
    ar: require('../../assets/videos/minesweeper-ar.mp4'),
  },
  nonogram: {
    en: require('../../assets/videos/nonogram-en.mp4'),
    ar: require('../../assets/videos/nonogram-ar.mp4'),
  },
  killer_sudoku: {
    en: require('../../assets/videos/killer_sudoku-en.mp4'),
    ar: require('../../assets/videos/killer_sudoku-ar.mp4'),
  },
  math_cages: {
    en: require('../../assets/videos/math_cages-en.mp4'),
    ar: require('../../assets/videos/math_cages-ar.mp4'),
  },
  merge_tiles: {
    en: require('../../assets/videos/merge_tiles-en.mp4'),
    ar: require('../../assets/videos/merge_tiles-ar.mp4'),
  },
  light_switch: {
    en: require('../../assets/videos/light_switch-en.mp4'),
    ar: require('../../assets/videos/light_switch-ar.mp4'),
  },
  pipe_link: {
    en: require('../../assets/videos/pipe_link-en.mp4'),
    ar: require('../../assets/videos/pipe_link-ar.mp4'),
  },
  word_search: {
    en: require('../../assets/videos/word_search-en.mp4'),
    ar: require('../../assets/videos/word_search-ar.mp4'),
  },
  word_wheel: {
    en: require('../../assets/videos/word_wheel-en.mp4'),
    ar: require('../../assets/videos/word_wheel-ar.mp4'),
  },
  word_balloons: {
    en: require('../../assets/videos/word_balloons-en.mp4'),
    ar: require('../../assets/videos/word_balloons-ar.mp4'),
  },
  mahjong: {
    en: require('../../assets/videos/mahjong-en.mp4'),
    ar: require('../../assets/videos/mahjong-ar.mp4'),
  },
  checkers: {
    en: require('../../assets/videos/checkers-en.mp4'),
    ar: require('../../assets/videos/checkers-ar.mp4'),
  },
  reversi: {
    en: require('../../assets/videos/reversi-en.mp4'),
    ar: require('../../assets/videos/reversi-ar.mp4'),
  },
  dominoes: {
    en: require('../../assets/videos/dominoes-en.mp4'),
    ar: require('../../assets/videos/dominoes-ar.mp4'),
  },
};
