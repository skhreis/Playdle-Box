import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLanguage } from '../../context/LanguageContext';
import { GameId, usePlayer } from '../../context/PlayerContext';
import { formatTime } from '../../components/GameHeader';
import { AdBanner } from '../../components/AdBanner';
import { COLORS, RADIUS, SHADOWS } from '../../theme';
import { getArcadeSkin } from '../../data/extraSkins';
import { EXTRA_GAMES } from '../../games/registry';

export default function StatsScreen() {
  const { t, isRTL, language } = useLanguage();
  const { state, level, activeTheme } = usePlayer();

  const totalPlayed = Object.values(state.stats).reduce((s, g) => s + g.played, 0);
  const totalWon = Object.values(state.stats).reduce((s, g) => s + g.won, 0);
  const overallRate = totalPlayed > 0 ? Math.round((totalWon / totalPlayed) * 100) : 0;

  const gameMeta: {
    id: GameId;
    title: string;
    icon: keyof typeof Ionicons.glyphMap;
    color: string;
    bg: string;
  }[] = [
    {
      id: 'solitaire',
      title: t('solitaire'),
      icon: 'albums',
      color: COLORS.games.solitaire.primary,
      bg: COLORS.games.solitaire.light,
    },
    {
      id: 'sudoku',
      title: t('sudoku'),
      icon: 'grid',
      color: COLORS.games.sudoku.primary,
      bg: COLORS.games.sudoku.light,
    },
    {
      id: 'crossword',
      title: t('crossword'),
      icon: 'text',
      color: COLORS.games.crossword.primary,
      bg: COLORS.games.crossword.light,
    },
    {
      id: 'hearts',
      title: t('hearts'),
      icon: 'heart',
      color: COLORS.games.hearts.primary,
      bg: COLORS.games.hearts.light,
    },
  ];

  // Newer games appear once they have been played, to keep the list focused
  const extraMeta = EXTRA_GAMES.filter((g) => state.stats[g.id]?.played > 0).map((g) => {
    const skin = getArcadeSkin(g.id, undefined);
    return {
      id: g.id as GameId,
      title: language === 'ar' ? g.nameAr : g.nameEn,
      icon: g.icon,
      color: skin.accent,
      bg: skin.surfaceAlt,
    };
  });

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: activeTheme.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={[styles.heading, { color: activeTheme.text }, isRTL && styles.textRight]}>
          {t('stats')}
        </Text>

        {/* Summary Row */}
        <View style={[styles.summaryCard, { backgroundColor: activeTheme.surface }]}>
          <Text
            style={[
              styles.summaryTitle,
              { color: activeTheme.textSecondary },
              isRTL && styles.textRight,
            ]}
          >
            {t('overallStats')}
          </Text>
          <View style={styles.summaryGrid}>
            <View style={[styles.summaryBox, { backgroundColor: activeTheme.bg }]}>
              <Text style={[styles.summaryNum, { color: activeTheme.text }]}>{level}</Text>
              <Text style={[styles.summaryLbl, { color: activeTheme.textSecondary }]}>
                {t('level')}
              </Text>
            </View>
            <View style={[styles.summaryBox, { backgroundColor: activeTheme.bg }]}>
              <Text style={[styles.summaryNum, { color: activeTheme.text }]}>{totalPlayed}</Text>
              <Text style={[styles.summaryLbl, { color: activeTheme.textSecondary }]}>
                {t('gamesPlayed')}
              </Text>
            </View>
            <View style={[styles.summaryBox, { backgroundColor: activeTheme.bg }]}>
              <Text style={[styles.summaryNum, { color: activeTheme.text }]}>{totalWon}</Text>
              <Text style={[styles.summaryLbl, { color: activeTheme.textSecondary }]}>
                {t('gamesWon')}
              </Text>
            </View>
            <View style={[styles.summaryBox, { backgroundColor: activeTheme.bg }]}>
              <Text style={[styles.summaryNum, { color: COLORS.success }]}>{overallRate}%</Text>
              <Text style={[styles.summaryLbl, { color: activeTheme.textSecondary }]}>
                {t('winRate')}
              </Text>
            </View>
          </View>
        </View>

        {/* Per-game Stats */}
        {[...gameMeta, ...extraMeta].map((g) => {
          const st = state.stats[g.id];
          const rate = st.played > 0 ? Math.round((st.won / st.played) * 100) : 0;
          return (
            <View key={g.id} style={[styles.gameCard, { backgroundColor: activeTheme.surface }]}>
              <View style={[styles.gameTop, isRTL && styles.rowReverse]}>
                <View style={[styles.iconBox, { backgroundColor: g.bg }]}>
                  <Ionicons name={g.icon} size={22} color={g.color} />
                </View>
                <Text style={[styles.gameTitle, { color: activeTheme.text }]}>{g.title}</Text>
              </View>

              <View style={styles.metricsRow}>
                <View style={[styles.metric, { backgroundColor: activeTheme.bg }]}>
                  <Text style={[styles.metricVal, { color: activeTheme.text }]}>{st.played}</Text>
                  <Text style={[styles.metricLbl, { color: activeTheme.textSecondary }]}>
                    {t('gamesPlayed')}
                  </Text>
                </View>
                <View style={[styles.metric, { backgroundColor: activeTheme.bg }]}>
                  <Text style={[styles.metricVal, { color: activeTheme.text }]}>{st.won}</Text>
                  <Text style={[styles.metricLbl, { color: activeTheme.textSecondary }]}>
                    {t('gamesWon')}
                  </Text>
                </View>
                <View style={[styles.metric, { backgroundColor: activeTheme.bg }]}>
                  <Text style={[styles.metricVal, { color: activeTheme.text }]}>{rate}%</Text>
                  <Text style={[styles.metricLbl, { color: activeTheme.textSecondary }]}>
                    {t('winRate')}
                  </Text>
                </View>
                <View style={[styles.metric, { backgroundColor: activeTheme.bg }]}>
                  <Text style={[styles.metricVal, { color: activeTheme.text }]}>
                    {st.bestTimeSec !== null ? formatTime(st.bestTimeSec) : '—'}
                  </Text>
                  <Text style={[styles.metricLbl, { color: activeTheme.textSecondary }]}>
                    {t('bestTime')}
                  </Text>
                </View>
              </View>
            </View>
          );
        })}
      </ScrollView>

      <AdBanner />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { padding: 16, gap: 14, paddingBottom: 24 },
  heading: { fontSize: 26, fontWeight: '900', color: COLORS.text },
  rowReverse: { flexDirection: 'row-reverse' },
  textRight: { textAlign: 'right' },

  summaryCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 16,
    gap: 12,
    ...SHADOWS.card,
  },
  summaryTitle: { fontSize: 15, fontWeight: '800', color: COLORS.textSecondary },
  summaryGrid: { flexDirection: 'row', gap: 8 },
  summaryBox: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  summaryNum: { fontSize: 20, fontWeight: '900', color: COLORS.text },
  summaryLbl: { fontSize: 11, fontWeight: '600', color: COLORS.textSecondary, marginTop: 2 },

  gameCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 15,
    gap: 12,
    ...SHADOWS.soft,
  },
  gameTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gameTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  metricsRow: { flexDirection: 'row', gap: 6 },
  metric: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.sm,
    paddingVertical: 8,
    alignItems: 'center',
  },
  metricVal: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  metricLbl: { fontSize: 10, fontWeight: '600', color: COLORS.textSecondary, marginTop: 2 },
});
