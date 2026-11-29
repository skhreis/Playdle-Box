import { GameId } from '../context/PlayerContext';
import { CardBackArtKey } from './artAssets';
import { DEFAULT_ARCADE_SKIN_IDS } from './extraSkins';

export type AppThemeId = 'bright_casual' | 'warm_sunset' | 'mint_fresh' | 'midnight_dark';

export interface AppThemePalette {
  id: AppThemeId;
  nameEn: string;
  nameAr: string;
  descEn: string;
  descAr: string;
  price: number;
  isDark: boolean;
  preview: [string, string, string];
  bg: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primaryLight: string;
  tabBarBg: string;
}

export const APP_THEMES: AppThemePalette[] = [
  {
    id: 'bright_casual',
    nameEn: 'Bright Casual',
    nameAr: 'كاجوال مشرق',
    descEn: 'Clean light canvas with indigo accents',
    descAr: 'تصميم فاتح نقي بلمسات نيلية',
    price: 0,
    isDark: false,
    preview: ['#F6F7FB', '#FFFFFF', '#4F46E5'],
    bg: '#F6F7FB',
    surface: '#FFFFFF',
    surfaceMuted: '#EEF1F8',
    border: '#E2E8F0',
    text: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#94A3B8',
    primary: '#4F46E5',
    primaryLight: '#EEF2FF',
    tabBarBg: '#FFFFFF',
  },
  {
    id: 'warm_sunset',
    nameEn: 'Warm Sunset',
    nameAr: 'غروب دافئ',
    descEn: 'Cozy peach cream with coral-orange glow',
    descAr: 'ألوان دافئة ناعمة بلمسات برتقالية',
    price: 600,
    isDark: false,
    preview: ['#FFF7ED', '#FFFFFF', '#EA580C'],
    bg: '#FFF7ED',
    surface: '#FFFFFF',
    surfaceMuted: '#FFEDD5',
    border: '#FED7AA',
    text: '#431407',
    textSecondary: '#7C2D12',
    textMuted: '#C2410C',
    primary: '#EA580C',
    primaryLight: '#FFEDD5',
    tabBarBg: '#FFFBF5',
  },
  {
    id: 'mint_fresh',
    nameEn: 'Mint Fresh',
    nameAr: 'نعناع منعش',
    descEn: 'Airy mint surface with vibrant emerald',
    descAr: 'واجهة نعناعية مريحة بلمسات زمردية',
    price: 1050,
    isDark: false,
    preview: ['#ECFDF5', '#FFFFFF', '#059669'],
    bg: '#ECFDF5',
    surface: '#FFFFFF',
    surfaceMuted: '#D1FAE5',
    border: '#A7F3D0',
    text: '#064E3B',
    textSecondary: '#047857',
    textMuted: '#34D399',
    primary: '#059669',
    primaryLight: '#D1FAE5',
    tabBarBg: '#F4FDF9',
  },
  {
    id: 'midnight_dark',
    nameEn: 'Midnight Dark',
    nameAr: 'ليلي فاخر',
    descEn: 'Sleek dark mode with luminous violet',
    descAr: 'وضع ليلي أنيق بلمسات بنفسجية مضيئة',
    price: 1500,
    isDark: true,
    preview: ['#0F172A', '#1E293B', '#8B5CF6'],
    bg: '#0F172A',
    surface: '#1E293B',
    surfaceMuted: '#334155',
    border: '#334155',
    text: '#F8FAFC',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    primary: '#8B5CF6',
    primaryLight: '#2E1065',
    tabBarBg: '#1E293B',
  },
];

export interface SolitaireSkin {
  id: string;
  game: 'solitaire';
  nameEn: string;
  nameAr: string;
  price: number;
  preview: [string, string, string];
  tableBg: string;
  accent: string;
  accentDark: string;
  gradient: [string, string];
  slotBorder: string;
  cardBack: { bg: string; inner: string; border: string };
  cardBackArt: CardBackArtKey;
}

export interface SudokuSkin {
  id: string;
  game: 'sudoku';
  nameEn: string;
  nameAr: string;
  price: number;
  preview: [string, string, string];
  screenBg: string;
  cellBg: string;
  peerBg: string;
  sameNumBg: string;
  selectedBg: string;
  accent: string;
  gradient: [string, string];
  gridBorder: string;
  givenText: string;
  userText: string;
}

export interface CrosswordSkin {
  id: string;
  game: 'crossword';
  nameEn: string;
  nameAr: string;
  price: number;
  preview: [string, string, string];
  screenBg: string;
  blackSquare: string;
  cellBg: string;
  inWordBg: string;
  selectedBg: string;
  clueBg: string;
  clueBorder: string;
  accent: string;
  accentDark: string;
  gradient: [string, string];
  letterColor: string;
}

export interface HeartsSkin {
  id: string;
  game: 'hearts';
  nameEn: string;
  nameAr: string;
  price: number;
  preview: [string, string, string];
  tableBg: string;
  accent: string;
  accentDark: string;
  gradient: [string, string];
  cardBack: { bg: string; inner: string; border: string };
  cardBackArt: CardBackArtKey;
}

export type AnyGameSkin = SolitaireSkin | SudokuSkin | CrosswordSkin | HeartsSkin;

export const SOLITAIRE_SKINS: SolitaireSkin[] = [
  {
    id: 'sol_emerald',
    game: 'solitaire',
    nameEn: 'Emerald Felt',
    nameAr: 'لباد زمردي',
    price: 0,
    preview: ['#E6F4EE', '#10B981', '#4F46E5'],
    tableBg: '#E6F4EE',
    accent: '#10B981',
    accentDark: '#047857',
    gradient: ['#10B981', '#059669'],
    slotBorder: 'rgba(4, 120, 87, 0.35)',
    cardBack: { bg: '#4F46E5', inner: '#6366F1', border: '#FFFFFF' },
    cardBackArt: 'emerald',
  },
  {
    id: 'sol_royal',
    game: 'solitaire',
    nameEn: 'Royal Sapphire',
    nameAr: 'ياقوت ملكي',
    price: 600,
    preview: ['#DBEAFE', '#1D4ED8', '#F59E0B'],
    tableBg: '#DBEAFE',
    accent: '#1D4ED8',
    accentDark: '#1E3A8A',
    gradient: ['#2563EB', '#1D4ED8'],
    slotBorder: 'rgba(30, 58, 138, 0.35)',
    cardBack: { bg: '#1E3A8A', inner: '#2563EB', border: '#FDE68A' },
    cardBackArt: 'royal',
  },
  {
    id: 'sol_desert',
    game: 'solitaire',
    nameEn: 'Desert Gold',
    nameAr: 'ذهب الصحراء',
    price: 950,
    preview: ['#FEF3C7', '#D97706', '#991B1B'],
    tableBg: '#FEF3C7',
    accent: '#D97706',
    accentDark: '#92400E',
    gradient: ['#F59E0B', '#B45309'],
    slotBorder: 'rgba(146, 64, 14, 0.35)',
    cardBack: { bg: '#991B1B', inner: '#DC2626', border: '#FCD34D' },
    cardBackArt: 'desert',
  },
  {
    id: 'sol_neon',
    game: 'solitaire',
    nameEn: 'Midnight Neon',
    nameAr: 'نيون ليلي',
    price: 1350,
    preview: ['#0F172A', '#06B6D4', '#8B5CF6'],
    tableBg: '#0F172A',
    accent: '#06B6D4',
    accentDark: '#0E7490',
    gradient: ['#06B6D4', '#6366F1'],
    slotBorder: 'rgba(6, 182, 212, 0.5)',
    cardBack: { bg: '#312E81', inner: '#7C3AED', border: '#22D3EE' },
    cardBackArt: 'neon',
  },
];

export const SUDOKU_SKINS: SudokuSkin[] = [
  {
    id: 'sud_indigo',
    game: 'sudoku',
    nameEn: 'Indigo Studio',
    nameAr: 'ستوديو نيلي',
    price: 0,
    preview: ['#F6F7FB', '#6366F1', '#E0E7FF'],
    screenBg: '#F6F7FB',
    cellBg: '#FFFFFF',
    peerBg: '#F1F5FF',
    sameNumBg: '#E0E7FF',
    selectedBg: '#6366F1',
    accent: '#6366F1',
    gradient: ['#6366F1', '#4F46E5'],
    gridBorder: '#0F172A',
    givenText: '#0F172A',
    userText: '#4F46E5',
  },
  {
    id: 'sud_matcha',
    game: 'sudoku',
    nameEn: 'Matcha Zen',
    nameAr: 'ماتشا هادئ',
    price: 600,
    preview: ['#F0FDF4', '#16A34A', '#DCFCE7'],
    screenBg: '#F0FDF4',
    cellBg: '#FFFFFF',
    peerBg: '#F0FDF4',
    sameNumBg: '#BBF7D0',
    selectedBg: '#16A34A',
    accent: '#16A34A',
    gradient: ['#22C55E', '#15803D'],
    gridBorder: '#14532D',
    givenText: '#14532D',
    userText: '#15803D',
  },
  {
    id: 'sud_sakura',
    game: 'sudoku',
    nameEn: 'Sakura Blossom',
    nameAr: 'أزهار الساكورا',
    price: 950,
    preview: ['#FDF2F8', '#EC4899', '#FCE7F3'],
    screenBg: '#FDF2F8',
    cellBg: '#FFFFFF',
    peerBg: '#FDF2F8',
    sameNumBg: '#FBCFE8',
    selectedBg: '#EC4899',
    accent: '#EC4899',
    gradient: ['#EC4899', '#DB2777'],
    gridBorder: '#831843',
    givenText: '#831843',
    userText: '#DB2777',
  },
  {
    id: 'sud_obsidian',
    game: 'sudoku',
    nameEn: 'Obsidian Gold',
    nameAr: 'أوبسيديان ذهبي',
    price: 1350,
    preview: ['#0F172A', '#F59E0B', '#1E293B'],
    screenBg: '#0F172A',
    cellBg: '#1E293B',
    peerBg: '#273549',
    sameNumBg: '#3B4252',
    selectedBg: '#F59E0B',
    accent: '#F59E0B',
    gradient: ['#F59E0B', '#D97706'],
    gridBorder: '#F59E0B',
    givenText: '#F8FAFC',
    userText: '#FBBF24',
  },
];

export const CROSSWORD_SKINS: CrosswordSkin[] = [
  {
    id: 'cw_amber',
    game: 'crossword',
    nameEn: 'Amber Press',
    nameAr: 'مطبعة العنبر',
    price: 0,
    preview: ['#F6F7FB', '#F59E0B', '#1E293B'],
    screenBg: '#F6F7FB',
    blackSquare: '#1E293B',
    cellBg: '#FFFFFF',
    inWordBg: '#FEF3C7',
    selectedBg: '#F59E0B',
    clueBg: '#FFFBEB',
    clueBorder: '#FDE68A',
    accent: '#F59E0B',
    accentDark: '#D97706',
    gradient: ['#F59E0B', '#EA580C'],
    letterColor: '#0F172A',
  },
  {
    id: 'cw_vintage',
    game: 'crossword',
    nameEn: 'Vintage Paper',
    nameAr: 'صحيفة كلاسيكية',
    price: 600,
    preview: ['#FAF5E8', '#78350F', '#292524'],
    screenBg: '#FAF5E8',
    blackSquare: '#292524',
    cellBg: '#FFFDF7',
    inWordBg: '#FDE68A',
    selectedBg: '#B45309',
    clueBg: '#F5EEDB',
    clueBorder: '#D6C7A1',
    accent: '#92400E',
    accentDark: '#78350F',
    gradient: ['#B45309', '#78350F'],
    letterColor: '#1C1917',
  },
  {
    id: 'cw_ocean',
    game: 'crossword',
    nameEn: 'Ocean Breeze',
    nameAr: 'نسيم المحيط',
    price: 950,
    preview: ['#ECFEFF', '#0891B2', '#164E63'],
    screenBg: '#ECFEFF',
    blackSquare: '#164E63',
    cellBg: '#FFFFFF',
    inWordBg: '#CFFAFE',
    selectedBg: '#0891B2',
    clueBg: '#CFFAFE',
    clueBorder: '#67E8F9',
    accent: '#0891B2',
    accentDark: '#0E7490',
    gradient: ['#06B6D4', '#0284C7'],
    letterColor: '#083344',
  },
  {
    id: 'cw_noir',
    game: 'crossword',
    nameEn: 'Noir Editorial',
    nameAr: 'نوار داكن',
    price: 1350,
    preview: ['#111827', '#F43F5E', '#1F2937'],
    screenBg: '#111827',
    blackSquare: '#030712',
    cellBg: '#1F2937',
    inWordBg: '#374151',
    selectedBg: '#F43F5E',
    clueBg: '#1F2937',
    clueBorder: '#374151',
    accent: '#F43F5E',
    accentDark: '#FB7185',
    gradient: ['#F43F5E', '#E11D48'],
    letterColor: '#F9FAFB',
  },
];

export const HEARTS_SKINS: HeartsSkin[] = [
  {
    id: 'hrt_rose',
    game: 'hearts',
    nameEn: 'Rose Lounge',
    nameAr: 'صالة الورد',
    price: 0,
    preview: ['#FFF1F2', '#F43F5E', '#4F46E5'],
    tableBg: '#FFF1F2',
    accent: '#F43F5E',
    accentDark: '#BE123C',
    gradient: ['#F43F5E', '#E11D48'],
    cardBack: { bg: '#4F46E5', inner: '#6366F1', border: '#FFFFFF' },
    cardBackArt: 'royal',
  },
  {
    id: 'hrt_crimson',
    game: 'hearts',
    nameEn: 'Crimson Royale',
    nameAr: 'قرمزي ملكي',
    price: 600,
    preview: ['#4C0519', '#E11D48', '#F59E0B'],
    tableBg: '#4C0519',
    accent: '#FB7185',
    accentDark: '#E11D48',
    gradient: ['#E11D48', '#881337'],
    cardBack: { bg: '#881337', inner: '#BE123C', border: '#FCD34D' },
    cardBackArt: 'desert',
  },
  {
    id: 'hrt_lavender',
    game: 'hearts',
    nameEn: 'Lavender Club',
    nameAr: 'نادي اللافندر',
    price: 950,
    preview: ['#F5F3FF', '#7C3AED', '#A78BFA'],
    tableBg: '#F5F3FF',
    accent: '#7C3AED',
    accentDark: '#5B21B6',
    gradient: ['#8B5CF6', '#6D28D9'],
    cardBack: { bg: '#5B21B6', inner: '#7C3AED', border: '#DDD6FE' },
    cardBackArt: 'neon',
  },
  {
    id: 'hrt_vip',
    game: 'hearts',
    nameEn: 'Emerald VIP',
    nameAr: 'نادي VIP الزمردي',
    price: 1350,
    preview: ['#064E3B', '#10B981', '#F59E0B'],
    tableBg: '#064E3B',
    accent: '#10B981',
    accentDark: '#059669',
    gradient: ['#10B981', '#047857'],
    cardBack: { bg: '#065F46', inner: '#047857', border: '#FDE68A' },
    cardBackArt: 'emerald',
  },
];

export const DEFAULT_OWNED_IDS = [
  'bright_casual',
  'sol_emerald',
  'sud_indigo',
  'cw_amber',
  'hrt_rose',
  ...Object.values(DEFAULT_ARCADE_SKIN_IDS),
];

export const DEFAULT_EQUIPPED_SKINS: Record<GameId, string> = {
  solitaire: 'sol_emerald',
  sudoku: 'sud_indigo',
  crossword: 'cw_amber',
  hearts: 'hrt_rose',
  ...DEFAULT_ARCADE_SKIN_IDS,
};

export interface CoinPack {
  id: string;
  coins: number;
  priceUsd: string;
  nameEn: string;
  nameAr: string;
  badgeEn?: string;
  badgeAr?: string;
}

export const COIN_PACKS: CoinPack[] = [
  {
    id: 'pack_600',
    coins: 600,
    priceUsd: '$0.99',
    nameEn: 'Starter Pouch',
    nameAr: 'حقيبة البداية',
  },
  {
    id: 'pack_1500',
    coins: 1500,
    priceUsd: '$2.99',
    nameEn: 'Player Chest',
    nameAr: 'صندوق اللاعب',
    badgeEn: 'Popular',
    badgeAr: 'الأكثر طلباً',
  },
  {
    id: 'pack_4000',
    coins: 4000,
    priceUsd: '$6.99',
    nameEn: 'Royal Vault',
    nameAr: 'الخزنة الملكية',
    badgeEn: 'Best Value',
    badgeAr: 'أفضل قيمة',
  },
];

/**
 * Study-backed Daily Shop Ad Coin Ladder:
 * - 15-minute cooldown between shop ad watches prevents back-to-back farming,
 *   encourages returning across multiple sessions, and protects IAP conversion.
 * - 5 daily watches with escalating rewards (+40 -> +50 -> +60 -> +70 -> +80 = 300/day):
 *   - Cheapest item (600 coins) = exactly 2 days of watching ads
 *   - Most expensive item (1,500 coins) = exactly 5 days of watching ads
 */
export const SHOP_AD_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes
export const SHOP_AD_DAILY_REWARDS = [40, 50, 60, 70, 80];

export function getThemeById(id: AppThemeId): AppThemePalette {
  return APP_THEMES.find((t) => t.id === id) ?? APP_THEMES[0];
}

export function getSolitaireSkin(id: string): SolitaireSkin {
  return SOLITAIRE_SKINS.find((s) => s.id === id) ?? SOLITAIRE_SKINS[0];
}

export function getSudokuSkin(id: string): SudokuSkin {
  return SUDOKU_SKINS.find((s) => s.id === id) ?? SUDOKU_SKINS[0];
}

export function getCrosswordSkin(id: string): CrosswordSkin {
  return CROSSWORD_SKINS.find((s) => s.id === id) ?? CROSSWORD_SKINS[0];
}

export function getHeartsSkin(id: string): HeartsSkin {
  return HEARTS_SKINS.find((s) => s.id === id) ?? HEARTS_SKINS[0];
}
