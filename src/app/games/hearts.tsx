import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  Modal,
  Platform,
  Pressable,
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
import { CardData, PlayingCard } from '../../components/PlayingCard';
import { DragArena, DropZone, useCardDrag, ViewRef } from '../../components/CardDrag';
import { SlideCard } from '../../games/spades/SlideCard';
import { VictoryModal } from '../../components/VictoryModal';
import { NeedHintsModal } from '../../components/NeedHintsModal';
import { DopamineBurst, DopamineEvent } from '../../components/DopamineBurst';
import { useGameSetting } from '../../hooks/useGameSetting';
import { useLocalText } from '../../hooks/useLocalText';
import {
  chooseSmartCard,
  Difficulty,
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

const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];

function heartsMatchCoins(won: boolean, targetScore: 50 | 100): number {
  if (!won) return 15;
  return targetScore === 100 ? 85 : 55;
}

/** Space above the hand so a selected (to pass) card can lift. */
const HAND_PAD_TOP = 10;

/**
 * A card on the trick. Played by tap it pops in; dropped by a drag it is
 * already in place, so it only eases from the carried size to its own.
 */
function TrickCard({ card, w, h, fromW }: { card: CardData; w: number; h: number; fromW?: number }) {
  const [startW] = useState(fromW);
  const [scale] = useState(() => new Animated.Value(startW ? startW / w : 1));
  useEffect(() => {
    if (!startW) return;
    Animated.timing(scale, {
      toValue: 1,
      duration: 140,
      easing: Easing.out(Easing.quad),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [scale, startW]);
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <PlayingCard card={card} width={w} height={h} animateEntrance={!startW} />
    </Animated.View>
  );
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

  const L = useLocalText();
  const [targetScore, setTargetScore] = useState<50 | 100>(50);
  const [difficulty, setDifficulty] = useGameSetting<Difficulty>('hearts.difficulty', 'medium', DIFFICULTIES);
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
        const chosen = chooseSmartCard(game, game.currentPlayer, difficulty);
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
  }, [difficulty, game, heartsSkin.accent, t, triggerHaptic]);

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

  const myTurn = game.phase === 'playing' && game.currentPlayer === 0;

  const playMyCard = (cardId: string) => {
    triggerHaptic('light');
    setHintCardId(null);
    setGame((prev) => playCard(prev, 0, cardId));
  };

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

    if (myTurn && legalIds.has(cardId)) playMyCard(cardId);
  };

  // Drag a legal card into the trick centre to play it (like Solitaire).
  const drag = useCardDrag<string, 'trick'>({
    enabled: myTurn,
    canDrop: (p) => myTurn && legalIds.has(p.source),
    onDrop: (p) => playMyCard(p.source),
    renderCard: (card, w, h) => <PlayingCard card={card} width={w} height={h} />,
  });

  const handleCardPressIn = (cardId: string, view: ViewRef) => {
    if (!myTurn) return; // any card lifts; an illegal one glides back (like Solitaire)
    const card = game.hands[0].find((c) => c.id === cardId);
    if (card) drag.arm({ source: cardId, cards: [card] }, view);
  };

  // Hand row width and the centre of your trick slot (relative to the trick box).
  const [handRowW, setHandRowW] = useState(0);
  const [mySlot, setMySlot] = useState<{ x: number; y: number } | null>(null);
  const onHandRowLayout = (e: LayoutChangeEvent) => setHandRowW(e.nativeEvent.layout.width);
  const onMySlotLayout = (e: LayoutChangeEvent) => {
    const { x, y, width: w, height: h } = e.nativeEvent.layout;
    setMySlot({ x: x + w / 2, y: y + h / 2 });
  };

  const handleConfirmPass = () => {
    if (selectedPassIds.length !== 3) return;
    triggerHaptic('medium');
    setGame((prev) => executePass(prev, selectedPassIds, ['medium', difficulty, difficulty, difficulty]));
    setSelectedPassIds([]);
  };

  const handleHint = () => {
    if (game.phase !== 'playing' || game.currentPlayer !== 0) return;
    if (!consumeHint()) {
      setNeedHintsOpen(true);
      return;
    }
    // Hints use the strongest play
    const best = chooseSmartCard(game, 0, 'hard');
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

  // Hand fan: overlap the cards so the whole hand fits the dock (no scrolling).
  const handCount = game.hands[0].length;
  const handAvail = Math.max(handCardW, handRowW - 28);
  const handStep =
    handCount > 1 ? Math.min(handCardW - 6, (handAvail - handCardW) / (handCount - 1)) : 0;
  const handStart = (handRowW - (handCardW + handStep * Math.max(0, handCount - 1))) / 2;

  const renderTrickCard = (c: CardData) => (
    <TrickCard
      key={c.id}
      card={c}
      w={trickCardW}
      h={trickCardH}
      fromW={drag.landedIds.has(c.id) ? handCardW : undefined}
    />
  );

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: heartsSkin.tableBg }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <GameBackground game="hearts" accent={heartsSkin.accent} detail={heartsSkin.accentDark} baseColor={heartsSkin.tableBg} />
      <GameHeader
        title={t('hearts')}
        tutorialGame="hearts"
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
      <View
        style={[
          styles.modeBar,
          isLandscape && { marginBottom: 2 },
          isRTL && styles.rowReverse,
        ]}
      >
        {DIFFICULTIES.map((d) => (
          <Pressable
            key={d}
            accessibilityRole="button"
            accessibilityState={{ selected: difficulty === d }}
            onPress={() => {
              if (d === difficulty) return;
              setDifficulty(d);
              startNewMatch(targetScore);
            }}
            style={[styles.modePill, difficulty === d && { backgroundColor: heartsSkin.accent }]}
          >
            <Text style={[styles.modeText, difficulty === d && styles.modeTextActive]}>
              {d === 'easy' ? L('Easy', 'سهل') : d === 'medium' ? L('Medium', 'متوسط') : L('Hard', 'صعب')}
            </Text>
          </Pressable>
        ))}
      </View>

      <DragArena drag={drag} style={styles.arena}>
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

            {/* Center 4-card Trick Box: drop a card here to play it */}
            <DropZone
              drag={drag}
              id="trick"
              target="trick"
              land={
                mySlot
                  ? { x: mySlot.x - handCardW / 2, y: mySlot.y - handCardH / 2 }
                  : { x: 0, y: 0 }
              }
              highlightColor={heartsSkin.accent}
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
                      onLayout={seat === 0 ? onMySlotLayout : undefined}
                      style={{
                        width: trickCardW + 4,
                        height: trickCardH + 4,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {c && renderTrickCard(c)}
                    </View>
                  );
                })
              ) : (
                <>
                  <View style={styles.trickNorthSlot}>
                    {trickBySeat(2) && renderTrickCard(trickBySeat(2)!)}
                  </View>

                  <View style={styles.trickMidSlots}>
                    <View style={styles.trickSideSlot}>
                      {trickBySeat(1) && renderTrickCard(trickBySeat(1)!)}
                    </View>
                    <View style={styles.trickSideSlot}>
                      {trickBySeat(3) && renderTrickCard(trickBySeat(3)!)}
                    </View>
                  </View>

                  <View style={styles.trickSouthSlot} onLayout={onMySlotLayout}>
                    {trickBySeat(0) && renderTrickCard(trickBySeat(0)!)}
                  </View>
                </>
              )}
            </DropZone>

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

          {/* Fanned hand: overlaps to fit the width, closes gaps smoothly */}
          <View
            style={[styles.handRow, { height: handCardH + HAND_PAD_TOP + 6 }]}
            onLayout={onHandRowLayout}
          >
            {handRowW > 0 &&
              game.hands[0].map((card, idx) => {
                const isPassSelected =
                  game.phase === 'passing' && selectedPassIds.includes(card.id);
                const isPlayable =
                  game.phase === 'passing' || (myTurn && legalIds.has(card.id));
                return (
                  <SlideCard
                    key={card.id}
                    card={card}
                    x={handStart + idx * handStep}
                    y={HAND_PAD_TOP - (isPassSelected ? 8 : 0)}
                    w={handCardW}
                    h={handCardH}
                    z={idx + 1}
                    animateEntrance
                    selected={isPassSelected}
                    highlighted={hintCardId === card.id}
                    disabled={!isPlayable}
                    ringColor={COLORS.primary}
                    cardBack={heartsSkin.cardBack}
                    cardBackArt={heartsSkin.cardBackArt}
                    onPress={handleCardPress}
                    onPressIn={myTurn ? handleCardPressIn : undefined}
                    hidden={drag.draggingIds.has(card.id)}
                  />
                );
              })}
          </View>
        </View>
      </DragArena>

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

  arena: { flex: 1 },
  handRow: { alignSelf: 'stretch' },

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
