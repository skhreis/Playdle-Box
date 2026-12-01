import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  GestureResponderEvent,
  PanResponder,
  PanResponderGestureState,
  PanResponderInstance,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArcadeButton,
  ArcadeResult,
  ArcadeShell,
  HudChip,
  useGameTimer,
} from '../../components/ArcadeShell';
import { formatTime } from '../../components/GameHeader';
import { useArcadeSkin } from '../../hooks/useArcadeSkin';
import { useLocalText } from '../../hooks/useLocalText';
import { useLanguage } from '../../context/LanguageContext';
import { usePlayer } from '../../context/PlayerContext';
import type { ArcadeSkin } from '../../data/extraSkins';
import { RADIUS, SHADOWS } from '../../theme';
import { DemoScript, useViewRegistry, ViewRegistry } from '../../components/GameDemo';
import { randomTheme, WORD_THEMES, WordTheme } from '../words/themes';
import { useLatest, useStableCallback } from '../words/useLatest';
import { planWordSearchDemo, wordSearchDemoDeal } from './demo';
import {
  Cell,
  createSearchRound,
  GridSize,
  lineCells,
  matchSelection,
  SearchDifficulty,
  SearchRound,
} from './engine';

interface FoundWord {
  word: string;
  start: Cell;
  end: Cell;
  color: string;
}

type SelectFn = (cells: Cell[], celebrate: (label: string) => void) => boolean;

function bandColors(skin: ArcadeSkin): string[] {
  return [skin.accent, skin.pieceB, skin.success, skin.accentDark, skin.danger, skin.pieceA];
}

/* ------------------------------ Drag gesture ------------------------------ */

/**
 * Owns the drag state for one board. The PanResponder lives as long as the
 * board; `configure` feeds it the latest layout and callbacks after each render.
 */
class LineDrag {
  cell = 1;
  size = 1;
  locked = false;
  onSelect: SelectFn = () => false;
  celebrate: (label: string) => void = () => {};
  onChange: (sel: { a: Cell; b: Cell } | null) => void = () => {};
  onMiss: () => void = () => {};
  private startX = 0;
  private startY = 0;
  private a: Cell | null = null;
  private b: Cell | null = null;
  readonly responder: PanResponderInstance;

  constructor() {
    this.responder = PanResponder.create({
      onStartShouldSetPanResponder: () => !this.locked,
      onMoveShouldSetPanResponder: () => !this.locked,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => this.grant(e),
      onPanResponderMove: (_e, g) => this.move(g),
      onPanResponderRelease: () => this.release(),
      onPanResponderTerminate: () => this.cancel(),
    });
  }

  configure(cfg: {
    cell: number;
    size: number;
    locked: boolean;
    onSelect: SelectFn;
    celebrate: (label: string) => void;
    onChange: (sel: { a: Cell; b: Cell } | null) => void;
    onMiss: () => void;
  }) {
    Object.assign(this, cfg);
  }

  /** Demo: show a selection from a to b, then submit it like a released drag. */
  demoSelect(a: Cell, b: Cell, valid: () => boolean) {
    this.onChange({ a, b });
    setTimeout(() => {
      this.onChange(null);
      if (valid()) this.onSelect(lineCells(a, b, this.size), this.celebrate);
    }, 450);
  }

  private toCell(x: number, y: number): Cell {
    const n = this.size;
    return {
      r: Math.min(n - 1, Math.max(0, Math.floor(y / this.cell))),
      c: Math.min(n - 1, Math.max(0, Math.floor(x / this.cell))),
    };
  }

  private grant(e: GestureResponderEvent) {
    this.startX = e.nativeEvent.locationX;
    this.startY = e.nativeEvent.locationY;
    this.a = this.toCell(this.startX, this.startY);
    this.b = this.a;
    this.onChange({ a: this.a, b: this.b });
  }

  private move(g: PanResponderGestureState) {
    if (!this.a) return;
    const b = this.toCell(this.startX + g.dx, this.startY + g.dy);
    if (this.b && this.b.r === b.r && this.b.c === b.c) return;
    this.b = b;
    this.onChange({ a: this.a, b });
  }

  private release() {
    const { a, b } = this;
    this.cancel();
    if (!a || !b) return;
    const cells = lineCells(a, b, this.size);
    if (cells.length < 2) return;
    const ok = this.onSelect(cells, this.celebrate);
    if (!ok && cells.length >= 3) this.onMiss();
  }

  private cancel() {
    this.a = null;
    this.b = null;
    this.onChange(null);
  }
}

/* --------------------------------- Board --------------------------------- */

const LetterGrid = memo(function LetterGrid({
  grid,
  cell,
  color,
}: {
  grid: string[][];
  cell: number;
  color: string;
}) {
  const fontSize = Math.max(10, Math.floor(cell * 0.52));
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {grid.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((ch, c) => (
            <View key={c} style={[styles.cell, { width: cell, height: cell }]}>
              <Text style={[styles.letter, { fontSize, color }]}>{ch}</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
});

function Band({
  from,
  to,
  cell,
  px,
  color,
  opacity,
  widthFactor,
}: {
  from: Cell;
  to: Cell;
  cell: number;
  px: number;
  color: string;
  opacity: number;
  widthFactor: number;
}) {
  return (
    <Svg width={px} height={px}>
      <Line
        x1={(from.c + 0.5) * cell}
        y1={(from.r + 0.5) * cell}
        x2={(to.c + 0.5) * cell}
        y2={(to.r + 0.5) * cell}
        stroke={color}
        strokeOpacity={opacity}
        strokeWidth={cell * widthFactor}
        strokeLinecap="round"
      />
    </Svg>
  );
}

const FoundBand = memo(function FoundBand({
  found,
  cell,
  px,
}: {
  found: FoundWord;
  cell: number;
  px: number;
}) {
  const [anim] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.spring(anim, { toValue: 1, friction: 6, tension: 90, useNativeDriver: true }).start();
  }, [anim]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          opacity: anim,
          transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [1.03, 1] }) }],
        },
      ]}
    >
      <Band
        from={found.start}
        to={found.end}
        cell={cell}
        px={px}
        color={found.color}
        opacity={0.38}
        widthFactor={0.78}
      />
    </Animated.View>
  );
});

interface BoardProps {
  round: SearchRound;
  found: FoundWord[];
  width: number;
  height: number;
  skin: ArcadeSkin;
  locked: boolean;
  celebrate: (label: string) => void;
  onSelect: SelectFn;
  registry: ViewRegistry;
  /** Hands the board's drag to the screen (for the demo). */
  bindDrag: (drag: LineDrag) => void;
}

const SearchBoard = memo(function SearchBoard({
  round,
  found,
  width,
  height,
  skin,
  locked,
  celebrate,
  onSelect,
  registry,
  bindDrag,
}: BoardProps) {
  const size = round.size;
  const pad = 8;
  const cell = Math.max(
    12,
    Math.floor(Math.min((width - pad * 2) / size, (height - pad * 2) / size))
  );
  const px = cell * size;

  const [sel, setSel] = useState<{ a: Cell; b: Cell } | null>(null);
  const [shake] = useState(() => new Animated.Value(0));
  const [drag] = useState(() => new LineDrag());

  useLayoutEffect(() => {
    drag.configure({
      cell,
      size,
      locked,
      onSelect,
      celebrate,
      onChange: setSel,
      onMiss: () => {
        shake.setValue(0);
        Animated.sequence([
          Animated.timing(shake, { toValue: 1, duration: 50, useNativeDriver: true }),
          Animated.timing(shake, { toValue: -1, duration: 70, useNativeDriver: true }),
          Animated.timing(shake, { toValue: 0, duration: 50, useNativeDriver: true }),
        ]).start();
      },
    });
    bindDrag(drag);
  }, [drag, cell, size, locked, onSelect, celebrate, shake, bindDrag]);

  const selCells = sel ? lineCells(sel.a, sel.b, size) : null;

  return (
    <Animated.View
      style={[
        styles.boardFrame,
        {
          width: px + pad * 2,
          height: px + pad * 2,
          padding: pad,
          backgroundColor: skin.surface,
          borderColor: skin.border,
          transform: [
            { translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-6, 6] }) },
          ],
        },
      ]}
    >
      <View ref={registry.tag('grid')} collapsable={false} style={{ width: px, height: px }}>
        {found.map((f) => (
          <FoundBand key={f.word} found={f} cell={cell} px={px} />
        ))}
        {selCells && (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Band
              from={selCells[0]}
              to={selCells[selCells.length - 1]}
              cell={cell}
              px={px}
              color={skin.accent}
              opacity={0.55}
              widthFactor={0.82}
            />
          </View>
        )}
        <LetterGrid grid={round.grid} cell={cell} color={skin.text} />
        <View style={StyleSheet.absoluteFill} {...drag.responder.panHandlers} />
      </View>
    </Animated.View>
  );
});

/* -------------------------------- Word list -------------------------------- */

const WordList = memo(function WordList({
  words,
  found,
  skin,
  registry,
}: {
  words: string[];
  found: FoundWord[];
  skin: ArcadeSkin;
  registry: ViewRegistry;
}) {
  const colorOf = new Map(found.map((f) => [f.word, f.color]));
  return (
    <View
      ref={registry.tag('words')}
      collapsable={false}
      style={[styles.wordList,{ backgroundColor: skin.surface, borderColor: skin.border }]}>
      {words.map((w) => {
        const color = colorOf.get(w);
        return (
          <View
            key={w}
            style={[
              styles.wordChip,
              {
                backgroundColor: color ? skin.surfaceAlt : 'transparent',
                borderColor: skin.border,
              },
            ]}
          >
            {color && <View style={[styles.wordDot, { backgroundColor: color }]} />}
            <Text
              style={[
                styles.wordText,
                { color: color ? skin.textMuted : skin.text },
                color ? styles.struck : null,
              ]}
            >
              {w}
            </Text>
          </View>
        );
      })}
    </View>
  );
});

/* --------------------------------- Screen --------------------------------- */

export default function WordSearchScreen() {
  const skin = useArcadeSkin('word_search');
  const L = useLocalText();
  const { language } = useLanguage();
  const { triggerHaptic } = usePlayer();

  const [size, setSize] = useState<GridSize>(10);
  const [difficulty, setDifficulty] = useState<SearchDifficulty>('normal');
  const [theme, setTheme] = useState<WordTheme>(() => randomTheme());
  const [round, setRound] = useState<SearchRound>(() => createSearchRound(theme, 10, 'normal'));
  const [found, setFound] = useState<FoundWord[]>([]);
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [demoActive, setDemoActive] = useState(false);
  const seconds = useGameTimer(result === null && !demoActive, roundKey);
  const colors = useMemo(() => bandColors(skin), [skin]);
  const registry = useViewRegistry();
  const latestRound = useLatest(round);
  const boardDrag = useRef<LineDrag | null>(null);
  const bindDrag = useCallback((d: LineDrag) => {
    boardDrag.current = d;
  }, []);

  const startRound = (nextSize: GridSize, nextDiff: SearchDifficulty) => {
    const t = randomTheme(theme.id);
    setTheme(t);
    setRound(createSearchRound(t, nextSize, nextDiff));
    setFound([]);
    setResult(null);
    setRoundKey((k) => k + 1);
  };
  const newGame = () => startRound(size, difficulty);

  const onSelect = useStableCallback((cells: Cell[], celebrate: (label: string) => void) => {
    if (result) return false;
    const word = matchSelection(round.grid, cells, round.words, new Set(found.map((f) => f.word)));
    if (!word) {
      triggerHaptic('light');
      return false;
    }
    const next: FoundWord[] = [
      ...found,
      {
        word,
        start: cells[0],
        end: cells[cells.length - 1],
        color: colors[found.length % colors.length],
      },
    ];
    setFound(next);
    triggerHaptic('medium');
    if (next.length === round.words.length) {
      setResult({
        outcome: 'win',
        timeSec: seconds,
        score: round.words.length * 10,
        subtitle: L('Every word found!', 'وجدت كل الكلمات!'),
        stats: [
          { label: L('Words', 'الكلمات'), value: String(round.words.length) },
          { label: L('Time', 'الوقت'), value: formatTime(seconds) },
          { label: L('Grid', 'الشبكة'), value: `${round.size}×${round.size}` },
        ],
      });
    } else {
      celebrate(word);
    }
    return true;
  });

  const words = useMemo(
    () => round.words.map((w) => w.word).sort((a, b) => a.localeCompare(b)),
    [round]
  );

  const themeName = language === 'ar' ? theme.nameAr : theme.nameEn;

  // "Watch a demo": a fixed easy grid whose first words are found by themselves.
  const buildDemo = useCallback((): DemoScript | null => {
    const deal = wordSearchDemoDeal();
    const plan = planWordSearchDemo(deal);
    if (plan.length === 0) return null;
    const demoTheme = WORD_THEMES.find((t) => t.id === deal.themeId) ?? theme;
    const saved = { theme, round, found, result };

    // Spotlight a run of cells, measured from the grid's own layout.
    const cellsRect = async (cells: Cell[]) => {
      const g = await registry.rect('grid');
      if (!g) return null;
      const cell = g.width / deal.size;
      const r0 = Math.min(...cells.map((c) => c.r));
      const c0 = Math.min(...cells.map((c) => c.c));
      const r1 = Math.max(...cells.map((c) => c.r));
      const c1 = Math.max(...cells.map((c) => c.c));
      return { x: g.x + c0 * cell, y: g.y + r0 * cell, width: (c1 - c0 + 1) * cell, height: (r1 - r0 + 1) * cell };
    };

    const moveSteps = plan.map((m, i) => {
      const across = m.a.r === m.b.r;
      const first = m.word[0];
      const last = m.word[m.word.length - 1];
      return {
        titleEn: across ? 'Drag across a word' : 'Words run down too',
        titleAr: across ? 'اسحب عبر كلمة' : 'الكلمات تنزل أيضاً',
        textEn: across
          ? `Drag from the ${first} to the ${last} to circle ${m.word}. Long words are the easiest to spot first.`
          : `Drag down from the ${first} to the ${last} for ${m.word}. It gets crossed off the list.`,
        textAr: across
          ? `اسحب من ${first} إلى ${last} لتحديد ${m.word}. الكلمات الطويلة أسهل في الرصد أولاً.`
          : `اسحب للأسفل من ${first} إلى ${last} لتحديد ${m.word}. وتُشطب من القائمة.`,
        focus: () => cellsRect(m.cells),
        run: () => {
          const d = boardDrag.current;
          if (!d || latestRound.current !== deal) return;
          d.demoSelect(m.a, m.b, () => latestRound.current === deal);
        },
        afterMs: i === plan.length - 1 ? 1400 : 1200,
      };
    });

    return {
      setup: () => {
        setDemoActive(true);
        setTheme(demoTheme);
        setRound(deal);
        setFound([]);
        setResult(null);
      },
      teardown: () => {
        setTheme(saved.theme);
        setRound(saved.round);
        setFound(saved.found);
        setResult(saved.result);
        setDemoActive(false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: 'Find every word from the list hidden in the grid. Here words run across or down; harder levels add diagonals.',
          textAr: 'اعثر على كل كلمات القائمة المخفية في الشبكة. هنا تسير الكلمات أفقياً أو عمودياً، والمستويات الأصعب تضيف الأقطار.',
          focus: () => registry.rect('grid'),
          readMs: 4000,
        },
        {
          titleEn: 'The word list',
          titleAr: 'قائمة الكلمات',
          textEn: 'These are the words to find. Each word you find is crossed off here.',
          textAr: 'هذه هي الكلمات المطلوبة. كل كلمة تجدها تُشطب من هنا.',
          focus: () => registry.rect('words'),
        },
        ...moveSteps,
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'Pick a word, find its rarest letter, like K or Z, then check the lines around it. Good luck!',
          textAr: 'اختر كلمة وابحث عن أندر حروفها مثل K أو Z، ثم افحص الخطوط من حوله. بالتوفيق!',
        },
      ],
    };
  }, [found, latestRound, registry, result, round, theme]);

  return (
    <ArcadeShell
      game="word_search"
      demo={buildDemo}
      roundKey={roundKey}
      onNewGame={newGame}
      result={result}
      hud={
        <>
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
          <HudChip
            skin={skin}
            icon="checkmark-done-outline"
            value={`${found.length}/${round.words.length}`}
            highlight={found.length === round.words.length}
          />
        </>
      }
      controls={
        <>
          <View style={styles.buttonRow}>
            {([8, 10, 12] as GridSize[]).map((s) => (
              <ArcadeButton
                key={s}
                skin={skin}
                variant="secondary"
                active={size === s}
                label={`${s}×${s}`}
                onPress={() => {
                  setSize(s);
                  startRound(s, difficulty);
                }}
              />
            ))}
          </View>
          <View style={styles.buttonRow}>
            {(
              [
                ['easy', L('Easy', 'سهل')],
                ['normal', L('Normal', 'عادي')],
                ['hard', L('Hard', 'صعب')],
              ] as [SearchDifficulty, string][]
            ).map(([d, label]) => (
              <ArcadeButton
                key={d}
                skin={skin}
                variant="secondary"
                active={difficulty === d}
                label={label}
                onPress={() => {
                  setDifficulty(d);
                  startRound(size, d);
                }}
              />
            ))}
          </View>
          <WordList words={words} found={found} skin={skin} registry={registry} />
        </>
      }
    >
      {({ width, height, celebrate }) => (
        <View style={styles.boardWrap}>
          <LinearGradient
            colors={skin.gradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.themeTag}
          >
            <Text style={styles.themeTagText}>{themeName}</Text>
          </LinearGradient>
          <SearchBoard
            round={round}
            found={found}
            width={width}
            height={height - 30}
            skin={skin}
            locked={result !== null}
            celebrate={celebrate}
            onSelect={onSelect}
            registry={registry}
            bindDrag={bindDrag}
          />
        </View>
      )}
    </ArcadeShell>
  );
}

const styles = StyleSheet.create({
  boardWrap: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  themeTag: {
    paddingHorizontal: 14,
    height: 24,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeTagText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  boardFrame: { borderRadius: RADIUS.md, borderWidth: 1, ...SHADOWS.card },
  row: { flexDirection: 'row' },
  cell: { alignItems: 'center', justifyContent: 'center' },
  letter: { fontWeight: '800' },
  buttonRow: { flexDirection: 'row', gap: 6 },
  wordList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    padding: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    justifyContent: 'center',
  },
  wordChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  wordDot: { width: 8, height: 8, borderRadius: 4 },
  wordText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },
  struck: { textDecorationLine: 'line-through' },
});
