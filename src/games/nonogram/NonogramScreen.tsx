import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ArcadeButton, ArcadeResult, ArcadeShell, HudChip, useGameTimer } from '../../components/ArcadeShell';
import { formatTime } from '../../components/GameHeader';
import { useArcadeSkin } from '../../hooks/useArcadeSkin';
import { useLocalText } from '../../hooks/useLocalText';
import { useLanguage } from '../../context/LanguageContext';
import { usePlayer } from '../../context/PlayerContext';
import type { ArcadeSkin } from '../../data/extraSkins';
import { SHADOWS } from '../../theme';
import { DemoScript, DemoStep, useViewRegistry, ViewRegistry } from '../../components/GameDemo';
import { NonoPuzzle, generateNonogram, isSolved, lineClue, sameClue } from './engine';
import { clueOf, lineCells, NONO_DEMO_SIZE, nonoDemoDeal, planNonoDemo } from './demo';

/** 0 empty, 1 filled, 2 crossed. */
type Mark = 0 | 1 | 2;
type Mode = 'fill' | 'cross';

const SIZES = [5, 10, 15] as const;
const CLUE_UNIT = 0.62;
const CASCADE_MS = 32;

/* ----------------------------------- Cell ----------------------------------- */

interface CellProps {
  idx: number;
  size: number;
  mark: Mark;
  won: boolean;
  winDelay: number;
  skin: ArcadeSkin;
  onPress: (idx: number) => void;
  onLongPress: (idx: number) => void;
  /** Callback ref for demo spotlights. */
  register: ReturnType<ViewRegistry['tag']>;
}

const NonoCell = memo(function NonoCell({
  idx,
  size,
  mark,
  won,
  winDelay,
  skin,
  onPress,
  onLongPress,
  register,
}: CellProps) {
  const [fill] = useState(() => new Animated.Value(mark === 1 ? 1 : 0));
  const [cross] = useState(() => new Animated.Value(mark === 2 ? 1 : 0));
  const [pop] = useState(() => new Animated.Value(1));
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    Animated.spring(fill, {
      toValue: mark === 1 ? 1 : 0,
      friction: 6,
      tension: 220,
      useNativeDriver: true,
    }).start();
    Animated.timing(cross, {
      toValue: mark === 2 ? 1 : 0,
      duration: 120,
      useNativeDriver: true,
    }).start();
  }, [cross, fill, mark]);

  useEffect(() => {
    if (!won) return;
    Animated.timing(cross, { toValue: 0, duration: 200, useNativeDriver: true }).start();
    if (mark !== 1) return;
    Animated.sequence([
      Animated.delay(winDelay),
      Animated.timing(pop, { toValue: 1.22, duration: 130, useNativeDriver: true }),
      Animated.spring(pop, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }),
    ]).start();
  }, [cross, mark, pop, won, winDelay]);

  const inner = size - 2;
  const radius = Math.max(2, Math.round(inner * 0.18));
  return (
    <Pressable
      ref={register}
      onPress={() => onPress(idx)}
      onLongPress={() => onLongPress(idx)}
      delayLongPress={320}
      style={{ width: size, height: size, padding: 1 }}
    >
      <View style={[styles.cellBase, { borderRadius: radius, backgroundColor: skin.surface }]}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              borderRadius: radius,
              backgroundColor: skin.pieceA,
              borderBottomWidth: Math.max(1, Math.round(inner * 0.08)),
              borderBottomColor: 'rgba(0,0,0,0.22)',
              opacity: fill,
              transform: [
                { scale: Animated.multiply(fill.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }), pop) },
              ],
            },
          ]}
        />
        <Animated.View
          style={{
            opacity: cross,
            transform: [{ scale: cross.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }],
          }}
        >
          <Ionicons name="close" size={Math.round(inner * 0.8)} color={skin.textMuted} />
        </Animated.View>
      </View>
    </Pressable>
  );
});

/* ---------------------------------- Board ---------------------------------- */

interface BoardProps {
  puzzle: NonoPuzzle;
  marks: Mark[];
  won: boolean;
  width: number;
  height: number;
  skin: ArcadeSkin;
  onPress: (idx: number) => void;
  onLongPress: (idx: number) => void;
  registry: ViewRegistry;
}

const NonoBoard = memo(function NonoBoard({
  puzzle,
  marks,
  won,
  width,
  height,
  skin,
  onPress,
  onLongPress,
  registry,
}: BoardProps) {
  const { size, rowClues, colClues } = puzzle;
  const pad = 6;
  const maxRow = Math.max(1, ...rowClues.map((c) => c.length));
  const maxCol = Math.max(1, ...colClues.map((c) => c.length));
  const cell = Math.max(
    12,
    Math.min(
      54,
      Math.floor(
        Math.min(
          (width - pad * 2) / (size + maxRow * CLUE_UNIT),
          (height - pad * 2) / (size + maxCol * CLUE_UNIT)
        )
      )
    )
  );
  const slot = Math.floor(cell * CLUE_UNIT);
  const clueFont = Math.max(8, Math.min(18, Math.round(slot * 0.78)));
  const leftW = maxRow * slot + 4;
  const topH = maxCol * slot + 4;
  const gridPx = cell * size;

  const filled = useMemo(() => marks.map((m) => m === 1), [marks]);
  const rowDone = useMemo(
    () =>
      rowClues.map((clue, r) => sameClue(lineClue(filled.slice(r * size, r * size + size)), clue)),
    [filled, rowClues, size]
  );
  const colDone = useMemo(
    () =>
      colClues.map((clue, c) => {
        const col: boolean[] = [];
        for (let r = 0; r < size; r++) col.push(filled[r * size + c]);
        return sameClue(lineClue(col), clue);
      }),
    [colClues, filled, size]
  );

  const clueText = (n: number, done: boolean) => (
    <Text
      allowFontScaling={false}
      style={[
        styles.clue,
        { fontSize: clueFont, color: done ? skin.textMuted : skin.text, opacity: done ? 0.45 : 1 },
      ]}
    >
      {n}
    </Text>
  );

  const cells: React.ReactNode[] = [];
  for (let i = 0; i < size * size; i++) {
    const r = Math.floor(i / size);
    const c = i % size;
    cells.push(
      <NonoCell
        key={i}
        idx={i}
        size={cell}
        mark={marks[i]}
        won={won}
        winDelay={(r + c) * CASCADE_MS}
        skin={skin}
        onPress={onPress}
        onLongPress={onLongPress}
        register={registry.tag(`n${i}`)}
      />
    );
  }

  // Thicker guide lines every five cells.
  const guides: React.ReactNode[] = [];
  for (let k = 5; k < size; k += 5) {
    guides.push(
      <View
        key={`v${k}`}
        pointerEvents="none"
        style={[styles.guide, { left: k * cell - 1, top: 0, width: 2, height: gridPx, backgroundColor: skin.accent }]}
      />,
      <View
        key={`h${k}`}
        pointerEvents="none"
        style={[styles.guide, { top: k * cell - 1, left: 0, height: 2, width: gridPx, backgroundColor: skin.accent }]}
      />
    );
  }

  return (
    <View
      ref={registry.tag('board')}
      collapsable={false}
      style={[
        styles.board,
        {
          padding: pad,
          backgroundColor: skin.surfaceAlt,
          borderColor: skin.border,
        },
      ]}
    >
      <View style={styles.row}>
        <View style={{ width: leftW, height: topH }} />
        <View style={[styles.row, { height: topH }]}>
          {colClues.map((clue, c) => (
            <View
              key={c}
              ref={registry.tag(`cc${c}`)}
              collapsable={false}
              style={[
                styles.colClue,
                { width: cell },
              ]}
            >
              {(clue.length ? clue : [0]).map((n, k) => (
                <View key={k} style={{ height: slot, justifyContent: 'center' }}>
                  {clueText(n, colDone[c])}
                </View>
              ))}
            </View>
          ))}
        </View>
      </View>
      <View style={styles.row}>
        <View style={{ width: leftW }}>
          {rowClues.map((clue, r) => (
            <View
              key={r}
              ref={registry.tag(`rc${r}`)}
              collapsable={false}
              style={[
                styles.rowClue,
                { height: cell },
              ]}
            >
              {(clue.length ? clue : [0]).map((n, k) => (
                <View key={k} style={{ width: slot, alignItems: 'center' }}>
                  {clueText(n, rowDone[r])}
                </View>
              ))}
            </View>
          ))}
        </View>
        <View
          style={[
            styles.grid,
            { width: gridPx, height: gridPx, backgroundColor: skin.border },
          ]}
        >
          {cells}
          {guides}
        </View>
      </View>
    </View>
  );
});

/* ---------------------------------- Screen ---------------------------------- */

export default function NonogramScreen() {
  const skin = useArcadeSkin('nonogram');
  const L = useLocalText();
  const { isRTL } = useLanguage();
  const { triggerHaptic } = usePlayer();

  const [size, setSize] = useState<number>(5);
  const [puzzle, setPuzzle] = useState<NonoPuzzle>(() => generateNonogram(5));
  const [marks, setMarks] = useState<Mark[]>(() => new Array(25).fill(0));
  const [mode, setMode] = useState<Mode>('fill');
  const [won, setWon] = useState(false);
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [demoActive, setDemoActive] = useState(false);
  const seconds = useGameTimer(result === null && !won && !demoActive, roundKey);
  const registry = useViewRegistry();

  const secondsRef = useRef(seconds);
  const marksRef = useRef(marks);
  const modeRef = useRef(mode);
  const wonRef = useRef(won);
  const puzzleRef = useRef(puzzle);
  const celebrateRef = useRef<(label: string, color?: string) => void>(() => {});
  const winTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    secondsRef.current = seconds;
    marksRef.current = marks;
    modeRef.current = mode;
    wonRef.current = won;
    puzzleRef.current = puzzle;
  });
  useEffect(
    () => () => {
      if (winTimer.current) clearTimeout(winTimer.current);
    },
    []
  );

  const startRound = useCallback((n: number) => {
    if (winTimer.current) clearTimeout(winTimer.current);
    const p = generateNonogram(n);
    const fresh: Mark[] = new Array(n * n).fill(0);
    puzzleRef.current = p;
    marksRef.current = fresh;
    wonRef.current = false;
    setSize(n);
    setPuzzle(p);
    setMarks(fresh);
    setWon(false);
    setResult(null);
    setRoundKey((k) => k + 1);
  }, []);

  const newGame = () => startRound(size);

  const apply = useCallback(
    (idx: number, action: Mode) => {
      if (wonRef.current) return;
      const prev = marksRef.current;
      const target: Mark = action === 'fill' ? 1 : 2;
      const next = prev.slice();
      next[idx] = prev[idx] === target ? 0 : target;
      marksRef.current = next;
      setMarks(next);
      triggerHaptic('light');
      const p = puzzleRef.current;
      if (!isSolved(p, next.map((m) => m === 1))) return;
      wonRef.current = true;
      setWon(true);
      const time = secondsRef.current;
      const filledCount = next.filter((m) => m === 1).length;
      celebrateRef.current(L('Picture complete!', 'اكتملت الصورة!'));
      winTimer.current = setTimeout(
        () => {
          setResult({
            outcome: 'win',
            timeSec: time,
            score: Math.max(10, p.size * p.size * 4 - time),
            stats: [
              { label: L('Time', 'الوقت'), value: formatTime(time) },
              { label: L('Size', 'الحجم'), value: `${p.size}×${p.size}` },
              { label: L('Filled', 'المملوء'), value: String(filledCount) },
            ],
          });
        },
        (p.size * 2 - 2) * CASCADE_MS + 900
      );
    },
    [L, triggerHaptic]
  );

  const onPress = useCallback((idx: number) => apply(idx, modeRef.current), [apply]);
  const onLongPress = useCallback(
    (idx: number) => apply(idx, modeRef.current === 'fill' ? 'cross' : 'fill'),
    [apply]
  );

  // "Watch a demo": a fixed 5×5 picture whose first certain lines fill themselves.
  const buildDemo = useCallback((): DemoScript | null => {
    // Not while a finished picture is still celebrating (its result is pending).
    if (wonRef.current && result === null) return null;
    const deal = nonoDemoDeal();
    const plan = planNonoDemo(deal);
    if (plan.length === 0) return null;
    const saved = {
      size,
      mode,
      result,
      puzzle: puzzleRef.current,
      marks: marksRef.current,
      won: wonRef.current,
    };
    const n = deal.size;
    const gapsAr = (g: number) => (g === 1 ? 'فراغ واحد' : g === 2 ? 'فراغين' : `${g} فراغات`);

    const moveSteps: DemoStep[] = plan.map((m) => {
      const clue = clueOf(deal, m.line, m.index);
      const clueText = clue.join(' ');
      const lineEn = `${m.line === 'row' ? 'Row' : 'Column'} ${m.index + 1}`;
      const lineAr = `${m.line === 'row' ? 'الصف' : 'العمود'} ${m.index + 1}`;
      const ids = [m.line === 'row' ? `rc${m.index}` : `cc${m.index}`, ...lineCells(n, m.line, m.index).map((i) => `n${i}`)];
      let step: DemoStep;
      if (m.reason === 'full') {
        const gaps = clue.length - 1;
        step =
          clue.length === 1
            ? {
                titleEn: 'Exact fit',
                titleAr: 'تطابق تام',
                textEn: `${lineEn} says ${clueText}, the full length of the line, so every cell is filled.`,
                textAr: `رقم ${lineAr} هو ${clueText}، وهو طول السطر كله، إذن كل خاناته مملوءة.`,
              }
            : {
                titleEn: 'Exact fit',
                titleAr: 'تطابق تام',
                textEn: `${lineEn} says ${clueText}. Blocks of ${clue.join(' and ')} plus ${gaps === 1 ? 'one gap' : `${gaps} gaps`} take exactly ${n} cells, so the line is fixed. X marks the gap.`,
                textAr: `أرقام ${lineAr} هي ${clueText}. الكتل ${clue.join(' و')} مع ${gapsAr(gaps)} تشغل ${n} خانات بالضبط، فالسطر محسوم. علامة X تحدد الفراغ.`,
              };
      } else if (m.reason === 'overlap') {
        const f = m.fills.length;
        step = {
          titleEn: 'Overlap trick',
          titleAr: 'حيلة التداخل',
          textEn: `${lineEn} says ${clueText} in ${n} cells. Slide ${clue.length > 1 ? 'the blocks' : 'the block'} fully left or fully right: these ${f} cells are covered either way.`,
          textAr: `رقم ${lineAr} هو ${clueText} من ${n} خانات. حرّك ${clue.length > 1 ? 'الكتل' : 'الكتلة'} إلى أقصى اليسار أو اليمين: هذه الخانات الـ${f} مغطاة في الحالتين.`,
        };
      } else {
        const one = m.crosses.length === 1;
        step = {
          titleEn: 'Cross the rest',
          titleAr: 'ضع X للباقي',
          textEn: `${lineEn} already has its ${clueText} filled in, so ${one ? 'the last cell must stay empty. Mark it' : `the other ${m.crosses.length} cells must stay empty. Mark them`} with X to keep track.`,
          textAr: `اكتمل ${clueText} في ${lineAr}، لذا ${one ? 'تبقى الخانة الأخيرة فارغة. ضع عليها' : `تبقى الخانات الـ${m.crosses.length} الأخرى فارغة. ضع عليها`} علامة X لتتذكر.`,
        };
      }
      return {
        ...step,
        focus: () => registry.union(ids),
        run: () => {
          if (puzzleRef.current !== deal) return;
          for (const i of m.fills) if (marksRef.current[i] === 0) apply(i, 'fill');
          for (const i of m.crosses) if (marksRef.current[i] === 0) apply(i, 'cross');
        },
        afterMs: 1300,
      };
    });

    const show = (p: NonoPuzzle, marks: Mark[], won: boolean) => {
      puzzleRef.current = p;
      marksRef.current = marks;
      wonRef.current = won;
      setPuzzle(p);
      setMarks(marks);
      setWon(won);
    };

    return {
      setup: () => {
        setDemoActive(true);
        setSize(NONO_DEMO_SIZE);
        setMode('fill');
        setResult(null);
        show(deal, new Array<Mark>(n * n).fill(0), false);
      },
      teardown: () => {
        setSize(saved.size);
        setMode(saved.mode);
        setResult(saved.result);
        show(saved.puzzle, saved.marks, saved.won);
        setDemoActive(false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: 'Fill cells to reveal a picture. The numbers by each row and column list its blocks of filled cells, in order, with gaps between.',
          textAr: 'املأ الخانات لتظهر صورة. الأرقام بجانب كل صف وعمود تبيّن كتل الخانات المملوءة فيه بالترتيب، وبينها فراغات.',
          focus: () => registry.rect('board'),
          readMs: 4400,
        },
        ...moveSteps,
        {
          titleEn: 'Fill or cross',
          titleAr: 'تعبئة أو X',
          textEn: 'Use Fill to shade cells and Cross to mark cells you know are empty. A long-press on a cell does the other one.',
          textAr: 'استخدم تعبئة لتلوين الخانات، وعلامة X لتحديد الخانات الفارغة المؤكدة. الضغط المطوّل على خانة ينفّذ الإجراء الآخر.',
          focus: () => registry.rect('modes'),
        },
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'Start with the biggest clues, then use crosses to see where blocks cannot fit. Every line you finish helps the lines crossing it.',
          textAr: 'ابدأ بأكبر الأرقام، ثم استخدم علامات X لترى أين لا تتسع الكتل. كل سطر تكمله يساعد السطور التي تتقاطع معه.',
        },
      ],
    };
  }, [apply, mode, registry, result, size]);

  const filledCount = marks.filter((m) => m === 1).length;
  const target = puzzle.solution.filter(Boolean).length;
  const rowStyle = [styles.btnRow, isRTL && styles.rowReverse];

  return (
    <ArcadeShell
      game="nonogram"
      demo={buildDemo}
      roundKey={roundKey}
      onNewGame={newGame}
      result={result}
      hud={
        <>
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
          <HudChip skin={skin} icon="square" label={L('Filled', 'المملوء')} value={`${filledCount}/${target}`} />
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
                active={size === n}
                onPress={() => startRound(n)}
              />
            ))}
          </View>
          <View style={rowStyle} ref={registry.tag('modes')} collapsable={false}>
            <ArcadeButton
              skin={skin}
              icon="square"
              label={L('Fill', 'تعبئة')}
              variant="secondary"
              active={mode === 'fill'}
              onPress={() => setMode('fill')}
            />
            <ArcadeButton
              skin={skin}
              icon="close"
              label={L('Cross', 'علامة X')}
              variant="secondary"
              active={mode === 'cross'}
              onPress={() => setMode('cross')}
            />
          </View>
          <Text style={[styles.tip, { color: skin.textMuted }]}>
            {mode === 'fill'
              ? L('Long-press to mark a cell with X.', 'اضغط مطولاً لوضع علامة X.')
              : L('Long-press to fill a cell.', 'اضغط مطولاً لتعبئة خانة.')}
          </Text>
        </>
      }
    >
      {({ width, height, celebrate }) => {
        celebrateRef.current = celebrate;
        return (
          <NonoBoard
            key={roundKey}
            puzzle={puzzle}
            marks={marks}
            won={won}
            width={width}
            height={height}
            skin={skin}
            onPress={onPress}
            onLongPress={onLongPress}
            registry={registry}
          />
        );
      }}
    </ArcadeShell>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  btnRow: { flexDirection: 'row', gap: 6 },
  rowReverse: { flexDirection: 'row-reverse' },
  tip: { fontSize: 11, fontWeight: '600', textAlign: 'center' },
  board: {
    borderRadius: 16,
    borderWidth: 1,
    ...SHADOWS.card,
  },
  colClue: {
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingBottom: 2,
    borderRadius: 4,
  },
  rowClue: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingRight: 3,
    borderRadius: 4,
  },
  clue: { fontWeight: '800', includeFontPadding: false },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderRadius: 6,
    overflow: 'hidden',
  },
  cellBase: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  guide: { position: 'absolute', opacity: 0.55 },
});
