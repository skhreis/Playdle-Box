export const ART_ASSETS = {
  games: {
    solitaire: require('../../assets/art/game-solitaire.jpg'),
    sudoku: require('../../assets/art/game-sudoku.jpg'),
    crossword: require('../../assets/art/game-crossword.jpg'),
    hearts: require('../../assets/art/game-hearts.jpg'),
  },
  cardBacks: {
    emerald: require('../../assets/art/cardback-emerald.jpg'),
    royal: require('../../assets/art/cardback-royal.jpg'),
    desert: require('../../assets/art/cardback-desert.jpg'),
    neon: require('../../assets/art/cardback-neon.jpg'),
  },
  court: {
    ace: require('../../assets/art/court-ace.jpg'),
    jack: require('../../assets/art/court-jack.jpg'),
    queen: require('../../assets/art/court-queen.jpg'),
    king: require('../../assets/art/court-king.jpg'),
  },
  hero: {
    trophy: require('../../assets/art/hero-trophy.jpg'),
    vault: require('../../assets/art/hero-vault.jpg'),
  },
} as const;

export type CardBackArtKey = keyof typeof ART_ASSETS.cardBacks;
