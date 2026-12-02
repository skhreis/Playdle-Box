import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ArcadeButton, ArcadeResult, ArcadeShell, HudChip, useGameTimer } from '../../components/ArcadeShell';
import { formatTime } from '../../components/GameHeader';
import { useArcadeSkin } from '../../hooks/useArcadeSkin';
import { useLocalText } from '../../hooks/useLocalText';
import { useLanguage } from '../../context/LanguageContext';
import { usePlayer } from '../../context/PlayerContext';
import type { ArcadeSkin } from '../../data/extraSkins';
import { SHADOWS } from '../../theme';
import { LightPuzzle, allOff, generateLights, toggleAt } from './engine';

const SIZES = [4, 5, 6] as const;

/* ----------------------------------- Cell ----------------------------------- */

interface CellProps {
  idx: number;
  size: number;
  on: boolean;
  skin: ArcadeSkin;
  onPress: (idx: number) => void;
}

const LightCell = memo(function LightCell({ idx, size, on, skin, onPress }: CellProps) {
  const [glow] = useState(() => new Animated.Value(on ? 1 : 0));
  const [scale] = useState(() => new Animated.Value(1));
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    Animated.parallel([
      Animated.timing(glow, { toValue: on ? 1 : 0, duration: on ? 220 : 180, useNativeDriver: true }),
      Animated.sequence([
        Animated.timing(scale, { toValue: on ? 1.1 : 0.92, duration: 90, useNativeDriver: true }),
        Animated.spring(scale, { toValue: 1, friction: 4, tension: 170, useNativeDriver: true }),
      ]),
    ]).start();
  }, [glow, on, scale]);

  const gap = Math.max(3, Math.round(size * 0.07));
  const inner = size - gap * 2;
  const radius = Math.round(inner * 0.24);
  const halo = Math.round(inner * 0.14);

  return (
    <Pressable onPress={() => onPress(idx)} style={{ width: size, height: size, padding: gap }}>
      <Animated.View style={{ flex: 1, transform: [{ scale }] }}>
        {/* Halo */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.halo,
            {
              top: -halo,
              left: -halo,
              right: -halo,
              bottom: -halo,
              borderRadius: radius + halo,
              backgroundColor: skin.accent,
              shadowColor: skin.accent,
              opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0, 0.32] }),
            },
          ]}
        />
        {/* Unlit body */}
        <View
          style={[
            styles.body,
            {
              borderRadius: radius,
              backgroundColor: skin.surfaceAlt,
              borderColor: skin.border,
              borderBottomWidth: Math.max(2, Math.round(inner * 0.07)),
              borderBottomColor: 'rgba(0,0,0,0.25)',
            },
          ]}
        />
        {/* Lit body */}
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { opacity: glow, borderRadius: radius, overflow: 'hidden' }]}
        >
          <LinearGradient
            colors={[skin.gradient[0], skin.accent]}
            start={{ x: 0.2, y: 0 }}
            end={{ x: 0.8, y: 1 }}
            style={[
              StyleSheet.absoluteFill,
              {
                borderRadius: radius,
                borderBottomWidth: Math.max(2, Math.round(inner * 0.07)),
                borderBottomColor: skin.accentDark,
              },
            ]}
          />
          <View
            style={[
              styles.shine,
              {
                top: inner * 0.1,
                left: inner * 0.14,
                width: inner * 0.34,
                height: inner * 0.14,
                borderRadius: inner,
              },
            ]}
          />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
});

/* ---------------------------------- Board ---------------------------------- */

interface BoardProps {
  lights: boolean[];
  size: number;
  width: number;
  height: number;
  skin: ArcadeSkin;
  onPress: (idx: number) => void;
}

const LightBoard = memo(function LightBoard({ lights, size, width, height, skin, onPress }: BoardProps) {
  const pad = 10;
  const cell = Math.max(30, Math.min(96, Math.floor((Math.min(width, height) - pad * 2) / size)));
  return (
    <View
      style={[
        styles.board,
        {
          padding: pad,
          backgroundColor: skin.surface,
          borderColor: skin.border,
        },
      ]}
    >
      <View style={[styles.grid, { width: cell * size }]}>
        {lights.map((on, i) => (
          <LightCell key={i} idx={i} size={cell} on={on} skin={skin} onPress={onPress} />
        ))}
      </View>
    </View>
  );
});

/* ---------------------------------- Screen ---------------------------------- */

export default function LightSwitchScreen() {
  const skin = useArcadeSkin('light_switch');
  const L = useLocalText();
  const { isRTL } = useLanguage();
  const { triggerHaptic } = usePlayer();

  const [puzzle, setPuzzle] = useState<LightPuzzle>(() => generateLights(5));
  const [lights, setLights] = useState<boolean[]>(() => puzzle.lights);
  const [moves, setMoves] = useState(0);
  const [solved, setSolved] = useState(false);
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const seconds = useGameTimer(result === null && !solved, roundKey);

  const state = useRef({ lights, moves, solved, puzzle, seconds });
  useEffect(() => {
    state.current = { lights, moves, solved, puzzle, seconds };
  });
  const celebrateRef = useRef<(label: string, color?: string) => void>(() => {});
  const winTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (winTimer.current) clearTimeout(winTimer.current);
    },
    []
  );

  const startRound = useCallback((n: number) => {
    if (winTimer.current) clearTimeout(winTimer.current);
    const p = generateLights(n);
    state.current = { ...state.current, lights: p.lights, moves: 0, solved: false, puzzle: p };
    setPuzzle(p);
    setLights(p.lights);
    setMoves(0);
    setSolved(false);
    setResult(null);
    setRoundKey((k) => k + 1);
  }, []);

  const newGame = () => startRound(puzzle.size);

  const onPress = useCallback(
    (idx: number) => {
      const s = state.current;
      if (s.solved) return;
      const next = toggleAt(s.lights, s.puzzle.size, idx);
      const m = s.moves + 1;
      state.current = { ...s, lights: next, moves: m };
      setLights(next);
      setMoves(m);
      triggerHaptic('light');
      if (!allOff(next)) return;
      state.current.solved = true;
      setSolved(true);
      const par = s.puzzle.par;
      const time = s.seconds;
      celebrateRef.current(
        m < par ? L('Under par!', 'أقل من المعدل!') : m === par ? L('On par!', 'على المعدل!') : L('Lights out!', 'انطفأت الأضواء!')
      );
      winTimer.current = setTimeout(() => {
        setResult({
          outcome: 'win',
          timeSec: time,
          score: Math.max(10, 100 - Math.max(0, m - par) * 5),
          stats: [
            { label: L('Moves', 'الحركات'), value: String(m) },
            { label: L('Par', 'المعدل'), value: String(par) },
            { label: L('Time', 'الوقت'), value: formatTime(time) },
          ],
        });
      }, 900);
    },
    [L, triggerHaptic]
  );

  const litCount = lights.filter(Boolean).length;
  const rowStyle = [styles.row, isRTL && styles.rowReverse];

  return (
    <ArcadeShell
      game="light_switch"
      roundKey={roundKey}
      onNewGame={newGame}
      result={result}
      hud={
        <>
          <HudChip skin={skin} icon="footsteps-outline" label={L('Moves', 'الحركات')} value={moves} />
          <HudChip skin={skin} icon="flag-outline" label={L('Par', 'المعدل')} value={puzzle.par} highlight />
          <HudChip skin={skin} icon="bulb-outline" value={litCount} />
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
        </>
      }
      controls={
        <>
          <View style={rowStyle}>
            {SIZES.map((n) => (
              <ArcadeButton
                key={n}
                skin={skin}
                label={`${n}×${n}`}
                variant="secondary"
                active={puzzle.size === n}
                onPress={() => startRound(n)}
              />
            ))}
          </View>
          <Text style={[styles.tip, { color: skin.textMuted }]}>
            {L(
              'Tapping a light flips it and its four neighbours. Turn them all off.',
              'لمس ضوء يقلبه مع جيرانه الأربعة. أطفئ كل الأضواء.'
            )}
          </Text>
        </>
      }
    >
      {({ width, height, celebrate }) => {
        celebrateRef.current = celebrate;
        return (
          <LightBoard
            key={roundKey}
            lights={lights}
            size={puzzle.size}
            width={width}
            height={height}
            skin={skin}
            onPress={onPress}
          />
        );
      }}
    </ArcadeShell>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  rowReverse: { flexDirection: 'row-reverse' },
  tip: { fontSize: 11, fontWeight: '600', textAlign: 'center' },
  board: { borderRadius: 24, borderWidth: 1, ...SHADOWS.card },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  halo: {
    position: 'absolute',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 12,
  },
  body: { flex: 1, borderWidth: 1 },
  shine: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.55)' },
});
