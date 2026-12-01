import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  LayoutChangeEvent,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useLanguage } from '../context/LanguageContext';
import { usePlayer } from '../context/PlayerContext';
import { useAds } from '../context/AdContext';
import { GameHeader } from './GameHeader';
import { GameBackground } from './GameBackground';
import { VictoryModal } from './VictoryModal';
import { DopamineBurst, DopamineEvent } from './DopamineBurst';
import { ExtraGameId, getExtraGame } from '../games/registry';
import { useArcadeSkin } from '../hooks/useArcadeSkin';
import { DemoScript, useGameDemo } from './GameDemo';
import { useLocalText } from '../hooks/useLocalText';
import type { ArcadeSkin } from '../data/extraSkins';
import { RADIUS, SHADOWS } from '../theme';

/**
 * Shared frame for every extra game.
 *
 * What the shell owns, so games stay consistent:
 * - Header (back + new game), themed background, equipped skin.
 * - Layout in both orientations: portrait stacks HUD / board / controls;
 *   landscape puts the board left and HUD + controls in a side column.
 *   The board gets the exact pixel area it may use (`area`), so games scale
 *   to any screen without overflowing.
 * - Stats: game start on every new round, win/loss recording, quest progress.
 * - Ads (Google Play policy): interstitials only at a natural break, after a
 *   round has ended and the player chose to continue or leave, and always
 *   through the session pacing caps. Nothing is shown at launch, during play,
 *   or when leaving a round that is still in progress. No banners in games, so
 *   no ad sits next to game controls. The only rewarded ad is the opt-in
 *   "2x coins" on the win screen.
 * - No hints, no revives, no paid shortcuts: results are earned in play.
 */

export interface ArcadeResult {
  outcome: 'win' | 'loss';
  /** Optional heading override, e.g. "Out of moves". */
  title?: string;
  subtitle?: string;
  timeSec?: number;
  score?: number;
  stats: { label: string; value: string }[];
}

export interface ArcadeArea {
  width: number;
  height: number;
  isLandscape: boolean;
  skin: ArcadeSkin;
  /** Shows a short celebration badge over the board. */
  celebrate: (label: string, color?: string) => void;
}

interface ArcadeShellProps {
  game: ExtraGameId;
  /** Increment whenever a new round starts (counts as a game played). */
  roundKey: number;
  onNewGame: () => void;
  /** Set once the round ends. Cleared by starting a new round. */
  result: ArcadeResult | null;
  /** Small status chips (time, score, moves). */
  hud?: React.ReactNode;
  /** Game buttons: below the board in portrait, in the side column in landscape. */
  controls?: React.ReactNode;
  children: (area: ArcadeArea) => React.ReactNode;
  /**
   * Optional "watch a demo" walkthrough: returns the script to play (see
   * GameDemo). Rounds started or finished during a demo never count.
   */
  demo?: () => DemoScript | null;
}

export function ArcadeShell({
  game,
  roundKey,
  onNewGame,
  result,
  hud,
  controls,
  children,
  demo: buildDemo,
}: ArcadeShellProps) {
  const router = useRouter();
  const { language, isRTL } = useLanguage();
  const L = useLocalText();
  const skin = useArcadeSkin(game);
  const meta = getExtraGame(game);
  const { recordGameStart, recordGameWin, triggerHaptic } = usePlayer();
  const { recordGameCompleted, maybeShowInterstitial } = useAds();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;

  const [area, setArea] = useState<{ width: number; height: number } | null>(null);
  const [dopamine, setDopamine] = useState<DopamineEvent | null>(null);
  const [entrance] = useState(() => new Animated.Value(0));
  const recordedRoundRef = useRef<number | null>(null);
  // Every round key ever shown; a key is counted as "played" only once and
  // never when it first appeared during a demo.
  const seenRoundsRef = useRef(new Set<number>());
  const demo = useGameDemo(buildDemo, skin.accent);
  const demoRunning = demo.running;

  // Count a game played for every new round
  useEffect(() => {
    if (seenRoundsRef.current.has(roundKey)) return;
    seenRoundsRef.current.add(roundKey);
    if (!demoRunning) recordGameStart(game);
    entrance.setValue(0);
    Animated.spring(entrance, {
      toValue: 1,
      friction: 8,
      tension: 70,
      useNativeDriver: true,
    }).start();
  }, [demoRunning, entrance, game, recordGameStart, roundKey]);

  // Record the round result once
  useEffect(() => {
    // A demo's result is never recorded, and must not mark the player's own
    // round (same key) as already recorded either.
    if (!result || demoRunning || recordedRoundRef.current === roundKey) return;
    recordedRoundRef.current = roundKey;
    if (result.outcome === 'win') {
      triggerHaptic('success');
      recordGameWin(game, {
        timeSec: result.timeSec,
        score: result.score,
        coins: meta.winCoins,
        xp: meta.winXp,
      });
    } else {
      triggerHaptic('error');
    }
    recordGameCompleted();
  }, [demoRunning, game, meta.winCoins, meta.winXp, recordGameCompleted, recordGameWin, result, roundKey, triggerHaptic]);

  const celebrate = useCallback(
    (label: string, color?: string) => {
      setDopamine((prev) => ({ id: (prev?.id ?? 0) + 1, label, color: color ?? skin.accent }));
    },
    [skin.accent]
  );

  const onBodyLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    if (!area || Math.abs(area.width - w) > 1 || Math.abs(area.height - h) > 1) {
      setArea({ width: Math.floor(w), height: Math.floor(h) });
    }
  };

  // Natural break: the round is over and the player chose what to do next.
  const handlePlayAgain = async () => {
    await maybeShowInterstitial('game_complete', `${meta.nameEn}: next round`);
    onNewGame();
  };
  const handleBackAfterRound = async () => {
    await maybeShowInterstitial('game_switch', 'Return to Hub');
    router.back();
  };

  const name = language === 'ar' ? meta.nameAr : meta.nameEn;
  const textColor = skin.text;

  const board = (
    <View style={styles.boardArea} onLayout={onBodyLayout}>
      {area && (
        <Animated.View
          style={[
            styles.boardInner,
            {
              opacity: entrance,
              transform: [
                { scale: entrance.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) },
              ],
            },
          ]}
        >
          {children({ width: area.width, height: area.height, isLandscape, skin, celebrate })}
        </Animated.View>
      )}
    </View>
  );

  const hudRow = hud ? (
    <View style={[styles.hudRow, isRTL && styles.rowReverse, isLandscape && styles.hudRowSide]}>
      {hud}
    </View>
  ) : null;

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: skin.bg }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <GameBackground game={game} accent={skin.accent} detail={skin.accentDark} baseColor={skin.bg} />
      <GameHeader
        title={name}
        accentColor={skin.accent}
        darkText={skin.isDark}
        showHints={false}
        onNewGame={demoRunning ? undefined : onNewGame}
        tutorialGame={game}
        onDemo={buildDemo && !demoRunning ? demo.start : undefined}
      />

      {isLandscape ? (
        <View style={[styles.landscapeBody, isRTL && styles.rowReverse]}>
          {board}
          {(hudRow || controls) && (
            <ScrollView
              style={styles.sideCol}
              contentContainerStyle={styles.sideContent}
              showsVerticalScrollIndicator={false}
            >
              {hudRow}
              {controls}
            </ScrollView>
          )}
        </View>
      ) : (
        <View style={styles.portraitBody}>
          {hudRow}
          {board}
          {controls && <View style={styles.controlsPortrait}>{controls}</View>}
        </View>
      )}

      <DopamineBurst event={dopamine} />

      {demo.overlay}

      <VictoryModal
        visible={result?.outcome === 'win' && !demoRunning}
        title={result?.title ?? L('You win!', 'لقد فزت!')}
        subtitle={result?.subtitle}
        coinsEarned={meta.winCoins}
        accentColors={skin.gradient}
        stats={result?.stats ?? []}
        onPlayAgain={handlePlayAgain}
        onBackToHub={handleBackAfterRound}
      />

      <Modal visible={result?.outcome === 'loss' && !demoRunning} transparent animationType="fade" statusBarTranslucent>
        <View style={styles.backdrop}>
          <View style={[styles.lossCard, { backgroundColor: skin.surface, borderColor: skin.border }]}>
            <View style={[styles.lossIcon, { backgroundColor: skin.surfaceAlt }]}>
              <Ionicons name="refresh-circle" size={40} color={skin.accent} />
            </View>
            <Text style={[styles.lossTitle, { color: textColor }]}>
              {result?.title ?? L('Round over', 'انتهت الجولة')}
            </Text>
            {!!result?.subtitle && (
              <Text style={[styles.lossSub, { color: skin.textMuted }]}>{result.subtitle}</Text>
            )}
            {!!result?.stats.length && (
              <View style={styles.lossStats}>
                {result.stats.map((s) => (
                  <View key={s.label} style={[styles.lossStat, { backgroundColor: skin.surfaceAlt }]}>
                    <Text style={[styles.lossStatValue, { color: textColor }]}>{s.value}</Text>
                    <Text style={[styles.lossStatLabel, { color: skin.textMuted }]}>{s.label}</Text>
                  </View>
                ))}
              </View>
            )}
            <Pressable
              onPress={handlePlayAgain}
              style={({ pressed }) => [
                styles.lossPrimary,
                { backgroundColor: skin.accent },
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={styles.lossPrimaryText}>{L('Play again', 'العب مجدداً')}</Text>
            </Pressable>
            <Pressable onPress={handleBackAfterRound} style={styles.lossSecondary}>
              <Text style={[styles.lossSecondaryText, { color: skin.textMuted }]}>
                {L('Back to games', 'العودة للألعاب')}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

/* ---------------------------------- Pieces ---------------------------------- */

export function HudChip({
  skin,
  icon,
  label,
  value,
  highlight = false,
}: {
  skin: ArcadeSkin;
  icon?: keyof typeof Ionicons.glyphMap;
  label?: string;
  value: string | number;
  highlight?: boolean;
}) {
  return (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: highlight ? skin.accent : skin.surface,
          borderColor: highlight ? skin.accent : skin.border,
        },
      ]}
    >
      {icon && <Ionicons name={icon} size={14} color={highlight ? '#FFFFFF' : skin.accent} />}
      {label ? (
        <Text style={[styles.chipLabel, { color: highlight ? '#FFFFFF' : skin.textMuted }]}>
          {label}
        </Text>
      ) : null}
      <Text style={[styles.chipValue, { color: highlight ? '#FFFFFF' : skin.text }]}>{value}</Text>
    </View>
  );
}

export function ArcadeButton({
  skin,
  label,
  icon,
  onPress,
  disabled = false,
  variant = 'primary',
  active = false,
}: {
  skin: ArcadeSkin;
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary';
  active?: boolean;
}) {
  const primary = variant === 'primary' || active;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: primary ? skin.accent : skin.surface,
          borderColor: primary ? skin.accent : skin.border,
          opacity: disabled ? 0.4 : 1,
        },
        pressed && !disabled && { transform: [{ scale: 0.96 }] },
      ]}
    >
      {icon && <Ionicons name={icon} size={17} color={primary ? '#FFFFFF' : skin.text} />}
      <Text style={[styles.buttonText, { color: primary ? '#FFFFFF' : skin.text }]}>{label}</Text>
    </Pressable>
  );
}

/** Seconds since the round started; pauses when `running` is false. */
export function useGameTimer(running: boolean, roundKey: number): number {
  const [seconds, setSeconds] = useState(0);
  const [lastRound, setLastRound] = useState(roundKey);
  if (lastRound !== roundKey) {
    setLastRound(roundKey);
    setSeconds(0);
  }
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [running, roundKey]);
  return seconds;
}

const styles = StyleSheet.create({
  safe: { flex: 1, overflow: 'hidden' },
  rowReverse: { flexDirection: 'row-reverse' },
  portraitBody: { flex: 1, paddingHorizontal: 10, paddingBottom: 8, gap: 8 },
  landscapeBody: { flex: 1, flexDirection: 'row', paddingHorizontal: 10, paddingBottom: 8, gap: 12 },
  boardArea: { flex: 1, alignSelf: 'stretch' },
  boardInner: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  sideCol: { width: 230, maxWidth: '36%', flexGrow: 0 },
  sideContent: { gap: 10, paddingVertical: 4, flexGrow: 1, justifyContent: 'center' },
  hudRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'center',
  },
  hudRowSide: { justifyContent: 'flex-start' },
  controlsPortrait: { gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  chipLabel: { fontSize: 11, fontWeight: '700' },
  chipValue: { fontSize: 13, fontWeight: '800' },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexGrow: 1,
    ...SHADOWS.soft,
  },
  buttonText: { fontSize: 14, fontWeight: '800' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  lossCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    gap: 10,
    ...SHADOWS.card,
  },
  lossIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lossTitle: { fontSize: 22, fontWeight: '900', textAlign: 'center' },
  lossSub: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
  lossStats: { flexDirection: 'row', gap: 8, marginVertical: 4 },
  lossStat: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: RADIUS.md,
  },
  lossStatValue: { fontSize: 18, fontWeight: '900' },
  lossStatLabel: { fontSize: 11, fontWeight: '700', marginTop: 2 },
  lossPrimary: {
    alignSelf: 'stretch',
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    marginTop: 4,
  },
  lossPrimaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '900' },
  lossSecondary: { paddingVertical: 8 },
  lossSecondaryText: { fontSize: 14, fontWeight: '700' },
});
