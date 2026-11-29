/**
 * Store skins for the extra games (everything except the four classics).
 *
 * Every extra game gets four skins: its free signature look plus three premium
 * looks bought with coins in the Shop. Screens read the equipped skin with
 * `useArcadeSkin(gameId)` and colour everything from it, so a new skin needs
 * no screen changes.
 */
import type { CardBackArtKey } from './artAssets';
import { brightenForDark, luminance, mix } from '../lib/color';
import { EXTRA_GAMES, ExtraGameId } from '../games/registry';

export interface ArcadeSkin {
  id: string;
  game: ExtraGameId;
  nameEn: string;
  nameAr: string;
  price: number;
  /** [background, surface, accent] for the Shop swatch. */
  preview: [string, string, string];
  isDark: boolean;
  /** Screen background. */
  bg: string;
  /** Boards, tiles, panels. */
  surface: string;
  /** Alternate cells, empty slots, pressed states. */
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  accent: string;
  accentDark: string;
  gradient: [string, string];
  /** Player-one / player-two pieces (checkers, reversi, scores, highlights). */
  pieceA: string;
  pieceB: string;
  success: string;
  danger: string;
  cardBack: { bg: string; inner: string; border: string };
  cardBackArt: CardBackArtKey;
}

type Palette = Omit<ArcadeSkin, 'id' | 'game' | 'price' | 'preview' | 'nameEn' | 'nameAr'>;

interface Signature {
  nameEn: string;
  nameAr: string;
  bg: string;
  surfaceAlt: string;
  border: string;
  accent: string;
  accentDark: string;
  pieceA: string;
  pieceB: string;
  cardBackArt: CardBackArtKey;
}

const SIGNATURES: Record<ExtraGameId, Signature> = {
  spider: { nameEn: 'Silk Violet', nameAr: 'حرير بنفسجي', bg: '#F5F3FF', surfaceAlt: '#EDE9FE', border: '#DDD6FE', accent: '#7C3AED', accentDark: '#5B21B6', pieceA: '#7C3AED', pieceB: '#0F172A', cardBackArt: 'royal' },
  freecell: { nameEn: 'Lagoon', nameAr: 'البحيرة', bg: '#ECFEFF', surfaceAlt: '#CFFAFE', border: '#A5F3FC', accent: '#0891B2', accentDark: '#155E75', pieceA: '#0891B2', pieceB: '#0F172A', cardBackArt: 'emerald' },
  pyramid: { nameEn: 'Desert Sun', nameAr: 'شمس الصحراء', bg: '#FFFBEB', surfaceAlt: '#FEF3C7', border: '#FDE68A', accent: '#D97706', accentDark: '#92400E', pieceA: '#D97706', pieceB: '#0F172A', cardBackArt: 'desert' },
  tripeaks: { nameEn: 'Alpine Sky', nameAr: 'سماء الجبال', bg: '#EFF6FF', surfaceAlt: '#DBEAFE', border: '#BFDBFE', accent: '#2563EB', accentDark: '#1E40AF', pieceA: '#2563EB', pieceB: '#0F172A', cardBackArt: 'royal' },
  crazy_eights: { nameEn: 'Party Pop', nameAr: 'حفلة', bg: '#FDF2F8', surfaceAlt: '#FCE7F3', border: '#FBCFE8', accent: '#DB2777', accentDark: '#9D174D', pieceA: '#DB2777', pieceB: '#0F172A', cardBackArt: 'neon' },
  spades: { nameEn: 'Navy Club', nameAr: 'النادي البحري', bg: '#EEF2FF', surfaceAlt: '#E0E7FF', border: '#C7D2FE', accent: '#3730A3', accentDark: '#1E1B4B', pieceA: '#3730A3', pieceB: '#DC2626', cardBackArt: 'royal' },
  gin_rummy: { nameEn: 'Forest Lounge', nameAr: 'صالة الغابة', bg: '#F0FDF4', surfaceAlt: '#DCFCE7', border: '#BBF7D0', accent: '#16A34A', accentDark: '#166534', pieceA: '#16A34A', pieceB: '#0F172A', cardBackArt: 'emerald' },
  minesweeper: { nameEn: 'Field Steel', nameAr: 'الحقل الفولاذي', bg: '#F1F5F9', surfaceAlt: '#E2E8F0', border: '#CBD5E1', accent: '#475569', accentDark: '#1E293B', pieceA: '#DC2626', pieceB: '#2563EB', cardBackArt: 'royal' },
  nonogram: { nameEn: 'Coral Ink', nameAr: 'حبر مرجاني', bg: '#FFF7ED', surfaceAlt: '#FFEDD5', border: '#FED7AA', accent: '#EA580C', accentDark: '#9A3412', pieceA: '#1E293B', pieceB: '#EA580C', cardBackArt: 'desert' },
  killer_sudoku: { nameEn: 'Crimson Grid', nameAr: 'الشبكة القرمزية', bg: '#FFF1F2', surfaceAlt: '#FFE4E6', border: '#FECDD3', accent: '#E11D48', accentDark: '#9F1239', pieceA: '#1E293B', pieceB: '#E11D48', cardBackArt: 'royal' },
  math_cages: { nameEn: 'Lime Lab', nameAr: 'مختبر الليمون', bg: '#F7FEE7', surfaceAlt: '#ECFCCB', border: '#D9F99D', accent: '#65A30D', accentDark: '#3F6212', pieceA: '#1E293B', pieceB: '#65A30D', cardBackArt: 'emerald' },
  merge_tiles: { nameEn: 'Honey Glow', nameAr: 'توهج العسل', bg: '#FEFCE8', surfaceAlt: '#FEF9C3', border: '#FDE68A', accent: '#CA8A04', accentDark: '#854D0E', pieceA: '#CA8A04', pieceB: '#EA580C', cardBackArt: 'desert' },
  light_switch: { nameEn: 'Night Lamp', nameAr: 'مصباح الليل', bg: '#1E1B4B', surfaceAlt: '#312E81', border: '#4338CA', accent: '#FACC15', accentDark: '#CA8A04', pieceA: '#FACC15', pieceB: '#312E81', cardBackArt: 'neon' },
  pipe_link: { nameEn: 'Aqua Flow', nameAr: 'تدفق الماء', bg: '#F0F9FF', surfaceAlt: '#E0F2FE', border: '#BAE6FD', accent: '#0284C7', accentDark: '#075985', pieceA: '#0284C7', pieceB: '#DB2777', cardBackArt: 'emerald' },
  word_search: { nameEn: 'Marmalade', nameAr: 'مربى البرتقال', bg: '#FFF7ED', surfaceAlt: '#FFEDD5', border: '#FED7AA', accent: '#F97316', accentDark: '#C2410C', pieceA: '#F97316', pieceB: '#0EA5E9', cardBackArt: 'desert' },
  word_wheel: { nameEn: 'Plum Spin', nameAr: 'دوران البرقوق', bg: '#FAF5FF', surfaceAlt: '#F3E8FF', border: '#E9D5FF', accent: '#9333EA', accentDark: '#6B21A8', pieceA: '#9333EA', pieceB: '#F59E0B', cardBackArt: 'royal' },
  word_balloons: { nameEn: 'Fairground', nameAr: 'مدينة الملاهي', bg: '#F0F9FF', surfaceAlt: '#E0F2FE', border: '#BAE6FD', accent: '#EC4899', accentDark: '#BE185D', pieceA: '#EC4899', pieceB: '#0EA5E9', cardBackArt: 'neon' },
  mahjong: { nameEn: 'Jade Court', nameAr: 'بلاط اليشم', bg: '#ECFDF5', surfaceAlt: '#D1FAE5', border: '#A7F3D0', accent: '#059669', accentDark: '#065F46', pieceA: '#059669', pieceB: '#DC2626', cardBackArt: 'emerald' },
  checkers: { nameEn: 'Oak Table', nameAr: 'طاولة البلوط', bg: '#FEF3E2', surfaceAlt: '#E7C9A0', border: '#D6A96F', accent: '#B45309', accentDark: '#78350F', pieceA: '#DC2626', pieceB: '#1F2937', cardBackArt: 'desert' },
  reversi: { nameEn: 'Felt Green', nameAr: 'اللباد الأخضر', bg: '#F0FDF4', surfaceAlt: '#15803D', border: '#166534', accent: '#16A34A', accentDark: '#14532D', pieceA: '#111827', pieceB: '#F9FAFB', cardBackArt: 'emerald' },
  dominoes: { nameEn: 'Ivory Café', nameAr: 'مقهى العاج', bg: '#FAF7F2', surfaceAlt: '#EFE7DA', border: '#DCCFBA', accent: '#92400E', accentDark: '#5C2A08', pieceA: '#FFFBF5', pieceB: '#1C1917', cardBackArt: 'desert' },
};

function signaturePalette(sig: Signature): Palette {
  const dark = sig.bg === '#1E1B4B';
  return {
    isDark: dark,
    bg: sig.bg,
    surface: dark ? '#272463' : '#FFFFFF',
    surfaceAlt: sig.surfaceAlt,
    border: sig.border,
    text: dark ? '#F8FAFC' : '#0F172A',
    textMuted: dark ? '#A5B4FC' : '#64748B',
    accent: sig.accent,
    accentDark: sig.accentDark,
    gradient: [sig.accent, sig.accentDark],
    pieceA: sig.pieceA,
    pieceB: sig.pieceB,
    success: '#10B981',
    danger: '#EF4444',
    cardBack: { bg: sig.accent, inner: sig.accentDark, border: '#FFFFFF' },
    cardBackArt: sig.cardBackArt,
  };
}

interface PremiumLook {
  key: string;
  nameEn: string;
  nameAr: string;
  price: number;
  palette: Palette;
}

const PREMIUM_LOOKS: PremiumLook[] = [
  {
    key: 'candy',
    nameEn: 'Candy Pop',
    nameAr: 'حلوى ملونة',
    price: 450,
    palette: {
      isDark: false,
      bg: '#FFF5FB',
      surface: '#FFFFFF',
      surfaceAlt: '#FDE7F3',
      border: '#F9C9E3',
      text: '#3B0A2A',
      textMuted: '#9D5C84',
      accent: '#F472B6',
      accentDark: '#BE185D',
      gradient: ['#F472B6', '#A78BFA'],
      pieceA: '#F472B6',
      pieceB: '#7C3AED',
      success: '#34D399',
      danger: '#F43F5E',
      cardBack: { bg: '#F472B6', inner: '#A78BFA', border: '#FFFFFF' },
      cardBackArt: 'royal',
    },
  },
  {
    key: 'neon',
    nameEn: 'Neon Night',
    nameAr: 'ليل النيون',
    price: 900,
    palette: {
      isDark: true,
      bg: '#0B1020',
      surface: '#141B33',
      surfaceAlt: '#1C2647',
      border: '#2C3A6B',
      text: '#E2E8F0',
      textMuted: '#8FA3C8',
      accent: '#22D3EE',
      accentDark: '#0E7490',
      gradient: ['#22D3EE', '#A855F7'],
      pieceA: '#22D3EE',
      pieceB: '#F472B6',
      success: '#4ADE80',
      danger: '#FB7185',
      cardBack: { bg: '#0F172A', inner: '#22D3EE', border: '#A855F7' },
      cardBackArt: 'neon',
    },
  },
  {
    key: 'gold',
    nameEn: 'Midnight Gold',
    nameAr: 'ذهب منتصف الليل',
    price: 1200,
    palette: {
      isDark: true,
      bg: '#14110B',
      surface: '#221C12',
      surfaceAlt: '#2E2618',
      border: '#4A3B20',
      text: '#FDF6E3',
      textMuted: '#C9B98F',
      accent: '#F5C451',
      accentDark: '#A9791C',
      gradient: ['#F5C451', '#B7791F'],
      pieceA: '#F5C451',
      pieceB: '#E5E7EB',
      success: '#86EFAC',
      danger: '#F87171',
      cardBack: { bg: '#221C12', inner: '#F5C451', border: '#F5C451' },
      cardBackArt: 'royal',
    },
  },
];

function buildSkins(): ArcadeSkin[] {
  const skins: ArcadeSkin[] = [];
  for (const meta of EXTRA_GAMES) {
    const sig = SIGNATURES[meta.id];
    const base = signaturePalette(sig);
    skins.push({
      ...base,
      id: `${meta.id}_classic`,
      game: meta.id,
      nameEn: sig.nameEn,
      nameAr: sig.nameAr,
      price: 0,
      preview: [base.bg, base.surface, base.accent],
    });
    for (const look of PREMIUM_LOOKS) {
      // Keep each game's checkers/reversi piece contrast readable on premium looks
      const palette: Palette =
        meta.id === 'reversi'
          ? { ...look.palette, pieceA: '#0B0B0F', pieceB: '#F8FAFC' }
          : meta.id === 'dominoes'
            ? { ...look.palette, pieceA: look.palette.surface, pieceB: look.palette.accent }
            : look.palette;
      skins.push({
        ...palette,
        id: `${meta.id}_${look.key}`,
        game: meta.id,
        nameEn: look.nameEn,
        nameAr: look.nameAr,
        price: look.price,
        preview: [palette.bg, palette.surface, palette.accent],
      });
    }
  }
  return skins;
}

export const ARCADE_SKINS: ArcadeSkin[] = buildSkins();

export const DEFAULT_ARCADE_SKIN_IDS: Record<ExtraGameId, string> = Object.fromEntries(
  EXTRA_GAMES.map((g) => [g.id, `${g.id}_classic`])
) as Record<ExtraGameId, string>;

export function getArcadeSkins(game: ExtraGameId): ArcadeSkin[] {
  return ARCADE_SKINS.filter((s) => s.game === game);
}

export function getArcadeSkin(game: ExtraGameId, skinId: string | undefined): ArcadeSkin {
  const skins = getArcadeSkins(game);
  return skins.find((s) => s.id === skinId) ?? skins[0];
}

/** Games whose board/pieces are physical objects that keep their colours at night. */
const KEEP_BOARD: ReadonlySet<ExtraGameId> = new Set<ExtraGameId>(['reversi', 'checkers', 'dominoes']);

/**
 * Night version of a light skin for app-wide dark mode: deep background tinted
 * with the skin's accent, light text, and pieces lifted so they stay visible.
 * Dark skins are returned unchanged.
 */
export function toDarkArcadeSkin(skin: ArcadeSkin): ArcadeSkin {
  if (skin.isDark) return skin;
  const tint = skin.accent;
  const keep = KEEP_BOARD.has(skin.game);
  const liftPiece = (c: string) => (!keep && luminance(c) < 0.05 ? '#E5E9F0' : c);
  const bg = mix('#0B0E15', tint, 0.09);
  const surface = mix('#161A24', tint, 0.1);
  return {
    ...skin,
    isDark: true,
    bg,
    surface,
    surfaceAlt: keep ? skin.surfaceAlt : mix('#222837', tint, 0.16),
    border: keep ? skin.border : mix('#2C3344', tint, 0.22),
    text: '#F4F6FB',
    textMuted: mix('#9AA3B5', tint, 0.15),
    accent: brightenForDark(skin.accent, 0.16),
    pieceA: liftPiece(skin.pieceA),
    pieceB: liftPiece(skin.pieceB),
    preview: [bg, surface, skin.accent],
  };
}
