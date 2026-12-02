import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLanguage } from '../../context/LanguageContext';
import { GameId, usePlayer } from '../../context/PlayerContext';
import { useAds } from '../../context/AdContext';
import { ART_ASSETS, CardBackArtKey } from '../../data/artAssets';
import {
  APP_THEMES,
  COIN_PACKS,
  CoinPack,
  CROSSWORD_SKINS,
  HEARTS_SKINS,
  SHOP_AD_COOLDOWN_MS,
  SHOP_AD_DAILY_REWARDS,
  SOLITAIRE_SKINS,
  SUDOKU_SKINS,
} from '../../data/shopCatalog';
import { COLORS, RADIUS, SHADOWS } from '../../theme';
import { getArcadeSkins } from '../../data/extraSkins';
import { EXTRA_GAMES, GAME_CATEGORIES, GameCategory, isExtraGame } from '../../games/registry';

type ShopTab = 'skins' | 'themes' | 'coins';
type ShopGroup = 'classic' | GameCategory;

interface ShopGameFilter {
  id: GameId;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  group: ShopGroup;
}

interface ShopSkin {
  id: string;
  nameEn: string;
  nameAr: string;
  price: number;
  preview: [string, string, string];
  cardBackArt?: CardBackArtKey;
}

const CARD_GAMES = new Set<GameId>([
  'solitaire',
  'hearts',
  ...EXTRA_GAMES.filter((g) => g.category === 'cards').map((g) => g.id),
]);

/** Skins for one game in a common shape (card games also preview their card back). */
function getShopSkins(game: GameId): ShopSkin[] {
  if (isExtraGame(game)) {
    return getArcadeSkins(game).map((s) => ({
      id: s.id,
      nameEn: s.nameEn,
      nameAr: s.nameAr,
      price: s.price,
      preview: s.preview,
      cardBackArt: CARD_GAMES.has(game) ? s.cardBackArt : undefined,
    }));
  }
  const classic =
    game === 'solitaire'
      ? SOLITAIRE_SKINS
      : game === 'sudoku'
        ? SUDOKU_SKINS
        : game === 'crossword'
          ? CROSSWORD_SKINS
          : HEARTS_SKINS;
  return classic.map((s) => ({
    id: s.id,
    nameEn: s.nameEn,
    nameAr: s.nameAr,
    price: s.price,
    preview: s.preview,
    cardBackArt: 'cardBackArt' in s ? s.cardBackArt : undefined,
  }));
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function ShopScreen() {
  const { t, isRTL, language } = useLanguage();
  const {
    state,
    activeTheme,
    addCoins,
    purchaseOrEquipTheme,
    purchaseOrEquipSkin,
    claimShopAdReward,
    triggerHaptic,
  } = usePlayer();
  const { showRewardedAd } = useAds();

  const [tab, setTab] = useState<ShopTab>('skins');
  const [selectedGame, setSelectedGame] = useState<GameId>('solitaire');
  const [selectedGroup, setSelectedGroup] = useState<ShopGroup>('classic');
  const [now, setNow] = useState(() => Date.now());
  const [pendingPack, setPendingPack] = useState<CoinPack | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const cooldownRemainingMs =
    state.lastShopAdAt !== null
      ? Math.max(0, SHOP_AD_COOLDOWN_MS - (now - state.lastShopAdAt))
      : 0;
  const dailyDone = state.dailyShopAdsCount >= SHOP_AD_DAILY_REWARDS.length;
  const nextAdReward =
    SHOP_AD_DAILY_REWARDS[Math.min(state.dailyShopAdsCount, SHOP_AD_DAILY_REWARDS.length - 1)];
  const canWatchShopAd = !dailyDone && cooldownRemainingMs === 0;

  const handleWatchShopAd = async () => {
    if (!canWatchShopAd) return;
    const ok = await showRewardedAd(
      `Daily Coin Vault (+${nextAdReward} Coins • ${state.dailyShopAdsCount + 1}/5)`
    );
    if (ok) {
      claimShopAdReward();
      setNow(Date.now());
      triggerHaptic('success');
    }
  };

  const handleBuyPack = () => {
    if (!pendingPack) return;
    addCoins(pendingPack.coins);
    triggerHaptic('success');
    setPendingPack(null);
  };

  const handleInsufficient = () => {
    triggerHaptic('error');
    Alert.alert(t('notEnoughCoins'), t('notEnoughCoinsDesc'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('tabCoins'), onPress: () => setTab('coins') },
    ]);
  };

  const skinsForSelectedGame = getShopSkins(selectedGame);

  const classicFilters: ShopGameFilter[] = [
    { id: 'solitaire', label: t('solitaire'), icon: 'albums', group: 'classic' },
    { id: 'sudoku', label: t('sudoku'), icon: 'grid', group: 'classic' },
    { id: 'crossword', label: t('crossword'), icon: 'text', group: 'classic' },
    { id: 'hearts', label: t('hearts'), icon: 'heart', group: 'classic' },
  ];
  const allFilters: ShopGameFilter[] = [
    ...classicFilters,
    ...EXTRA_GAMES.map((g) => ({
      id: g.id as GameId,
      label: language === 'ar' ? g.nameAr : g.nameEn,
      icon: g.icon,
      group: g.category as ShopGroup,
    })),
  ];
  const gameFilters = allFilters.filter((f) => f.group === selectedGroup);
  const groupFilters: { id: ShopGroup; label: string }[] = [
    { id: 'classic', label: language === 'ar' ? 'الكلاسيكية' : 'Classics' },
    ...GAME_CATEGORIES.map((c) => ({
      id: c.id as ShopGroup,
      label: language === 'ar' ? c.nameAr : c.nameEn,
    })),
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: activeTheme.bg }]} edges={['top']}>
      {/* Header */}
      <View style={[styles.header, isRTL && styles.rowReverse]}>
        <View style={isRTL ? { alignItems: 'flex-end' } : undefined}>
          <Text style={[styles.heading, { color: activeTheme.text }]}>{t('shop')}</Text>
          <Text style={[styles.subheading, { color: activeTheme.textSecondary }]}>
            {t('shopSubtitle')}
          </Text>
        </View>
        <View style={styles.coinPill}>
          <Ionicons name="logo-usd" size={15} color={COLORS.goldDark} />
          <Text style={styles.coinText}>{state.coins}</Text>
        </View>
      </View>

      {/* Top Segmented Tabs */}
      <View
        style={[
          styles.segmentWrap,
          { backgroundColor: activeTheme.surfaceMuted },
          isRTL && styles.rowReverse,
        ]}
      >
        {(
          [
            { id: 'skins', label: t('tabSkins') },
            { id: 'themes', label: t('tabThemes') },
            { id: 'coins', label: t('tabCoins') },
          ] as { id: ShopTab; label: string }[]
        ).map((item) => {
          const active = tab === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => {
                setTab(item.id);
                triggerHaptic('light');
              }}
              style={[
                styles.segmentBtn,
                active && { backgroundColor: activeTheme.surface, ...SHADOWS.soft },
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  { color: active ? activeTheme.primary : activeTheme.textSecondary },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* GAME SKINS TAB */}
        {tab === 'skins' && (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[styles.filterRow, isRTL && styles.rowReverse]}
            >
              {groupFilters.map((grp) => {
                const active = selectedGroup === grp.id;
                return (
                  <Pressable
                    key={grp.id}
                    onPress={() => {
                      setSelectedGroup(grp.id);
                      const first = allFilters.find((f) => f.group === grp.id);
                      if (first) setSelectedGame(first.id);
                      triggerHaptic('light');
                    }}
                    style={[
                      styles.groupPill,
                      { borderBottomColor: active ? activeTheme.primary : 'transparent' },
                    ]}
                  >
                    <Text
                      style={[
                        styles.groupText,
                        { color: active ? activeTheme.primary : activeTheme.textSecondary },
                      ]}
                    >
                      {grp.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[styles.filterRow, isRTL && styles.rowReverse]}
            >
              {gameFilters.map((g) => {
                const active = selectedGame === g.id;
                return (
                  <Pressable
                    key={g.id}
                    onPress={() => {
                      setSelectedGame(g.id);
                      triggerHaptic('light');
                    }}
                    style={[
                      styles.filterPill,
                      {
                        backgroundColor: active ? activeTheme.primary : activeTheme.surface,
                        borderColor: active ? activeTheme.primary : activeTheme.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name={g.icon}
                      size={15}
                      color={active ? '#FFFFFF' : activeTheme.textSecondary}
                    />
                    <Text
                      style={[
                        styles.filterText,
                        { color: active ? '#FFFFFF' : activeTheme.textSecondary },
                      ]}
                    >
                      {g.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.cardsGrid}>
              {skinsForSelectedGame.map((skin) => {
                const owned = state.ownedIds.includes(skin.id);
                const equipped = state.equippedSkins[selectedGame] === skin.id;
                const name = language === 'ar' ? skin.nameAr : skin.nameEn;

                return (
                  <View
                    key={skin.id}
                    style={[
                      styles.itemCard,
                      {
                        backgroundColor: activeTheme.surface,
                        borderColor: equipped ? activeTheme.primary : activeTheme.border,
                      },
                    ]}
                  >
                    {/* Live Artwork / Swatch Preview */}
                    <View style={styles.swatchRow}>
                      {skin.cardBackArt ? (
                        <View style={[styles.swatchMain, { backgroundColor: skin.preview[0] }]}>
                          <Image
                            source={ART_ASSETS.cardBacks[skin.cardBackArt]}
                            style={styles.cardBackThumb}
                            resizeMode="cover"
                          />
                          <View style={[styles.swatchDot, { backgroundColor: skin.preview[1] }]} />
                        </View>
                      ) : (
                        <View style={[styles.swatchMain, { backgroundColor: skin.preview[0] }]}>
                          <View style={[styles.swatchDot, { backgroundColor: skin.preview[1] }]} />
                          <View style={[styles.swatchDot, { backgroundColor: skin.preview[2] }]} />
                        </View>
                      )}
                    </View>

                    <Text
                      style={[styles.itemName, { color: activeTheme.text }]}
                      numberOfLines={1}
                    >
                      {name}
                    </Text>

                    <Pressable
                      onPress={() => {
                        const res = purchaseOrEquipSkin(selectedGame, skin.id, skin.price);
                        if (res === 'insufficient') {
                          handleInsufficient();
                        } else {
                          triggerHaptic(res === 'purchased' ? 'success' : 'light');
                        }
                      }}
                      style={[
                        styles.buyBtn,
                        equipped
                          ? { backgroundColor: COLORS.successLight }
                          : owned
                            ? { backgroundColor: activeTheme.primaryLight }
                            : { backgroundColor: activeTheme.primary },
                      ]}
                    >
                      {equipped ? (
                        <Text style={[styles.buyBtnText, { color: COLORS.games.solitaire.dark }]}>
                          ✓ {t('equipped')}
                        </Text>
                      ) : owned ? (
                        <Text style={[styles.buyBtnText, { color: activeTheme.primary }]}>
                          {t('equip')}
                        </Text>
                      ) : (
                        <View style={styles.priceInner}>
                          <Ionicons name="logo-usd" size={13} color="#FDE68A" />
                          <Text style={[styles.buyBtnText, { color: '#FFFFFF' }]}>
                            {skin.price}
                          </Text>
                        </View>
                      )}
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </>
        )}

        {/* APP UI THEMES TAB */}
        {tab === 'themes' && (
          <View style={styles.themeList}>
            {[...APP_THEMES].sort((a, b) => a.price - b.price).map((theme) => {
              const owned = state.ownedIds.includes(theme.id);
              const equipped = state.equippedThemeId === theme.id;
              const name = language === 'ar' ? theme.nameAr : theme.nameEn;
              const desc = language === 'ar' ? theme.descAr : theme.descEn;

              return (
                <View
                  key={theme.id}
                  style={[
                    styles.themeCard,
                    {
                      backgroundColor: activeTheme.surface,
                      borderColor: equipped ? activeTheme.primary : activeTheme.border,
                    },
                    isRTL && styles.rowReverse,
                  ]}
                >
                  <View
                    style={[
                      styles.themePreview,
                      { backgroundColor: theme.preview[0], borderColor: theme.border },
                    ]}
                  >
                    <View
                      style={[
                        styles.themePreviewCard,
                        { backgroundColor: theme.preview[1] },
                      ]}
                    />
                    <View
                      style={[
                        styles.themePreviewAccent,
                        { backgroundColor: theme.preview[2] },
                      ]}
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.itemName,
                        { color: activeTheme.text },
                        isRTL && styles.textRight,
                      ]}
                    >
                      {name}
                    </Text>
                    <Text
                      style={[
                        styles.themeDesc,
                        { color: activeTheme.textSecondary },
                        isRTL && styles.textRight,
                      ]}
                    >
                      {desc}
                    </Text>
                  </View>

                  <Pressable
                    onPress={() => {
                      const res = purchaseOrEquipTheme(theme.id, theme.price);
                      if (res === 'insufficient') {
                        handleInsufficient();
                      } else {
                        triggerHaptic(res === 'purchased' ? 'success' : 'light');
                      }
                    }}
                    style={[
                      styles.themeActionBtn,
                      equipped
                        ? { backgroundColor: COLORS.successLight }
                        : owned
                          ? { backgroundColor: activeTheme.primaryLight }
                          : { backgroundColor: activeTheme.primary },
                    ]}
                  >
                    {equipped ? (
                      <Text style={[styles.buyBtnText, { color: COLORS.games.solitaire.dark }]}>
                        ✓ {t('equipped')}
                      </Text>
                    ) : owned ? (
                      <Text style={[styles.buyBtnText, { color: activeTheme.primary }]}>
                        {t('equip')}
                      </Text>
                    ) : (
                      <View style={styles.priceInner}>
                        <Ionicons name="logo-usd" size={13} color="#FDE68A" />
                        <Text style={[styles.buyBtnText, { color: '#FFFFFF' }]}>
                          {theme.price}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}

        {/* GET COINS TAB (DAILY AD VAULT + REAL MONEY IAP PACKS) */}
        {tab === 'coins' && (
          <View style={styles.coinsSection}>
            {/* Daily Rewarded Ad Coin Ladder */}
            <LinearGradient colors={['#4F46E5', '#7C3AED']} style={styles.vaultCard}>
              <View style={[styles.vaultHeader, isRTL && styles.rowReverse]}>
                <Image source={ART_ASSETS.hero.vault} style={styles.vaultArt} resizeMode="cover" />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.vaultTitle, isRTL && styles.textRight]}>
                    {t('dailyCoinVault')}
                  </Text>
                  <Text style={[styles.vaultDesc, isRTL && styles.textRight]}>
                    {t('dailyCoinVaultDesc')}
                  </Text>
                </View>
              </View>

              {/* 5-Step Escalating Daily Ladder */}
              <View style={styles.ladderRow}>
                {SHOP_AD_DAILY_REWARDS.map((reward, idx) => {
                  const claimed = idx < state.dailyShopAdsCount;
                  const isCurrent = idx === state.dailyShopAdsCount;
                  return (
                    <View
                      key={idx}
                      style={[
                        styles.ladderStep,
                        claimed && styles.ladderStepClaimed,
                        isCurrent && styles.ladderStepCurrent,
                      ]}
                    >
                      <Text style={styles.ladderStepNum}>#{idx + 1}</Text>
                      {claimed ? (
                        <Ionicons name="checkmark-circle" size={18} color="#34D399" />
                      ) : (
                        <Text style={styles.ladderStepVal}>+{reward}</Text>
                      )}
                    </View>
                  );
                })}
              </View>

              {dailyDone ? (
                <View style={styles.vaultDoneBox}>
                  <Ionicons name="checkmark-done" size={18} color="#34D399" />
                  <Text style={styles.vaultDoneText}>{t('dailyCapReached')}</Text>
                </View>
              ) : (
                <Pressable
                  disabled={!canWatchShopAd}
                  onPress={handleWatchShopAd}
                  style={({ pressed }) => [
                    styles.vaultBtn,
                    !canWatchShopAd && styles.vaultBtnCooldown,
                    pressed && canWatchShopAd && { opacity: 0.9 },
                  ]}
                >
                  <Ionicons
                    name={canWatchShopAd ? 'play-circle' : 'time-outline'}
                    size={20}
                    color="#FFFFFF"
                  />
                  <Text style={styles.vaultBtnText}>
                    {canWatchShopAd
                      ? `${t('watchAdEarn')} (+${nextAdReward} ${t('coins')})`
                      : `${t('nextWatchIn')} ${formatCountdown(cooldownRemainingMs)}`}
                  </Text>
                </Pressable>
              )}
            </LinearGradient>

            {/* Real-Money Coin Packs */}
            <View style={{ gap: 4 }}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: activeTheme.text },
                  isRTL && styles.textRight,
                ]}
              >
                {t('coinPacksTitle')}
              </Text>
              <Text
                style={[
                  styles.sectionSub,
                  { color: activeTheme.textSecondary },
                  isRTL && styles.textRight,
                ]}
              >
                {t('coinPacksDesc')}
              </Text>
            </View>

            <View style={styles.packsList}>
              {COIN_PACKS.map((pack) => {
                const name = language === 'ar' ? pack.nameAr : pack.nameEn;
                const badge = language === 'ar' ? pack.badgeAr : pack.badgeEn;
                return (
                  <Pressable
                    key={pack.id}
                    onPress={() => {
                      triggerHaptic('light');
                      setPendingPack(pack);
                    }}
                    style={({ pressed }) => [
                      styles.packCard,
                      {
                        backgroundColor: activeTheme.surface,
                        borderColor: badge ? COLORS.gold : activeTheme.border,
                      },
                      isRTL && styles.rowReverse,
                      pressed && { transform: [{ scale: 0.98 }] },
                    ]}
                  >
                    <View style={styles.packIconWrap}>
                      <Ionicons name="diamond" size={24} color={COLORS.goldDark} />
                    </View>

                    <View style={{ flex: 1 }}>
                      <View style={[styles.packTitleRow, isRTL && styles.rowReverse]}>
                        <Text style={[styles.packName, { color: activeTheme.text }]}>{name}</Text>
                        {badge && (
                          <View style={styles.packBadge}>
                            <Text style={styles.packBadgeText}>{badge}</Text>
                          </View>
                        )}
                      </View>
                      <Text
                        style={[
                          styles.packCoins,
                          { color: COLORS.goldDark },
                          isRTL && styles.textRight,
                        ]}
                      >
                        +{pack.coins.toLocaleString()} {t('coins')}
                      </Text>
                    </View>

                    <View style={[styles.pricePill, { backgroundColor: activeTheme.primary }]}>
                      <Text style={styles.pricePillText}>{pack.priceUsd}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Real-Money IAP Sandbox Confirmation Modal */}
      <Modal visible={pendingPack !== null} transparent animationType="fade" statusBarTranslucent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: activeTheme.surface }]}>
            <View style={styles.modalIcon}>
              <Ionicons name="cart" size={32} color={COLORS.goldDark} />
            </View>
            <Text style={[styles.modalTitle, { color: activeTheme.text }]}>
              {t('purchaseConfirmTitle')}
            </Text>
            {pendingPack && (
              <Text style={[styles.modalPackInfo, { color: activeTheme.primary }]}>
                +{pendingPack.coins.toLocaleString()} {t('coins')} • {pendingPack.priceUsd}
              </Text>
            )}
            <Text style={[styles.modalDesc, { color: activeTheme.textSecondary }]}>
              {t('purchaseConfirmDesc')}
            </Text>

            <Pressable
              onPress={handleBuyPack}
              style={[styles.modalConfirmBtn, { backgroundColor: activeTheme.primary }]}
            >
              <Text style={styles.modalConfirmText}>
                {t('buy')} ({pendingPack?.priceUsd})
              </Text>
            </Pressable>
            <Pressable onPress={() => setPendingPack(null)} style={styles.modalCancelBtn}>
              <Text style={[styles.modalCancelText, { color: activeTheme.textMuted }]}>
                {t('cancel')}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  rowReverse: { flexDirection: 'row-reverse' },
  textRight: { textAlign: 'right' },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
  },
  heading: { fontSize: 26, fontWeight: '900' },
  subheading: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  coinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.goldLight,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  coinText: { fontSize: 15, fontWeight: '900', color: COLORS.goldDark },

  segmentWrap: {
    flexDirection: 'row',
    marginHorizontal: 16,
    padding: 4,
    borderRadius: RADIUS.md,
    marginBottom: 12,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
  },
  segmentText: { fontSize: 13, fontWeight: '800' },

  scroll: { paddingHorizontal: 16, paddingBottom: 32, gap: 14 },

  filterRow: { flexDirection: 'row', gap: 8, paddingBottom: 4 },
  groupPill: {
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderBottomWidth: 2,
  },
  groupText: { fontSize: 14, fontWeight: '800' },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  filterText: { fontSize: 13, fontWeight: '700' },

  cardsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  itemCard: {
    width: '48%',
    flexGrow: 1,
    borderRadius: RADIUS.lg,
    padding: 12,
    borderWidth: 1.5,
    gap: 10,
    ...SHADOWS.soft,
  },
  swatchRow: { alignItems: 'center' },
  swatchMain: {
    width: '100%',
    height: 70,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(15,23,42,0.08)',
  },
  swatchDot: {
    width: 28,
    height: 28,
    borderRadius: RADIUS.full,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  cardBackThumb: {
    width: 40,
    height: 58,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  vaultArt: {
    width: 58,
    height: 58,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  itemName: { fontSize: 15, fontWeight: '800' },
  buyBtn: {
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
  },
  buyBtnText: { fontSize: 13, fontWeight: '800' },
  priceInner: { flexDirection: 'row', alignItems: 'center', gap: 3 },

  themeList: { gap: 12 },
  themeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    ...SHADOWS.soft,
  },
  themePreview: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.md,
    padding: 6,
    justifyContent: 'space-between',
    borderWidth: 1,
  },
  themePreviewCard: { height: 22, borderRadius: 6 },
  themePreviewAccent: { height: 12, width: '65%', borderRadius: 6 },
  themeDesc: { fontSize: 12, marginTop: 2, lineHeight: 16 },
  themeActionBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
  },

  coinsSection: { gap: 16 },
  vaultCard: {
    borderRadius: RADIUS.xl,
    padding: 18,
    gap: 14,
    ...SHADOWS.card,
  },
  vaultHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  vaultTitle: { fontSize: 18, fontWeight: '900', color: '#FFFFFF' },
  vaultDesc: { fontSize: 12, color: 'rgba(255,255,255,0.88)', marginTop: 2, lineHeight: 17 },

  ladderRow: { flexDirection: 'row', gap: 6 },
  ladderStep: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: RADIUS.sm,
    paddingVertical: 8,
    alignItems: 'center',
    gap: 2,
  },
  ladderStepClaimed: {
    backgroundColor: 'rgba(16, 185, 129, 0.25)',
  },
  ladderStepCurrent: {
    backgroundColor: 'rgba(255,255,255,0.28)',
    borderWidth: 1.5,
    borderColor: '#FDE68A',
  },
  ladderStepNum: { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.8)' },
  ladderStepVal: { fontSize: 13, fontWeight: '900', color: '#FDE68A' },

  vaultBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.gold,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
  },
  vaultBtnCooldown: {
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  vaultBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
  vaultDoneBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.22)',
    paddingVertical: 12,
    borderRadius: RADIUS.md,
  },
  vaultDoneText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },

  sectionTitle: { fontSize: 18, fontWeight: '800' },
  sectionSub: { fontSize: 12, fontWeight: '500' },
  packsList: { gap: 10 },
  packCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    ...SHADOWS.soft,
  },
  packIconWrap: {
    width: 46,
    height: 46,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.goldLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  packTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  packName: { fontSize: 15, fontWeight: '800' },
  packBadge: {
    backgroundColor: COLORS.goldLight,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  packBadgeText: { fontSize: 10, fontWeight: '800', color: COLORS.goldDark },
  packCoins: { fontSize: 14, fontWeight: '900', marginTop: 2 },
  pricePill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
  },
  pricePillText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    borderRadius: RADIUS.xl,
    padding: 24,
    alignItems: 'center',
    ...SHADOWS.card,
  },
  modalIcon: {
    width: 60,
    height: 60,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.goldLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  modalTitle: { fontSize: 20, fontWeight: '900' },
  modalPackInfo: { fontSize: 16, fontWeight: '900', marginTop: 6 },
  modalDesc: { fontSize: 13, textAlign: 'center', marginTop: 8, marginBottom: 18, lineHeight: 18 },
  modalConfirmBtn: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  modalConfirmText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  modalCancelBtn: { marginTop: 12, paddingVertical: 6 },
  modalCancelText: { fontSize: 14, fontWeight: '700' },
});
