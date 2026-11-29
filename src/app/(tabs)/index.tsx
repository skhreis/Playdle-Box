import React from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Href, useRouter } from 'expo-router';
import { useLanguage } from '../../context/LanguageContext';
import { usePlayer } from '../../context/PlayerContext';
import { useAds } from '../../context/AdContext';
import { AdBanner } from '../../components/AdBanner';
import { ART_ASSETS } from '../../data/artAssets';
import { getArcadeSkin } from '../../data/extraSkins';
import { EXTRA_GAMES, GAME_CATEGORIES } from '../../games/registry';
import { COLORS, RADIUS, SHADOWS } from '../../theme';

export default function HomeScreen() {
  const router = useRouter();
  const { width: windowWidth } = useWindowDimensions();
  const { t, isRTL, language, toggleLanguage } = useLanguage();
  const {
    state,
    level,
    xpInLevel,
    xpForNextLevel,
    canClaimDailyBonus,
    activeTheme,
    solitaireSkin,
    sudokuSkin,
    crosswordSkin,
    heartsSkin,
    claimDailyBonus,
    claimQuest,
    triggerHaptic,
  } = usePlayer();
  const { showRewardedAd } = useAds();

  // Compact game tiles: 2 per row on narrow phones, more on wide screens
  const contentWidth = windowWidth - 32;
  const tileColumns = Math.max(2, Math.min(6, Math.floor(contentWidth / 160)));
  const tileWidth = Math.floor((contentWidth - (tileColumns - 1) * 10) / tileColumns);

  const handleDoubleDailyBonus = async () => {
    const ok = await showRewardedAd('2x Daily Bonus');
    if (ok) {
      claimDailyBonus(2);
      triggerHaptic('success');
    }
  };

  const games = [
    {
      id: 'solitaire' as const,
      route: '/games/solitaire' as const,
      title: t('solitaire'),
      desc: t('solitaireDesc'),
      tag: t('classicTag'),
      art: ART_ASSETS.games.solitaire,
      gradient: solitaireSkin.gradient,
    },
    {
      id: 'sudoku' as const,
      route: '/games/sudoku' as const,
      title: t('sudoku'),
      desc: t('sudokuDesc'),
      tag: t('infiniteTag'),
      art: ART_ASSETS.games.sudoku,
      gradient: sudokuSkin.gradient,
    },
    {
      id: 'crossword' as const,
      route: '/games/crossword' as const,
      title: t('crossword'),
      desc: t('crosswordDesc'),
      tag: t('infiniteTag'),
      art: ART_ASSETS.games.crossword,
      gradient: crosswordSkin.gradient,
    },
    {
      id: 'hearts' as const,
      route: '/games/hearts' as const,
      title: t('hearts'),
      desc: t('heartsDesc'),
      tag: t('classicTag'),
      art: ART_ASSETS.games.hearts,
      gradient: heartsSkin.gradient,
    },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: activeTheme.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Top Bar */}
        <View style={[styles.topBar, isRTL && styles.rowReverse]}>
          <View style={isRTL ? { alignItems: 'flex-end' } : undefined}>
            <Text style={[styles.brand, { color: activeTheme.text }]}>{t('appName')}</Text>
            <Text style={[styles.subtitle, { color: activeTheme.textSecondary }]}>
              {t('appSubtitle')}
            </Text>
          </View>

          <View style={[styles.topRight, isRTL && styles.rowReverse]}>
            <Pressable
              onPress={() => {
                triggerHaptic('light');
                router.push('/shop');
              }}
              style={styles.coinPill}
            >
              <Ionicons name="logo-usd" size={14} color={COLORS.goldDark} />
              <Text style={styles.coinText}>{state.coins}</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                triggerHaptic('light');
                toggleLanguage();
              }}
              style={({ pressed }) => [
                styles.langBtn,
                { backgroundColor: activeTheme.surface, borderColor: activeTheme.border },
                pressed && { opacity: 0.8 },
              ]}
            >
              <Text style={[styles.langText, { color: activeTheme.primary }]}>
                {language === 'en' ? 'عربي' : 'EN'}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Level & Streak Strip */}
        <View style={[styles.profileCard, { backgroundColor: activeTheme.surface }]}>
          <View style={[styles.profileTop, isRTL && styles.rowReverse]}>
            <View style={[styles.levelBadge, isRTL && styles.rowReverse]}>
              <Ionicons name="star" size={16} color={activeTheme.primary} />
              <Text style={[styles.levelText, { color: activeTheme.text }]}>
                {t('level')} {level}
              </Text>
            </View>
            <View style={[styles.streakBadge, isRTL && styles.rowReverse]}>
              <Ionicons name="flame" size={16} color="#EA580C" />
              <Text style={styles.streakText}>
                {state.streakDays} {t('streak')}
              </Text>
            </View>
          </View>
          <View style={[styles.xpTrack, { backgroundColor: activeTheme.surfaceMuted }]}>
            <View
              style={[
                styles.xpFill,
                {
                  backgroundColor: activeTheme.primary,
                  width: `${Math.min(100, (xpInLevel / xpForNextLevel) * 100)}%`,
                },
              ]}
            />
          </View>
        </View>

        {/* Daily Bonus Banner */}
        {canClaimDailyBonus && (
          <LinearGradient colors={['#4F46E5', '#7C3AED']} style={styles.bonusCard}>
            <View style={[styles.bonusRow, isRTL && styles.rowReverse]}>
              <View style={styles.bonusIcon}>
                <Ionicons name="gift" size={26} color={COLORS.gold} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.bonusTitle, isRTL && styles.textRight]}>
                  {t('dailyBonus')}
                </Text>
                <View style={[styles.bonusBtns, isRTL && styles.rowReverse]}>
                  <Pressable
                    onPress={() => {
                      claimDailyBonus(1);
                      triggerHaptic('success');
                    }}
                    style={styles.bonusClaimBtn}
                  >
                    <Text style={styles.bonusClaimText}>{t('claimBonus')}</Text>
                  </Pressable>
                  <Pressable onPress={handleDoubleDailyBonus} style={styles.bonus2xBtn}>
                    <Ionicons name="play-circle" size={15} color="#FFFFFF" />
                    <Text style={styles.bonus2xText}>{t('doubleBonus')}</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </LinearGradient>
        )}

        {/* Games 2x2 Grid */}
        <Text
          style={[
            styles.sectionTitle,
            { color: activeTheme.text },
            isRTL && styles.textRight,
          ]}
        >
          {t('gamesTitle')}
        </Text>
        <View style={styles.grid}>
          {games.map((g) => (
            <Pressable
              key={g.id}
              onPress={() => {
                triggerHaptic('light');
                router.push(g.route);
              }}
              style={({ pressed }) => [
                styles.gameCardWrap,
                pressed && { transform: [{ scale: 0.97 }] },
              ]}
            >
              <View style={styles.gameCard}>
                <Image source={g.art} style={styles.gameArtBg} resizeMode="cover" />
                <LinearGradient
                  colors={['rgba(15,23,42,0.12)', 'rgba(15,23,42,0.55)', 'rgba(15,23,42,0.88)']}
                  style={styles.gameArtOverlay}
                >
                  <View style={[styles.gameCardTop, isRTL && styles.rowReverse]}>
                    <View style={styles.tagPill}>
                      <Text style={styles.tagText}>{g.tag}</Text>
                    </View>
                  </View>

                  <View>
                    <View style={isRTL ? { alignItems: 'flex-end' } : undefined}>
                      <Text style={styles.gameTitle}>{g.title}</Text>
                      <Text style={[styles.gameDesc, isRTL && styles.textRight]} numberOfLines={2}>
                        {g.desc}
                      </Text>
                    </View>

                    <View style={[styles.playPill, isRTL && styles.rowReverse]}>
                      <Text style={styles.playPillText}>{t('playNow')}</Text>
                      <Ionicons
                        name={isRTL ? 'arrow-back' : 'arrow-forward'}
                        size={14}
                        color={COLORS.text}
                      />
                    </View>
                  </View>
                </LinearGradient>
              </View>
            </Pressable>
          ))}
        </View>

        {/* More games, by category */}
        {GAME_CATEGORIES.map((cat) => (
          <View key={cat.id} style={styles.categoryBlock}>
            <Text
              style={[
                styles.sectionTitle,
                { color: activeTheme.text },
                isRTL && styles.textRight,
              ]}
            >
              {language === 'ar' ? cat.nameAr : cat.nameEn}
            </Text>
            <View style={[styles.tileGrid, isRTL && styles.rowReverse]}>
              {EXTRA_GAMES.filter((g) => g.category === cat.id).map((g) => {
                const skin = getArcadeSkin(g.id, state.equippedSkins[g.id]);
                return (
                  <Pressable
                    key={g.id}
                    onPress={() => {
                      triggerHaptic('light');
                      router.push(g.route as Href);
                    }}
                    style={({ pressed }) => [
                      styles.tileWrap,
                      { width: tileWidth },
                      pressed && { transform: [{ scale: 0.96 }] },
                    ]}
                  >
                    <LinearGradient colors={skin.gradient} style={styles.tile}>
                      <View style={styles.tileIcon}>
                        <Ionicons name={g.icon} size={22} color="#FFFFFF" />
                      </View>
                      <Text style={[styles.tileTitle, isRTL && styles.textRight]} numberOfLines={1}>
                        {language === 'ar' ? g.nameAr : g.nameEn}
                      </Text>
                      <Text style={[styles.tileDesc, isRTL && styles.textRight]} numberOfLines={2}>
                        {language === 'ar' ? g.descAr : g.descEn}
                      </Text>
                    </LinearGradient>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}

        {/* Daily Quests */}
        <Text
          style={[
            styles.sectionTitle,
            { color: activeTheme.text },
            isRTL && styles.textRight,
          ]}
        >
          {t('dailyQuests')}
        </Text>
        <View style={styles.questList}>
          {state.quests.map((q) => {
            const ready = q.progress >= q.target && !q.claimed;
            return (
              <View
                key={q.id}
                style={[
                  styles.questCard,
                  { backgroundColor: activeTheme.surface },
                  isRTL && styles.rowReverse,
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.questTitle,
                      { color: activeTheme.text },
                      isRTL && styles.textRight,
                    ]}
                  >
                    {t(q.titleKey)}
                  </Text>
                  <View style={[styles.questTrack, { backgroundColor: activeTheme.surfaceMuted }]}>
                    <View
                      style={[
                        styles.questFill,
                        { width: `${Math.min(100, (q.progress / q.target) * 100)}%` },
                      ]}
                    />
                  </View>
                  <Text
                    style={[
                      styles.questMeta,
                      { color: activeTheme.textSecondary },
                      isRTL && styles.textRight,
                    ]}
                  >
                    {q.progress}/{q.target} • +{q.rewardCoins} {t('coins')}
                  </Text>
                </View>

                {q.claimed ? (
                  <View style={styles.questDonePill}>
                    <Ionicons name="checkmark" size={14} color={COLORS.success} />
                    <Text style={styles.questDoneText}>{t('questClaimed')}</Text>
                  </View>
                ) : ready ? (
                  <Pressable
                    onPress={() => {
                      claimQuest(q.id);
                      triggerHaptic('success');
                    }}
                    style={styles.questClaimBtn}
                  >
                    <Text style={styles.questClaimText}>{t('questComplete')}</Text>
                  </Pressable>
                ) : (
                  <View style={styles.questRewardPill}>
                    <Text style={styles.questRewardText}>+{q.rewardCoins}</Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>

      {/* Clean Hub-only AdMob Banner */}
      <AdBanner />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { padding: 16, paddingBottom: 24, gap: 16 },
  rowReverse: { flexDirection: 'row-reverse' },
  textRight: { textAlign: 'right' },

  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brand: { fontSize: 28, fontWeight: '900', color: COLORS.text, letterSpacing: -0.5 },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, fontWeight: '500' },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  coinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.goldLight,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  coinText: { fontSize: 14, fontWeight: '800', color: COLORS.goldDark },
  langBtn: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.soft,
  },
  langText: { fontSize: 13, fontWeight: '800', color: COLORS.primary },

  profileCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 14,
    gap: 10,
    ...SHADOWS.soft,
  },
  profileTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  levelBadge: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  levelText: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  streakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFF7ED',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  streakText: { fontSize: 12, fontWeight: '800', color: '#C2410C' },
  xpTrack: {
    height: 8,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  xpFill: {
    height: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.full,
  },

  bonusCard: {
    borderRadius: RADIUS.lg,
    padding: 16,
    ...SHADOWS.card,
  },
  bonusRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bonusIcon: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bonusTitle: { fontSize: 16, fontWeight: '800', color: '#FFFFFF', marginBottom: 8 },
  bonusBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bonusClaimBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  bonusClaimText: { fontSize: 12, fontWeight: '800', color: COLORS.primary },
  bonus2xBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  bonus2xText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },

  categoryBlock: { gap: 10 },
  tileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tileWrap: { borderRadius: RADIUS.md, ...SHADOWS.soft },
  tile: {
    borderRadius: RADIUS.md,
    padding: 12,
    minHeight: 112,
    gap: 4,
    overflow: 'hidden',
  },
  tileIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  tileTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
  tileDesc: { color: 'rgba(255,255,255,0.85)', fontSize: 11, fontWeight: '600', lineHeight: 14 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text, marginTop: 2 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  gameCardWrap: {
    width: '48%',
    flexGrow: 1,
  },
  gameCard: {
    borderRadius: RADIUS.lg,
    height: 196,
    overflow: 'hidden',
    ...SHADOWS.card,
  },
  gameArtBg: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  gameArtOverlay: {
    flex: 1,
    padding: 13,
    justifyContent: 'space-between',
  },
  gameCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 6,
  },
  tagPill: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  tagText: { fontSize: 10, fontWeight: '800', color: '#FFFFFF' },
  gameTitle: { fontSize: 18, fontWeight: '900', color: '#FFFFFF', marginTop: 10 },
  gameDesc: { fontSize: 12, color: 'rgba(255,255,255,0.9)', marginTop: 2, lineHeight: 16 },
  playPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: RADIUS.full,
    marginTop: 12,
  },
  playPillText: { fontSize: 12, fontWeight: '800', color: COLORS.text },

  questList: { gap: 10 },
  questCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.surface,
    padding: 14,
    borderRadius: RADIUS.md,
    ...SHADOWS.soft,
  },
  questTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  questTrack: {
    height: 6,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.full,
    marginVertical: 6,
    overflow: 'hidden',
  },
  questFill: { height: '100%', backgroundColor: COLORS.success, borderRadius: RADIUS.full },
  questMeta: { fontSize: 11, color: COLORS.textSecondary, fontWeight: '600' },
  questClaimBtn: {
    backgroundColor: COLORS.success,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
  },
  questClaimText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  questDonePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.successLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  questDoneText: { color: COLORS.games.solitaire.dark, fontSize: 12, fontWeight: '700' },
  questRewardPill: {
    backgroundColor: COLORS.goldLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  questRewardText: { color: COLORS.goldDark, fontSize: 12, fontWeight: '800' },
});
