import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ArcadeButton, ArcadeResult, ArcadeShell, HudChip, useGameTimer } from '../../components/ArcadeShell';
import { formatTime } from '../../components/GameHeader';
import { useArcadeSkin } from '../../hooks/useArcadeSkin';
import { useLocalText } from '../../hooks/useLocalText';
import { useLanguage } from '../../context/LanguageContext';
import { usePlayer } from '../../context/PlayerContext';
import type { ArcadeSkin } from '../../data/extraSkins';
import { SHADOWS } from '../../theme';
import { DemoScript, useViewRegistry, ViewRegistry } from '../../components/GameDemo';
import type { Rect, ViewHandle } from '../../components/CardDrag';
import { minesDemoBoard, planMinesDemo } from './demo';
import {
  MineBoard,
  MineDifficulty,
  cellDistance,
  chordCell,
  createMineBoard,
  flagAllMines,
  flagCount,
  isCleared,
  mineConfig,
  revealCell,
  toggleFlag,
} from './engine';

type Phase = 'ready' | 'playing' | 'won' | 'lost';
type Mode = 'reveal' | 'flag';

const MINE_POP_MS = 45;
const MINE_POP_MAX_MS = 1300;

function numberColor(n: number, skin: ArcadeSkin): string {
  switch (n) {
    case 1:
      return skin.pieceB;
    case 2:
      return skin.success;
    case 3:
      return skin.danger;
    case 4:
      return skin.accentDark;
    case 5:
      return skin.pieceA;
    case 6:
      return skin.accent;
    case 7:
      return skin.text;
    default:
      return skin.textMuted;
  }
}

/** Window rectangle around some cells of the grid tagged 'grid'. */
async function cellsRect(registry: ViewRegistry, cells: number[], cols: number): Promise<Rect | null> {
  const g = await registry.rect('grid');
  if (!g) return null;
  const s = g.width / cols;
  const rows = cells.map((i) => Math.floor(i / cols));
  const cs = cells.map((i) => i % cols);
  const r0 = Math.min(...rows);
  const c0 = Math.min(...cs);
  return {
    x: g.x + c0 * s,
    y: g.y + r0 * s,
    width: (Math.max(...cs) - c0 + 1) * s,
    height: (Math.max(...rows) - r0 + 1) * s,
  };
}

/* ----------------------------------- Cell ----------------------------------- */

interface CellProps {
  idx: number;
  size: number;
  revealed: boolean;
  flagged: boolean;
  /** -1 for a mine (only meaningful once shown). */
  value: number;
  delay: number;
  showMine: boolean;
  mineDelay: number;
  exploded: boolean;
  wrongFlag: boolean;
  skin: ArcadeSkin;
  onPress: (idx: number) => void;
  onLongPress: (idx: number) => void;
}

const MineCell = memo(function MineCell({
  idx,
  size,
  revealed,
  flagged,
  value,
  delay,
  showMine,
  mineDelay,
  exploded,
  wrongFlag,
  skin,
  onPress,
  onLongPress,
}: CellProps) {
  const [cover] = useState(() => new Animated.Value(revealed ? 0 : 1));
  const [mine] = useState(() => new Animated.Value(showMine ? 1 : 0));
  const [flag] = useState(() => new Animated.Value(flagged ? 1 : 0));

  useEffect(() => {
    if (!revealed) {
      cover.setValue(1);
      return;
    }
    Animated.sequence([
      Animated.delay(delay),
      Animated.timing(cover, { toValue: 0, duration: 170, useNativeDriver: true }),
    ]).start();
  }, [cover, delay, revealed]);

  useEffect(() => {
    if (!showMine) {
      mine.setValue(0);
      return;
    }
    Animated.sequence([
      Animated.delay(mineDelay),
      Animated.spring(mine, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }),
    ]).start();
  }, [mine, mineDelay, showMine]);

  useEffect(() => {
    if (flagged) {
      flag.setValue(0.3);
      Animated.spring(flag, { toValue: 1, friction: 4, tension: 180, useNativeDriver: true }).start();
    } else {
      flag.setValue(0);
    }
  }, [flag, flagged]);

  const inner = size - 2;
  const radius = Math.max(3, Math.round(inner * 0.2));
  const fontSize = Math.max(9, Math.round(inner * 0.58));
  const mineSize = Math.round(inner * 0.5);
  const faceBg = exploded ? skin.danger : skin.surfaceAlt;

  return (
    <Pressable
      onPress={() => onPress(idx)}
      onLongPress={() => onLongPress(idx)}
      delayLongPress={320}
      style={{ width: size, height: size, padding: 1 }}
    >
      {/* Opened face */}
      <View
        style={[
          styles.face,
          { borderRadius: radius, backgroundColor: faceBg, borderColor: skin.border },
        ]}
      >
        {revealed && value > 0 && (
          <Text
            allowFontScaling={false}
            style={[styles.number, { fontSize, color: numberColor(value, skin) }]}
          >
            {value}
          </Text>
        )}
        {showMine && (
          <Animated.View
            style={{
              opacity: mine,
              transform: [
                { scale: mine.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) },
              ],
            }}
          >
            <View
              style={[
                styles.mine,
                {
                  width: mineSize,
                  height: mineSize,
                  borderRadius: mineSize / 2,
                  backgroundColor: exploded ? '#FFFFFF' : skin.text,
                },
              ]}
            >
              <View
                style={[
                  styles.mineShine,
                  {
                    width: mineSize * 0.3,
                    height: mineSize * 0.3,
                    borderRadius: mineSize,
                    backgroundColor: exploded ? skin.danger : skin.surface,
                  },
                ]}
              />
            </View>
          </Animated.View>
        )}
      </View>

      {/* Raised cover */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.cover,
          {
            top: 1,
            left: 1,
            right: 1,
            bottom: 1,
            borderRadius: radius,
            backgroundColor: skin.surface,
            borderColor: skin.border,
            borderBottomColor: skin.accentDark,
            borderBottomWidth: Math.max(2, Math.round(inner * 0.08)),
            opacity: cover,
            transform: [
              { scale: cover.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) },
            ],
          },
        ]}
      >
        {flagged && (
          <Animated.View style={{ transform: [{ scale: flag }] }}>
            <Ionicons name="flag" size={Math.round(inner * 0.56)} color={skin.danger} />
          </Animated.View>
        )}
        {wrongFlag && (
          <View style={StyleSheet.absoluteFill}>
            <View style={styles.wrongWrap}>
              <Ionicons name="close" size={Math.round(inner * 0.8)} color={skin.text} />
            </View>
          </View>
        )}
      </Animated.View>
    </Pressable>
  );
});

/* ---------------------------------- Board ---------------------------------- */

interface BoardProps {
  register: (el: ViewHandle | null) => void;
  board: MineBoard;
  phase: Phase;
  width: number;
  height: number;
  skin: ArcadeSkin;
  onPress: (idx: number) => void;
  onLongPress: (idx: number) => void;
}

const MineGrid = memo(function MineGrid({
  register,
  board,
  phase,
  width,
  height,
  skin,
  onPress,
  onLongPress,
}: BoardProps) {
  const pad = 6;
  const cell = Math.max(
    10,
    Math.min(46, Math.floor(Math.min((width - pad * 2) / board.cols, (height - pad * 2) / board.rows)))
  );
  const lost = phase === 'lost';
  const cells: React.ReactNode[] = [];
  for (let i = 0; i < board.rows * board.cols; i++) {
    const isMine = board.mines[i];
    const showMine = lost && isMine && !board.flagged[i];
    const mineDelay =
      showMine && board.exploded >= 0
        ? Math.min(cellDistance(i, board.exploded, board.cols) * MINE_POP_MS, MINE_POP_MAX_MS)
        : 0;
    cells.push(
      <MineCell
        key={i}
        idx={i}
        size={cell}
        revealed={board.revealed[i] || showMine}
        flagged={board.flagged[i]}
        value={isMine ? -1 : board.adj[i]}
        delay={showMine ? mineDelay : board.delay[i]}
        showMine={showMine}
        mineDelay={mineDelay}
        exploded={i === board.exploded}
        wrongFlag={lost && board.flagged[i] && !isMine}
        skin={skin}
        onPress={onPress}
        onLongPress={onLongPress}
      />
    );
  }
  return (
    <View
      style={[
        styles.board,
        {
          padding: pad,
          width: cell * board.cols + pad * 2,
          height: cell * board.rows + pad * 2,
          backgroundColor: skin.border,
          borderColor: skin.border,
        },
      ]}
    >
      <View ref={register} collapsable={false} style={[styles.grid, { width: cell * board.cols }]}>
        {cells}
      </View>
    </View>
  );
});

/* ---------------------------------- Screen ---------------------------------- */

export default function MinesweeperScreen() {
  const skin = useArcadeSkin('minesweeper');
  const L = useLocalText();
  const { isRTL } = useLanguage();
  const { triggerHaptic } = usePlayer();
  const { width: winW, height: winH } = useWindowDimensions();
  const landscapeNow = winW > winH;

  const [difficulty, setDifficulty] = useState<MineDifficulty>('easy');
  const [mode, setMode] = useState<Mode>('reveal');
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [phase, setPhase] = useState<Phase>('ready');
  const [stored, setStored] = useState<MineBoard>(() =>
    createMineBoard(mineConfig('easy', landscapeNow))
  );

  // Before the first tap the board follows the screen shape (Hard turns
  // 16x30 to fit). Once mines are placed the board is fixed and just scales.
  const cfg = mineConfig(difficulty, landscapeNow);
  const { rows: cfgRows, cols: cfgCols, mines: cfgMines } = cfg;
  const board = useMemo(() => {
    if (stored.placed) return stored;
    if (stored.rows === cfgRows && stored.cols === cfgCols && stored.mineCount === cfgMines) {
      return stored;
    }
    return createMineBoard({ rows: cfgRows, cols: cfgCols, mines: cfgMines });
  }, [stored, cfgRows, cfgCols, cfgMines]);

  const [demoActive, setDemoActive] = useState(false);
  const registry = useViewRegistry();
  const seconds = useGameTimer(phase === 'playing' && !demoActive, roundKey);
  const secondsRef = useRef(seconds);
  const boardRef = useRef(board);
  const phaseRef = useRef(phase);
  const modeRef = useRef(mode);
  useEffect(() => {
    secondsRef.current = seconds;
    boardRef.current = board;
    phaseRef.current = phase;
    modeRef.current = mode;
  });
  const lossTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const celebrateRef = useRef<(label: string, color?: string) => void>(() => {});

  // Handlers update the refs right away so fast taps never see a stale board.
  const commitBoard = useCallback((next: MineBoard) => {
    boardRef.current = next;
    setStored(next);
  }, []);
  const commitPhase = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  useEffect(
    () => () => {
      if (lossTimer.current) clearTimeout(lossTimer.current);
    },
    []
  );

  const startRound = useCallback(
    (d: MineDifficulty) => {
      if (lossTimer.current) clearTimeout(lossTimer.current);
      setDifficulty(d);
      setStored(createMineBoard(mineConfig(d, landscapeNow)));
      setPhase('ready');
      setResult(null);
      setRoundKey((k) => k + 1);
    },
    [landscapeNow]
  );

  const newGame = () => startRound(difficulty);

  const sizeLabel = `${board.cols}×${board.rows}`;

  const finishMove = useCallback(
    (next: MineBoard, opened: number, hitMine: boolean) => {
      if (hitMine) {
        commitBoard(next);
        commitPhase('lost');
        triggerHaptic('medium');
        const time = secondsRef.current;
        const safeTotal = next.rows * next.cols - next.mineCount;
        const cleared = next.revealed.filter((r, i) => r && !next.mines[i]).length;
        lossTimer.current = setTimeout(() => {
          setResult({
            outcome: 'loss',
            title: L('Boom!', 'انفجار!'),
            subtitle: L('You hit a mine.', 'لقد لمست لغماً.'),
            timeSec: time,
            stats: [
              { label: L('Cleared', 'المكشوف'), value: `${Math.round((cleared / safeTotal) * 100)}%` },
              { label: L('Time', 'الوقت'), value: formatTime(time) },
            ],
          });
        }, 1500);
        return;
      }
      if (isCleared(next)) {
        const done = flagAllMines(next);
        commitBoard(done);
        commitPhase('won');
        const time = secondsRef.current;
        celebrateRef.current(L('Field cleared!', 'الحقل نظيف!'));
        setResult({
          outcome: 'win',
          timeSec: time,
          score: Math.max(10, next.mineCount * 20 - time),
          stats: [
            { label: L('Time', 'الوقت'), value: formatTime(time) },
            { label: L('Mines', 'الألغام'), value: String(next.mineCount) },
            { label: L('Board', 'اللوحة'), value: `${next.cols}×${next.rows}` },
          ],
        });
        return;
      }
      commitBoard(next);
      if (opened > 0) {
        triggerHaptic('light');
        if (opened >= 20) celebrateRef.current(L('Nice opening!', 'فتحة رائعة!'));
      }
    },
    [L, commitBoard, commitPhase, triggerHaptic]
  );

  const doReveal = useCallback(
    (idx: number) => {
      const b = boardRef.current;
      if (b.revealed[idx]) {
        const out = chordCell(b, idx);
        if (out.opened > 0 || out.hitMine) finishMove(out.board, out.opened, out.hitMine);
        return;
      }
      if (b.flagged[idx]) return;
      const out = revealCell(b, idx);
      if (phaseRef.current === 'ready') commitPhase('playing');
      finishMove(out.board, out.opened, out.hitMine);
    },
    [commitPhase, finishMove]
  );

  const doFlag = useCallback(
    (idx: number) => {
      const b = boardRef.current;
      if (b.revealed[idx]) {
        doReveal(idx); // chord on numbers in either mode
        return;
      }
      commitBoard(toggleFlag(b, idx));
      triggerHaptic('medium');
    },
    [commitBoard, doReveal, triggerHaptic]
  );

  const onPress = useCallback(
    (idx: number) => {
      const p = phaseRef.current;
      if (p === 'won' || p === 'lost') return;
      if (modeRef.current === 'flag') doFlag(idx);
      else doReveal(idx);
    },
    [doFlag, doReveal]
  );

  const onLongPress = useCallback(
    (idx: number) => {
      const p = phaseRef.current;
      if (p === 'won' || p === 'lost') return;
      if (modeRef.current === 'flag') doReveal(idx);
      else doFlag(idx);
    },
    [doFlag, doReveal]
  );

  // "Watch a demo": a fixed Easy field; a safe first tap, a flag on a mine
  // that a number proves, then a cell that the flag proves safe.
  const buildDemo = useCallback((): DemoScript | null => {
    const start = minesDemoBoard();
    const plan = planMinesDemo(start);
    if (plan.length === 0) return null;
    const cols = start.cols;
    const saved = { board: boardRef.current, phase: phaseRef.current, mode: modeRef.current, result };
    const moveSteps = plan.map((m) => {
      if (m.kind === 'open') {
        return {
          titleEn: 'First tap is safe',
          titleAr: 'اللمسة الأولى آمنة',
          textEn: 'Tap any cell to start. The first tap never hits a mine and usually opens a whole area.',
          textAr: 'المس أي خانة لتبدأ. اللمسة الأولى لا تصيب لغماً أبداً، وغالباً تكشف منطقة كاملة.',
          focus: () => cellsRect(registry, [m.idx], cols),
          run: () => {
            if (!boardRef.current.revealed[m.idx]) doReveal(m.idx);
          },
          afterMs: 1500,
        };
      }
      if (m.kind === 'flag') {
        return {
          titleEn: 'Numbers count mines',
          titleAr: 'الأرقام تعدّ الألغام',
          textEn: 'A number counts the mines touching it. This 1 has only one hidden neighbour, so that cell is a mine. Flag it.',
          textAr: 'يبيّن الرقم عدد الألغام المجاورة له. هذا الرقم 1 يجاور خانة مخفية واحدة فقط، فهي لغم. ضع عليها علماً.',
          focus: () => cellsRect(registry, [m.clue, m.idx], cols),
          run: () => {
            const b = boardRef.current;
            if (!b.revealed[m.idx] && !b.flagged[m.idx]) doFlag(m.idx);
          },
        };
      }
      return {
        titleEn: 'Open the safe cell',
        titleAr: 'اكشف الخانة الآمنة',
        textEn: 'This 1 already touches the flagged mine, so its other hidden cells are safe to open.',
        textAr: 'هذا الرقم 1 يجاور اللغم الذي وضعت عليه علماً، لذا فبقية الخانات المخفية حوله آمنة.',
        focus: () => cellsRect(registry, [m.clue, m.idx], cols),
        run: () => {
          const b = boardRef.current;
          if (!b.revealed[m.idx] && !b.flagged[m.idx]) doReveal(m.idx);
        },
      };
    });

    return {
      setup: () => {
        setDemoActive(true);
        commitBoard(start);
        commitPhase('ready');
        modeRef.current = 'reveal';
        setMode('reveal');
        setResult(null);
      },
      teardown: () => {
        commitBoard(saved.board);
        commitPhase(saved.phase);
        modeRef.current = saved.mode;
        setMode(saved.mode);
        setResult(saved.result);
        setDemoActive(false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: 'Open every safe cell without touching a mine. Tapping a mine ends the round.',
          textAr: 'اكشف كل الخانات الآمنة دون أن تلمس لغماً. لمس لغم ينهي الجولة.',
          focus: () => registry.rect('grid'),
          readMs: 3400,
        },
        ...moveSteps,
        {
          titleEn: 'Flag mode',
          titleAr: 'وضع العلم',
          textEn: 'Switch to Flag to place flags with a tap, or long-press a cell in either mode.',
          textAr: 'بدّل إلى علم لتضع الأعلام بلمسة، أو اضغط مطولاً على خانة في أي وضع.',
          focus: () => registry.rect('modes'),
        },
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'Look for numbers whose mines are all found: everything else around them is safe. Guess only as a last resort.',
          textAr: 'ابحث عن الأرقام التي وجدت كل ألغامها، فكل ما حولها آمن. ولا تخمّن إلا عند الضرورة.',
        },
      ],
    };
  }, [commitBoard, commitPhase, doFlag, doReveal, registry, result]);

  const minesLeft = board.mineCount - flagCount(board);
  const rowStyle = [styles.row, isRTL && styles.rowReverse];

  const difficulties: { id: MineDifficulty; en: string; ar: string }[] = [
    { id: 'easy', en: 'Easy', ar: 'سهل' },
    { id: 'medium', en: 'Medium', ar: 'متوسط' },
    { id: 'hard', en: 'Hard', ar: 'صعب' },
  ];

  return (
    <ArcadeShell
      game="minesweeper"
      demo={buildDemo}
      roundKey={roundKey}
      onNewGame={newGame}
      result={result}
      hud={
        <>
          <HudChip skin={skin} icon="flag-outline" label={L('Mines', 'ألغام')} value={minesLeft} />
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
          <HudChip skin={skin} icon="grid-outline" value={sizeLabel} />
        </>
      }
      controls={
        <>
          <View style={rowStyle}>
            {difficulties.map((d) => (
              <ArcadeButton
                key={d.id}
                skin={skin}
                label={L(d.en, d.ar)}
                variant="secondary"
                active={difficulty === d.id}
                onPress={() => startRound(d.id)}
              />
            ))}
          </View>
          <View ref={registry.tag('modes')} collapsable={false} style={rowStyle}>
            <ArcadeButton
              skin={skin}
              icon="hand-left-outline"
              label={L('Reveal', 'كشف')}
              variant="secondary"
              active={mode === 'reveal'}
              onPress={() => setMode('reveal')}
            />
            <ArcadeButton
              skin={skin}
              icon="flag"
              label={L('Flag', 'علم')}
              variant="secondary"
              active={mode === 'flag'}
              onPress={() => setMode('flag')}
            />
          </View>
          <Text style={[styles.tip, { color: skin.textMuted }]}>
            {mode === 'reveal'
              ? L('Long-press to flag. Tap a number to clear around it.', 'اضغط مطولاً لوضع علم. المس رقماً لكشف ما حوله.')
              : L('Long-press to reveal. Tap a number to clear around it.', 'اضغط مطولاً للكشف. المس رقماً لكشف ما حوله.')}
          </Text>
        </>
      }
    >
      {({ width, height, celebrate }) => {
        celebrateRef.current = celebrate;
        return (
          <MineGrid
            key={`${roundKey}-${demoActive ? 'demo' : 'game'}`}
            register={registry.tag('grid')}
            board={board}
            phase={phase}
            width={width}
            height={height}
            skin={skin}
            onPress={onPress}
            onLongPress={onLongPress}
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
  board: {
    borderRadius: 16,
    borderWidth: 1,
    ...SHADOWS.card,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  face: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  number: { fontWeight: '900', includeFontPadding: false },
  mine: { alignItems: 'flex-start', justifyContent: 'flex-start', padding: '14%' },
  mineShine: {},
  cover: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  wrongWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
