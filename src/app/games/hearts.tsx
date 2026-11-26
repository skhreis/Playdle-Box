import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GameBackground } from '../../components/GameBackground';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useLanguage } from '../../context/LanguageContext';
import { usePlayer } from '../../context/PlayerContext';
import { useAds } from '../../context/AdContext';
import { GameHeader } from '../../components/GameHeader';
import { PlayingCard } from '../../components/PlayingCard';
import { VictoryModal } from '../../components/VictoryModal';
import { NeedHintsModal } from '../../components/NeedHintsModal';
import { DopamineBurst, DopamineEvent } from '../../components/DopamineBurst';
import {
  chooseSmartCard,
  createHeartsMatch,
  executePass,
  getLegalCards,
  HeartsState,
  playCard,
  resolveCompletedTrick,
  startNewHeartsRound,
} from '../../games/hearts/engine';
import { COLORS, RADIUS, SHADOWS } from '../../theme';

/** The player wins only with the single lowest total; a shared lowest score is not a win. */
function didUserWinMatch(totalScores: number[]): boolean {
  return totalScores.slice(1).every((s) => totalScores[0] < s);
}

function heartsMatchCoins(won: boolean, targetScore: 50 | 100): number {
  if (!won) return 15;
  return targetScore === 100 ? 85 : 55;
}

export default function HeartsScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const { t, isRTL } = useLanguage();
  const {
    heartsSkin,
    recordGameStart,
    recordGameWin,
    consumeHint,
    claimHintAdReward,
    triggerHaptic,
    addCoins,
  } = usePlayer();
  const { recordGameCompleted, maybeShowInterstitial, showRewardedAd } = useAds();

  const [targetScore, setTargetScore] = useState<50 | 100>(50);
  const [game, setGame] = useState<HeartsState>(() => createHeartsMatch(50));
  const [selectedPassIds, setSelectedPassIds] = useState<string[]>([]);
  const [hintCardId, setHintCardId] = useState<string | null>(null);
  const [needHintsOpen, setNeedHintsOpen] = useState(false);
  const [dopamine, setDopamine] = useState<DopamineEvent | null>(null);

  const startedRef = useRef(false);
  const matchRecordedRef = useRef(false);

  const playerNames = useMemo(
    () => [t('you'), t('botWest'), t('botNorth'), t('botEast')],
    [t]
  );

  useEffect(() => {
    if (!startedRef.current) {
      startedRef.current = true;
      recordGameStart('hearts');
    }
  }, [recordGameStart]);

  // AI turn automation
  useEffect(() => {
    if (game.phase === 'playing' && game.currentPlayer !== 0) {
      const id = setTimeout(() => {
        const chosen = chooseSmartCard(game, game.currentPlayer);
        setGame((prev) => playCard(prev, prev.currentPlayer, chosen.id));
      }, 450);
      return () => clearTimeout(id);
    }

    if (game.phase === 'trick_end') {
      const playerDumpedQueen =
        game.lastTrickWinner !== 0 &&
        game.trick.some(
          (tp) => tp.player === 0 && tp.card.suit === 'spades' && tp.card.rank === 12
        );
      const burstId = playerDumpedQueen
        ? setTimeout(() => {
            triggerHaptic('success');
            setDopamine((prev) => ({
              id: (prev?.id ?? 0) + 1,
              label: t('heartsDumpedQueen'),
              color: heartsSkin.accent,
            }));
          }, 80)
        : null;

      const id = setTimeout(() => {
        setGame((prev) => resolveCompletedTrick(prev));
      }, 950);
      return () => {
        if (burstId) clearTimeout(burstId);
        clearTimeout(id);
      };
    }
  }, [game, heartsSkin.accent, t, triggerHaptic]);

  // Record match completion once
  useEffect(() => {
    if (game.phase === 'match_end' && !matchRecordedRef.current) {
      matchRecordedRef.current = true;
      if (didUserWinMatch(game.totalScores)) {
        triggerHaptic('success');
        recordGameWin('hearts', {
          score: Math.max(10, 100 - game.totalScores[0]),
          coins: heartsMatchCoins(true, targetScore),
          xp: 55,
        });
      } else {
        // Consolation coins shown on the match-over screen
        addCoins(heartsMatchCoins(false, targetScore));
      }
      recordGameCompleted();
    }
  }, [
    addCoins,
    game.phase,
    game.totalScores,
    recordGameCompleted,
    recordGameWin,
    targetScore,
    triggerHaptic,
  ]);

  const startNewMatch = (nextTarget: 50 | 100 = targetScore) => {
    setTargetScore(nextTarget);
    setGame(createHeartsMatch(nextTarget));
    setSelectedPassIds([]);
    setHintCardId(null);
    matchRecordedRef.current = false;
    recordGameStart('hearts');
  };

  const handleNextRound = () => {
    triggerHaptic('light');
    setSelectedPassIds([]);
    setHintCardId(null);
    setGame((prev) => startNewHeartsRound(prev.roundNumber + 1, prev.totalScores, prev.targetScore));
  };

  const legalIds = useMemo(() => {
    if (game.phase !== 'playing' || game.currentPlayer !== 0) return new Set<string>();
    return new Set(getLegalCards(game, 0).map((c) => c.id));
  }, [game]);

  const handleCardPress = (cardId: string) => {
    if (game.phase === 'passing') {
      triggerHaptic('light');
      setSelectedPassIds((prev) => {
        if (prev.includes(cardId)) return prev.filter((id) => id !== cardId);
        if (prev.length >= 3) return prev;
        return [...prev, cardId];
      });
      return;
    }

    if (game.phase === 'playing' && game.currentPlayer === 0 && legalIds.has(cardId)) {
      triggerHaptic('light');
      setHintCardId(null);
      setGame((prev) => playCard(prev, 0, cardId));
    }
  };

  const handleConfirmPass = () => {
    if (selectedPassIds.length !== 3) return;
    triggerHaptic('medium');
    setGame((prev) => executePass(prev, selectedPassIds));
    setSelectedPassIds([]);
  };

  const handleHint = () => {
    if (game.phase !== 'playing' || game.currentPlayer !== 0) return;
    if (!consumeHint()) {
      setNeedHintsOpen(true);
      return;
    }
    const best = chooseSmartCard(game, 0);
    setHintCardId(best.id);
    triggerHaptic('medium');
  };

  const handleWatchHintsAd = async () => {
    setNeedHintsOpen(false);
    const ok = await showRewardedAd('Hearts +2 Hints');
    if (ok) {
      claimHintAdReward();
      triggerHaptic('success');
    }
  };

  const handlePlayAgain = async () => {
    await maybeShowInterstitial('game_complete', 'Hearts New Match');
    startNewMatch(targetScore);
  };

  const handleBackToHub = async () => {
    await maybeShowInterstitial('game_switch', 'Return to Hub');
    router.back();
  };

  const trickBySeat = (seat: number) => game.trick.find((tp) => tp.player === seat)?.card ?? null;

  const passPromptText =
    game.passDirection === 'left'
      ? t('passLeft')
      : game.passDirection === 'right'
        ? t('passRight')
        : game.passDirection === 'across'
          ? t('passAcross')
          : t('holdHand');

  const minScore = Math.min(...game.totalScores);
  const userWonMatch = didUserWinMatch(game.totalScores);
  const isDarkSkin = heartsSkin.id === 'hrt_crimson' || heartsSkin.id === 'hrt_vip';

  const trickCardW = isLandscape ? 42 : 50;
  const trickCardH = isLandscape ? 58 : 70;
  const handCardW = isLandscape ? Math.min(60, Math.floor((width - 40) / 13) + 6) : 50;
  const handCardH = Math.round(handCardW * 1.44);

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: heartsSkin.tableBg }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <GameBackground game="hearts" accent={heartsSkin.accent} detail={heartsSkin.accentDark} baseColor={heartsSkin.tableBg} />
      <GameHeader
        title={t('hearts')}
        accentColor={heartsSkin.accent}
        darkText={isDarkSkin}
        onNewGame={() => startNewMatch(targetScore)}
      />

      {/* Target Mode & Status Strip */}
      <View
        style={[
          styles.modeBar,
          isLandscape && { marginBottom: 2 },
          isRTL && styles.rowReverse,
        ]}
      >
        <Pressable
          onPress={() => startNewMatch(50)}
          style={[styles.modePill, targetScore === 50 && { backgroundColor: heartsSkin.accent }]}
        >
          <Text style={[styles.modeText, targetScore === 50 && styles.modeTextActive]}>
            {t('heartsQuick')}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => startNewMatch(100)}
          style={[styles.modePill, targetScore === 100 && { backgroundColor: heartsSkin.accent }]}
        >
          <Text style={[styles.modeText, targetScore === 100 && styles.modeTextActive]}>
            {t('heartsClassic')}
          </Text>
        </Pressable>
        {game.heartsBroken && (
          <View style={[styles.brokenPill, { backgroundColor: heartsSkin.accentDark }]}>
            <Ionicons name="heart" size={13} color="#FFFFFF" />
            <Text style={styles.brokenText}>{t('heartsBroken')}</Text>
          </View>
        )}
      </View>

      {/* Tabletop Arena */}
      <View style={[styles.table, isLandscape && { paddingVertical: 2 }]}>
        {/* North Player */}
        <View style={styles.seatNorth}>
          <View
            style={[
              styles.seatBadge,
              isLandscape && { paddingVertical: 4, paddingHorizontal: 10 },
              game.currentPlayer === 2 && game.phase === 'playing' && styles.seatActive,
            ]}
          >
            <Text style={styles.seatName}>{playerNames[2]}</Text>
            <Text style={styles.seatScore}>
              +{game.roundPoints[2]} • {game.totalScores[2]}
            </Text>
          </View>
        </View>

        {/* Middle Row: West, Trick Center, East */}
        <View style={styles.middleRow}>
          <View
            style={[
              styles.seatBadge,
              game.currentPlayer === 1 && game.phase === 'playing' && styles.seatActive,
            ]}
          >
            <Text style={styles.seatName}>{playerNames[1]}</Text>
            <Text style={styles.seatScore}>
              +{game.roundPoints[1]} • {game.totalScores[1]}
            </Text>
          </View>

          {/* Center 4-card Trick Box */}
          <View
            style={[
              styles.trickCenter,
              isLandscape && { minHeight: 132, flexDirection: 'row', gap: 10 },
            ]}
          >
            {isLandscape ? (
              // Sleek horizontal trick display in landscape so all 4 cards fit without crowding
              [1, 2, 0, 3].map((seat) => {
                const c = trickBySeat(seat);
                return (
                  <View
                    key={seat}
                    style={{
                      width: trickCardW + 4,
                      height: trickCardH + 4,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {c && (
                      <PlayingCard
                        key={c.id}
                        card={c}
                        width={trickCardW}
                        height={trickCardH}
                        animateEntrance
                      />
                    )}
                  </View>
                );
              })
            ) : (
              <>
                <View style={styles.trickNorthSlot}>
                  {trickBySeat(2) && (
                    <PlayingCard
                      key={trickBySeat(2)!.id}
                      card={trickBySeat(2)!}
                      width={trickCardW}
                      height={trickCardH}
                      animateEntrance
                    />
                  )}
                </View>

                <View style={styles.trickMidSlots}>
                  <View style={styles.trickSideSlot}>
                    {trickBySeat(1) && (
                      <PlayingCard
                        key={trickBySeat(1)!.id}
                        card={trickBySeat(1)!}
                        width={trickCardW}
                        height={trickCardH}
                        animateEntrance
                      />
                    )}
                  </View>
                  <View style={styles.trickSideSlot}>
                    {trickBySeat(3) && (
                      <PlayingCard
                        key={trickBySeat(3)!.id}
                        card={trickBySeat(3)!}
                        width={trickCardW}
                        height={trickCardH}
                        animateEntrance
                      />
                    )}
                  </View>
                </View>

                <View style={styles.trickSouthSlot}>
                  {trickBySeat(0) && (
                    <PlayingCard
                      key={trickBySeat(0)!.id}
                      card={trickBySeat(0)!}
                      width={trickCardW}
                      height={trickCardH}
                      animateEntrance
                    />
                  )}
                </View>
              </>
            )}
          </View>

          <View
            style={[
              styles.seatBadge,
              game.currentPlayer === 3 && game.phase === 'playing' && styles.seatActive,
            ]}
          >
            <Text style={styles.seatName}>{playerNames[3]}</Text>
            <Text style={styles.seatScore}>
              +{game.roundPoints[3]} • {game.totalScores[3]}
            </Text>
          </View>
        </View>

        {/* Status Banner */}
        <View style={[styles.statusBanner, isLandscape && { paddingVertical: 5 }]}>
          {game.phase === 'passing' ? (
            <Text style={styles.statusBannerText}>
              {passPromptText} ({selectedPassIds.length}/3)
            </Text>
          ) : game.phase === 'playing' && game.currentPlayer === 0 ? (
            <Text style={[styles.statusBannerText, { color: COLORS.games.hearts.dark }]}>
              {t('yourTurn')}
            </Text>
          ) : (
            <Text style={styles.statusBannerText}>
              {playerNames[game.currentPlayer]} {t('waitingFor')}
            </Text>
          )}
        </View>
      </View>

      {/* Player Hand Dock */}
      <View style={[styles.handDock, isLandscape && { paddingTop: 8, paddingBottom: 8 }]}>
        <View
          style={[
            styles.handHeader,
            isLandscape && { marginBottom: 4 },
            isRTL && styles.rowReverse,
          ]}
        >
          <View style={[styles.youScoreBadge, isRTL && styles.rowReverse]}>
            <Text style={styles.youName}>{playerNames[0]}</Text>
            <Text style={styles.youScore}>
              {t('roundPoints')}: {game.roundPoints[0]} • {t('totalPoints')}: {game.totalScores[0]}
            </Text>
          </View>

          {game.phase === 'passing' ? (
            <Pressable
              disabled={selectedPassIds.length !== 3}
              onPress={handleConfirmPass}
              style={[
                styles.passBtn,
                selectedPassIds.length !== 3 && { opacity: 0.45 },
              ]}
            >
              <Text style={styles.passBtnText}>{t('passCards')}</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={handleHint}
              disabled={game.phase !== 'playing' || game.currentPlayer !== 0}
              style={[
                styles.hintBtn,
                (game.phase !== 'playing' || game.currentPlayer !== 0) && { opacity: 0.45 },
              ]}
            >
              <Ionicons name="bulb" size={16} color={COLORS.goldDark} />
              <Text style={styles.hintBtnText}>{t('hint')}</Text>
            </Pressable>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[
            styles.handScroll,
            isLandscape && { flexGrow: 1, justifyContent: 'center', paddingTop: 6 },
          ]}
        >
          {game.hands[0].map((card, idx) => {
            const isPassSelected =
              game.phase === 'passing' && selectedPassIds.includes(card.id);
            const isPlayable =
              game.phase === 'passing' ||
              (game.phase === 'playing' && game.currentPlayer === 0 && legalIds.has(card.id));
            const isLast = idx === game.hands[0].length - 1;

            return (
              <View key={card.id} style={!isLast && styles.handCardWrap}>
                <PlayingCard
                  card={card}
                  width={handCardW}
                  height={handCardH}
                  selected={isPassSelected}
                  highlighted={hintCardId === card.id}
                  disabled={!isPlayable}
                  onPress={() => handleCardPress(card.id)}
                />
              </View>
            );
          })}
        </ScrollView>
      </View>

      {/* Round End Summary Modal */}
      <Modal
        visible={game.phase === 'round_end'}
        transparent
        animationType="fade"
        statusBarTranslucent
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('roundOver')}</Text>
            {game.shotTheMoonBy !== null && (
              <View style={styles.moonBanner}>
                <Ionicons name="moon" size={18} color={COLORS.goldDark} />
                <Text style={styles.moonText}>
                  {playerNames[game.shotTheMoonBy]}: {t('shootTheMoon')}
                </Text>
              </View>
            )}

            <View style={styles.scoreTable}>
              {[0, 1, 2, 3].map((p) => (
                <View key={p} style={[styles.scoreRow, isRTL && styles.rowReverse]}>
                  <Text style={[styles.scorePlayer, p === 0 && { color: COLORS.games.hearts.primary }]}>
                    {playerNames[p]}
                  </Text>
                  <Text style={styles.scoreDelta}>+{game.roundPoints[p]}</Text>
                  <Text style={styles.scoreTotal}>{game.totalScores[p]}</Text>
                </View>
              ))}
            </View>

            <Pressable onPress={handleNextRound} style={styles.nextRoundBtn}>
              <Text style={styles.nextRoundText}>{t('nextRound')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <DopamineBurst event={dopamine} />

      <NeedHintsModal
        visible={needHintsOpen}
        onClose={() => setNeedHintsOpen(false)}
        onWatchAd={handleWatchHintsAd}
      />

      <VictoryModal
        visible={game.phase === 'match_end'}
        title={userWonMatch ? t('winTitle') : t('matchOver')}
        subtitle={userWonMatch ? t('youWonMatch') : t('aiWonMatch')}
        coinsEarned={heartsMatchCoins(userWonMatch, targetScore)}
        accentColors={heartsSkin.gradient}
        stats={[
          { label: t('you'), value: String(game.totalScores[0]) },
          { label: t('bestScore'), value: String(minScore) },
        ]}
        onPlayAgain={handlePlayAgain}
        onBackToHub={handleBackToHub}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.games.hearts.table },
  rowReverse: { flexDirection: 'row-reverse' },

  modeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 8,
    marginBottom: 8,
    flexWrap: 'wrap',
  },
  modePill: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    ...SHADOWS.soft,
  },
  modeText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  modeTextActive: { color: '#FFFFFF', fontWeight: '800' },
  brokenPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.games.hearts.dark,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  brokenText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },

  table: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  seatNorth: { alignItems: 'center' },
  middleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  seatBadge: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    minWidth: 74,
    borderWidth: 2,
    borderColor: 'transparent',
    ...SHADOWS.soft,
  },
  seatActive: {
    borderColor: COLORS.games.hearts.primary,
  },
  seatName: { fontSize: 12, fontWeight: '800', color: COLORS.text },
  seatScore: { fontSize: 11, fontWeight: '700', color: COLORS.textSecondary, marginTop: 2 },

  trickCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 200,
  },
  trickNorthSlot: { height: 72, justifyContent: 'center' },
  trickMidSlots: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: 140,
    height: 72,
    alignItems: 'center',
  },
  trickSideSlot: { width: 54, alignItems: 'center' },
  trickSouthSlot: { height: 72, justifyContent: 'center' },

  statusBanner: {
    alignSelf: 'center',
    backgroundColor: COLORS.surface,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    ...SHADOWS.soft,
  },
  statusBannerText: { fontSize: 13, fontWeight: '800', color: COLORS.text },

  handDock: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    paddingTop: 12,
    paddingBottom: 14,
    ...SHADOWS.card,
  },
  handHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  youScoreBadge: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  youName: { fontSize: 15, fontWeight: '900', color: COLORS.games.hearts.primary },
  youScore: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  passBtn: {
    backgroundColor: COLORS.games.hearts.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
  },
  passBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  hintBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.goldLight,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  hintBtnText: { fontSize: 12, fontWeight: '800', color: COLORS.goldDark },

  handScroll: {
    paddingLeft: 14,
    paddingRight: 20,
    paddingTop: 10,
    paddingBottom: 6,
    alignItems: 'center',
  },
  handCardWrap: {
    marginRight: -6,
  },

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
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: 22,
    gap: 14,
    ...SHADOWS.card,
  },
  modalTitle: { fontSize: 22, fontWeight: '900', color: COLORS.text, textAlign: 'center' },
  moonBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.goldLight,
    padding: 10,
    borderRadius: RADIUS.md,
  },
  moonText: { fontSize: 13, fontWeight: '800', color: COLORS.goldDark },
  scoreTable: { gap: 8 },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bg,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
  },
  scorePlayer: { flex: 1, fontSize: 15, fontWeight: '800', color: COLORS.text },
  scoreDelta: { width: 52, textAlign: 'center', fontSize: 14, fontWeight: '700', color: COLORS.games.hearts.primary },
  scoreTotal: { width: 52, textAlign: 'right', fontSize: 16, fontWeight: '900', color: COLORS.text },
  nextRoundBtn: {
    backgroundColor: COLORS.games.hearts.primary,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  nextRoundText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
