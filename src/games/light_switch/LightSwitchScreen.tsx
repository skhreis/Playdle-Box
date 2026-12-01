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
import { LightPuzzle, affected, allOff, generateLights, toggleAt } from './engine';
import { DemoScript, DemoStep, useViewRegistry, ViewRegistry } from '../../components/GameDemo';
import type { Rect, ViewHandle } from '../../components/CardDrag';
import { lightsDemoPuzzle, planLightsDemo } from './demo';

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

/** Window rectangle around some cells of the grid tagged 'grid'. */
async function cellsRect(registry: ViewRegistry, cells: number[], size: number): Promise<Rect | null> {
  const g = await registry.rect('grid');
  if (!g) return null;
  const s = g.width / size;
  const rows = cells.map((i) => Math.floor(i / size));
  const cols = cells.map((i) => i % size);
  const r0 = Math.min(...rows);
  const c0 = Math.min(...cols);
  return {
    x: g.x + c0 * s,
    y: g.y + r0 * s,
    width: (Math.max(...cols) - c0 + 1) * s,
    height: (Math.max(...rows) - r0 + 1) * s,
  };
}

/* ---------------------------------- Board ---------------------------------- */

interface BoardProps {
  register: (el: ViewHandle | null) => void;
  lights: boolean[];
  size: number;
  width: number;
  height: number;
  skin: ArcadeSkin;
  onPress: (idx: number) => void;
}

const LightBoard = memo(function LightBoard({ register, lights, size, width, height, skin, onPress }: BoardProps) {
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
      <View ref={register} collapsable={false} style={[styles.grid, { width: cell * size }]}>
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
  const [demoActive, setDemoActive] = useState(false);
  const seconds = useGameTimer(result === null && !solved && !demoActive, roundKey);
  const registry = useViewRegistry();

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

  // "Watch a demo": a fixed 4x4 puzzle (par 4). Three taps of a shortest
  // solution play by themselves; the last one is left to the player.
  const buildDemo = useCallback((): DemoScript | null => {
    const p = lightsDemoPuzzle();
    const taps = planLightsDemo(p);
    if (taps.length === 0) return null;
    const saved = { ...state.current, result };
    const captions = [
      {
        titleEn: 'Tap a light',
        titleAr: 'المس ضوءاً',
        textEn: 'A tap flips that light and its four neighbours: above, below, left and right. Lit ones go dark, dark ones light up.',
        textAr: 'اللمسة تقلب الضوء مع جيرانه الأربعة: فوقه وتحته ويمينه ويساره. المضاء ينطفئ والمطفأ يضيء.',
      },
      {
        titleEn: 'Plan each tap',
        titleAr: 'خطّط لكل لمسة',
        textEn: 'Pick taps that turn off more lights than they turn on. Watch the whole plus shape, not only the centre.',
        textAr: 'اختر لمسات تطفئ أضواء أكثر مما تضيء. راقب شكل الصليب كله، لا الوسط فقط.',
      },
      {
        titleEn: 'Aim for par',
        titleAr: 'استهدف المعدل',
        textEn: `Par is the fewest taps that solve the board. This one has par ${p.par}, so finishing in ${p.par} taps is perfect.`,
        textAr: `المعدل هو أقل عدد من اللمسات يحلّ اللوحة. معدل هذه اللوحة ${p.par}، فإنهاؤها في ${p.par} لمسات أداء مثالي.`,
      },
    ];
    const moveSteps: DemoStep[] = taps.map((idx, i) => ({
      ...captions[Math.min(i, captions.length - 1)],
      focus: () => cellsRect(registry, affected(p.size, idx), p.size),
      run: () => {
        if (state.current.puzzle === p && !state.current.solved) onPress(idx);
      },
    }));

    return {
      setup: () => {
        setDemoActive(true);
        state.current = { ...state.current, lights: p.lights, moves: 0, solved: false, puzzle: p };
        setPuzzle(p);
        setLights(p.lights);
        setMoves(0);
        setSolved(false);
        setResult(null);
      },
      teardown: () => {
        state.current = { ...state.current, lights: saved.lights, moves: saved.moves, solved: saved.solved, puzzle: saved.puzzle };
        setPuzzle(saved.puzzle);
        setLights(saved.lights);
        setMoves(saved.moves);
        setSolved(saved.solved);
        setResult(saved.result);
        setDemoActive(false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: 'Turn every light off to win. Try to do it in as few taps as the par shows.',
          textAr: 'أطفئ كل الأضواء لتفوز. وحاول أن تنجح بعدد لمسات لا يتجاوز المعدل.',
          focus: () => registry.rect('grid'),
          readMs: 3200,
        },
        ...moveSteps,
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'One tap is left here. Tapping the same light twice cancels out, so no light ever needs more than one tap.',
          textAr: 'بقيت لمسة واحدة هنا. لمس الضوء نفسه مرتين يلغي أثره، فلا يحتاج أي ضوء أكثر من لمسة.',
          focus: () => registry.rect('grid'),
        },
      ],
    };
  }, [onPress, registry, result]);

  const litCount = lights.filter(Boolean).length;
  const rowStyle = [styles.row, isRTL && styles.rowReverse];

  return (
    <ArcadeShell
      game="light_switch"
      demo={buildDemo}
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
            key={`${roundKey}-${demoActive ? 'demo' : 'game'}`}
            register={registry.tag('grid')}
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
