export const COLORS = {
  bg: '#F6F7FB',
  surface: '#FFFFFF',
  surfaceMuted: '#EEF1F8',
  surfaceTint: '#F0F4FF',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  text: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#94A3B8',
  white: '#FFFFFF',

  primary: '#4F46E5',
  primaryLight: '#EEF2FF',
  primaryDark: '#3730A3',

  gold: '#F59E0B',
  goldLight: '#FEF3C7',
  goldDark: '#B45309',

  success: '#10B981',
  successLight: '#D1FAE5',
  danger: '#EF4444',
  dangerLight: '#FEE2E2',

  games: {
    solitaire: {
      primary: '#10B981',
      dark: '#047857',
      light: '#ECFDF5',
      gradient: ['#10B981', '#059669'] as [string, string],
      table: '#E6F4EE',
      tableFelt: '#0F766E',
    },
    sudoku: {
      primary: '#6366F1',
      dark: '#4338CA',
      light: '#EEF2FF',
      gradient: ['#6366F1', '#4F46E5'] as [string, string],
    },
    crossword: {
      primary: '#F59E0B',
      dark: '#D97706',
      light: '#FFFBEB',
      gradient: ['#F59E0B', '#EA580C'] as [string, string],
    },
    hearts: {
      primary: '#F43F5E',
      dark: '#BE123C',
      light: '#FFF1F2',
      gradient: ['#F43F5E', '#E11D48'] as [string, string],
      table: '#FFF1F2',
    },
  },
};

export const SHADOWS = {
  card: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  soft: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  playingCard: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 4,
    elevation: 3,
  },
};

export const RADIUS = {
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
  full: 999,
};
