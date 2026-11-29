/**
 * Catalog of every game in PlayBox.
 *
 * The four classic games keep their hand-built screens and translation keys.
 * The extra games below share the ArcadeShell frame, generic skins and the
 * motif background system, so adding one means: an entry here, a skin palette
 * (see data/extraSkins.ts), a motif (see components/GameBackground.tsx), and a
 * screen in src/games/<id>/.
 */
import type { Ionicons } from '@expo/vector-icons';

export type ClassicGameId = 'solitaire' | 'sudoku' | 'crossword' | 'hearts';

export type ExtraGameId =
  // Cards
  | 'spider'
  | 'freecell'
  | 'pyramid'
  | 'tripeaks'
  | 'crazy_eights'
  | 'spades'
  | 'gin_rummy'
  // Puzzles
  | 'minesweeper'
  | 'nonogram'
  | 'killer_sudoku'
  | 'math_cages'
  | 'merge_tiles'
  | 'light_switch'
  | 'pipe_link'
  // Words (English word lists)
  | 'word_search'
  | 'word_wheel'
  | 'word_balloons'
  // Board
  | 'mahjong'
  | 'checkers'
  | 'reversi'
  | 'dominoes';

export type AnyGameId = ClassicGameId | ExtraGameId;

export type GameCategory = 'cards' | 'puzzles' | 'words' | 'board';

export interface ExtraGameMeta {
  id: ExtraGameId;
  category: GameCategory;
  route: string;
  icon: keyof typeof Ionicons.glyphMap;
  nameEn: string;
  nameAr: string;
  descEn: string;
  descAr: string;
  /** Coins paid for a win (before the optional rewarded 2x). */
  winCoins: number;
  /** XP for a win. */
  winXp: number;
}

export const EXTRA_GAMES: ExtraGameMeta[] = [
  // ---------------------------------- Cards ----------------------------------
  {
    id: 'spider',
    category: 'cards',
    route: '/games/spider',
    icon: 'bug',
    nameEn: 'Spider',
    nameAr: 'العنكبوت',
    descEn: 'Build full suits from King to Ace',
    descAr: 'رتّب المجموعات من الملك إلى الآص',
    winCoins: 70,
    winXp: 55,
  },
  {
    id: 'freecell',
    category: 'cards',
    route: '/games/freecell',
    icon: 'apps',
    nameEn: 'FreeCell',
    nameAr: 'الخلايا الحرة',
    descEn: 'Every card face up, use four free cells',
    descAr: 'كل الأوراق مكشوفة مع أربع خلايا حرة',
    winCoins: 60,
    winXp: 50,
  },
  {
    id: 'pyramid',
    category: 'cards',
    route: '/games/pyramid',
    icon: 'triangle',
    nameEn: 'Pyramid',
    nameAr: 'الهرم',
    descEn: 'Pair cards that add up to 13',
    descAr: 'اجمع ورقتين مجموعهما 13',
    winCoins: 50,
    winXp: 40,
  },
  {
    id: 'tripeaks',
    category: 'cards',
    route: '/games/tripeaks',
    icon: 'trending-up',
    nameEn: 'Tri Peaks',
    nameAr: 'القمم الثلاث',
    descEn: 'Clear three peaks one rank up or down',
    descAr: 'أزل القمم بورقة أعلى أو أقل برتبة',
    winCoins: 45,
    winXp: 40,
  },
  {
    id: 'crazy_eights',
    category: 'cards',
    route: '/games/crazy-eights',
    icon: 'infinite',
    nameEn: 'Crazy Eights',
    nameAr: 'الثمانيات المجنونة',
    descEn: 'Match suit or rank, eights are wild',
    descAr: 'طابق النوع أو الرقم، الثمانية جوكر',
    winCoins: 45,
    winXp: 40,
  },
  {
    id: 'spades',
    category: 'cards',
    route: '/games/spades',
    icon: 'people',
    nameEn: 'Spades',
    nameAr: 'السبيت',
    descEn: 'Bid and win tricks with your partner',
    descAr: 'زايد واربح الأكلات مع شريكك',
    winCoins: 80,
    winXp: 60,
  },
  {
    id: 'gin_rummy',
    category: 'cards',
    route: '/games/gin-rummy',
    icon: 'layers',
    nameEn: 'Gin Rummy',
    nameAr: 'جين رامي',
    descEn: 'Form sets and runs, knock to win',
    descAr: 'كوّن مجموعات وسلاسل واطرق للفوز',
    winCoins: 65,
    winXp: 50,
  },
  // --------------------------------- Puzzles ---------------------------------
  {
    id: 'minesweeper',
    category: 'puzzles',
    route: '/games/minesweeper',
    icon: 'flag',
    nameEn: 'Minesweeper',
    nameAr: 'كاسحة الألغام',
    descEn: 'Clear the field without hitting a mine',
    descAr: 'نظّف الحقل دون لمس أي لغم',
    winCoins: 50,
    winXp: 40,
  },
  {
    id: 'nonogram',
    category: 'puzzles',
    route: '/games/nonogram',
    icon: 'image',
    nameEn: 'Nonogram',
    nameAr: 'نونوغرام',
    descEn: 'Use number clues to reveal a picture',
    descAr: 'استخدم الأرقام لكشف صورة مخفية',
    winCoins: 55,
    winXp: 45,
  },
  {
    id: 'killer_sudoku',
    category: 'puzzles',
    route: '/games/killer-sudoku',
    icon: 'calculator',
    nameEn: 'Killer Sudoku',
    nameAr: 'سودوكو القاتل',
    descEn: 'Sudoku where cages add up to a sum',
    descAr: 'سودوكو بأقفاص لها مجموع محدد',
    winCoins: 75,
    winXp: 55,
  },
  {
    id: 'math_cages',
    category: 'puzzles',
    route: '/games/math-cages',
    icon: 'add-circle',
    nameEn: 'Math Cages',
    nameAr: 'أقفاص الحساب',
    descEn: 'Fill the grid so each cage hits its target',
    descAr: 'املأ الشبكة ليحقق كل قفص هدفه',
    winCoins: 55,
    winXp: 45,
  },
  {
    id: 'merge_tiles',
    category: 'puzzles',
    route: '/games/merge-tiles',
    icon: 'cube',
    nameEn: 'Merge Tiles',
    nameAr: 'دمج المربعات',
    descEn: 'Slide and merge tiles to grow them',
    descAr: 'حرّك وادمج المربعات لتكبر',
    winCoins: 60,
    winXp: 45,
  },
  {
    id: 'light_switch',
    category: 'puzzles',
    route: '/games/light-switch',
    icon: 'bulb',
    nameEn: 'Light Switch',
    nameAr: 'مفتاح الإضاءة',
    descEn: 'Turn every light off in the fewest taps',
    descAr: 'أطفئ كل الأضواء بأقل عدد من اللمسات',
    winCoins: 35,
    winXp: 30,
  },
  {
    id: 'pipe_link',
    category: 'puzzles',
    route: '/games/pipe-link',
    icon: 'git-merge',
    nameEn: 'Pipe Link',
    nameAr: 'وصل الأنابيب',
    descEn: 'Connect matching dots and fill the board',
    descAr: 'صِل النقاط المتطابقة واملأ اللوحة',
    winCoins: 40,
    winXp: 35,
  },
  // ---------------------------------- Words ----------------------------------
  {
    id: 'word_search',
    category: 'words',
    route: '/games/word-search',
    icon: 'search',
    nameEn: 'Word Search',
    nameAr: 'البحث عن الكلمات',
    descEn: 'Find every hidden English word',
    descAr: 'ابحث عن الكلمات الإنجليزية المخفية',
    winCoins: 40,
    winXp: 35,
  },
  {
    id: 'word_wheel',
    category: 'words',
    route: '/games/word-wheel',
    icon: 'aperture',
    nameEn: 'Word Wheel',
    nameAr: 'عجلة الكلمات',
    descEn: 'Make English words from the wheel',
    descAr: 'كوّن كلمات إنجليزية من العجلة',
    winCoins: 45,
    winXp: 40,
  },
  {
    id: 'word_balloons',
    category: 'words',
    route: '/games/word-balloons',
    icon: 'balloon',
    nameEn: 'Word Balloons',
    nameAr: 'بالونات الكلمات',
    descEn: 'Guess the word before the balloons pop',
    descAr: 'خمّن الكلمة قبل أن تنفجر البالونات',
    winCoins: 35,
    winXp: 30,
  },
  // ---------------------------------- Board ----------------------------------
  {
    id: 'mahjong',
    category: 'board',
    route: '/games/mahjong',
    icon: 'grid',
    nameEn: 'Mahjong Tiles',
    nameAr: 'بلاط ماهجونغ',
    descEn: 'Match free tiles to clear the stack',
    descAr: 'طابق البلاط الحر لإزالة الكومة',
    winCoins: 65,
    winXp: 50,
  },
  {
    id: 'checkers',
    category: 'board',
    route: '/games/checkers',
    icon: 'ellipse',
    nameEn: 'Checkers',
    nameAr: 'الداما',
    descEn: 'Jump and crown your way to victory',
    descAr: 'اقفز وتوّج قطعك نحو الفوز',
    winCoins: 60,
    winXp: 50,
  },
  {
    id: 'reversi',
    category: 'board',
    route: '/games/reversi',
    icon: 'contrast',
    nameEn: 'Reversi',
    nameAr: 'ريفرسي',
    descEn: 'Flip discs and own the board',
    descAr: 'اقلب الأقراص وسيطر على اللوحة',
    winCoins: 55,
    winXp: 45,
  },
  {
    id: 'dominoes',
    category: 'board',
    route: '/games/dominoes',
    icon: 'square',
    nameEn: 'Dominoes',
    nameAr: 'الدومينو',
    descEn: 'Match ends and empty your hand first',
    descAr: 'طابق الأطراف وأفرغ يدك أولاً',
    winCoins: 50,
    winXp: 40,
  },
];

export const EXTRA_GAME_IDS: ExtraGameId[] = EXTRA_GAMES.map((g) => g.id);

export const CLASSIC_GAME_IDS: ClassicGameId[] = ['solitaire', 'sudoku', 'crossword', 'hearts'];

export const ALL_GAME_IDS: AnyGameId[] = [...CLASSIC_GAME_IDS, ...EXTRA_GAME_IDS];

export const GAME_CATEGORIES: { id: GameCategory; nameEn: string; nameAr: string }[] = [
  { id: 'cards', nameEn: 'Card Games', nameAr: 'ألعاب الورق' },
  { id: 'puzzles', nameEn: 'Puzzles', nameAr: 'الألغاز' },
  { id: 'words', nameEn: 'Word Games', nameAr: 'ألعاب الكلمات' },
  { id: 'board', nameEn: 'Board Games', nameAr: 'ألعاب اللوحة' },
];

export function getExtraGame(id: ExtraGameId): ExtraGameMeta {
  const meta = EXTRA_GAMES.find((g) => g.id === id);
  if (!meta) throw new Error(`Unknown game ${id}`);
  return meta;
}

export function isExtraGame(id: string): id is ExtraGameId {
  return (EXTRA_GAME_IDS as string[]).includes(id);
}
