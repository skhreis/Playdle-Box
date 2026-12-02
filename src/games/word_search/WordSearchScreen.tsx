import React, { memo, useEffect, useLayoutEffect, useMemo, useState } from 'react';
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
import { randomTheme, WordTheme } from '../words/themes';
import { useStableCallback } from '../words/useLatest';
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
  }, [drag, cell, size, locked, onSelect, celebrate, shake]);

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
      <View style={{ width: px, height: px }}>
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
}: {
  words: string[];
  found: FoundWord[];
  skin: ArcadeSkin;
}) {
  const colorOf = new Map(found.map((f) => [f.word, f.color]));
  return (
    <View style={[styles.wordList, { backgroundColor: skin.surface, borderColor: skin.border }]}>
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
  const seconds = useGameTimer(result === null, roundKey);
  const colors = useMemo(() => bandColors(skin), [skin]);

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

  return (
    <ArcadeShell
      game="word_search"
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
          <WordList words={words} found={found} skin={skin} />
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
