import React, { useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLanguage } from '../context/LanguageContext';
import { useAds } from '../context/AdContext';
import { usePlayer } from '../context/PlayerContext';
import { ART_ASSETS } from '../data/artAssets';
import { COLORS, RADIUS, SHADOWS } from '../theme';

interface VictoryModalProps {
  visible: boolean;
  title?: string;
  subtitle?: string;
  coinsEarned: number;
  stats: { label: string; value: string }[];
  accentColors?: [string, string];
  onPlayAgain: () => void;
  onBackToHub: () => void;
}

export function VictoryModal({
  visible,
  title,
  subtitle,
  coinsEarned,
  stats,
  accentColors = ['#4F46E5', '#7C3AED'],
  onPlayAgain,
  onBackToHub,
}: VictoryModalProps) {
  const { t } = useLanguage();
  const { showRewardedAd } = useAds();
  const { addCoins, triggerHaptic } = usePlayer();
  const [doubled, setDoubled] = useState(false);

  const handleDoubleCoins = async () => {
    const ok = await showRewardedAd('2x Victory Coins');
    if (ok) {
      addCoins(coinsEarned);
      triggerHaptic('success');
      setDoubled(true);
    }
  };

  const handleCloseAction = (cb: () => void) => {
    setDoubled(false);
    cb();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <LinearGradient colors={accentColors} style={styles.header}>
            <View style={styles.trophyWrap}>
              <Image
                source={ART_ASSETS.hero.trophy}
                style={styles.trophyImg}
                resizeMode="cover"
              />
            </View>
            <Text style={styles.title}>{title ?? t('winTitle')}</Text>
            <Text style={styles.subtitle}>{subtitle ?? t('winSubtitle')}</Text>
          </LinearGradient>

          <View style={styles.body}>
            <View style={styles.statsRow}>
              {stats.map((s) => (
                <View key={s.label} style={styles.statBox}>
                  <Text style={styles.statValue}>{s.value}</Text>
                  <Text style={styles.statLabel}>{s.label}</Text>
                </View>
              ))}
              <View style={styles.statBox}>
                <Text style={[styles.statValue, { color: COLORS.goldDark }]}>
                  +{doubled ? coinsEarned * 2 : coinsEarned}
                </Text>
                <Text style={styles.statLabel}>{t('coins')}</Text>
              </View>
            </View>

            {!doubled ? (
              <Pressable
                onPress={handleDoubleCoins}
                style={({ pressed }) => [
                  styles.rewardBtn,
                  pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
                ]}
              >
                <Ionicons name="play-circle" size={20} color="#FFFFFF" />
                <Text style={styles.rewardBtnText}>{t('claim2xCoins')}</Text>
              </Pressable>
            ) : (
              <View style={styles.doubledBadge}>
                <Ionicons name="checkmark-circle" size={18} color={COLORS.success} />
                <Text style={styles.doubledText}>{t('doubleClaimed')}</Text>
              </View>
            )}

            <View style={styles.actions}>
              <Pressable
                onPress={() => handleCloseAction(onBackToHub)}
                style={[styles.secondaryBtn]}
              >
                <Text style={styles.secondaryBtnText}>{t('backToHub')}</Text>
              </Pressable>
              <Pressable
                onPress={() => handleCloseAction(onPlayAgain)}
                style={[styles.primaryBtn, { backgroundColor: accentColors[0] }]}
              >
                <Text style={styles.primaryBtnText}>{t('playAgain')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    ...SHADOWS.card,
  },
  header: {
    padding: 24,
    alignItems: 'center',
  },
  trophyWrap: {
    width: 88,
    height: 88,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderWidth: 3,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 12,
  },
  trophyImg: {
    width: '100%',
    height: '100%',
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.9)',
    marginTop: 4,
    textAlign: 'center',
  },
  body: {
    padding: 20,
    gap: 14,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statBox: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.text,
  },
  statLabel: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
    fontWeight: '600',
  },
  rewardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.gold,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
  },
  rewardBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  doubledBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.successLight,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
  },
  doubledText: {
    color: COLORS.games.solitaire.dark,
    fontSize: 13,
    fontWeight: '700',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  primaryBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
