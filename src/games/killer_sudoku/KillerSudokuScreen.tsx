import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Line } from 'react-native-svg';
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
import { usePlayer } from '../../context/PlayerContext';
import type { ArcadeSkin } from '../../data/extraSkins';
import { RADIUS, SHADOWS } from '../../theme';
import { DemoScript, DemoStep, useViewRegistry, ViewRegistry } from '../../components/GameDemo';
import { generateKillerSudoku, isSolved, KillerDifficulty, KillerPuzzle } from './engine';
import { killerDemoDeal, planKillerDemo } from './demo';

const withAlpha = (hex: string, alpha: number) =>
  /^#[0-9a-f]{6}$/i.test(hex)
    ? `${hex}${Math.round(alpha * 255)
        .toString(16)
        .padStart(2, '0')}`
    : hex;

const rowOf = (i: number) => Math.floor(i / 9);
const colOf = (i: number) => i % 9;
const boxOf = (i: number) => Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);
const isPeer = (a: number, b: number) =>
  rowOf(a) === rowOf(b) || colOf(a) === colOf(b) || boxOf(a) === boxOf(b);

/* ---------------------------------- Cell ---------------------------------- */

interface CellProps {
  index: number;
  size: number;
  value: number;
  notes: number;
  given: boolean;
  selected: boolean;
  related: boolean;
  sameDigit: boolean;
  label: number | null;
  skin: ArcadeSkin;
  onPress: (i: number) => void;
  /** Callback ref for demo spotlights. */
  register: ReturnType<ViewRegistry['tag']>;
}

const Cell = memo(function Cell({
  index,
  size,
  value,
  notes,
  given,
  selected,
  related,
  sameDigit,
  label,
  skin,
  onPress,
  register,
}: CellProps) {
  const [pop] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!value || given) return;
    pop.setValue(0.6);
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 160, useNativeDriver: true }).start();
  }, [given, pop, value]);

  const bg = selected
    ? withAlpha(skin.accent, 0.28)
    : sameDigit
      ? withAlpha(skin.accent, 0.16)
      : related
        ? skin.surfaceAlt
        : skin.surface;
  const labelSize = Math.max(7, Math.floor(size * 0.22));
  const noteSize = Math.max(6, Math.floor(size * 0.2));

  return (
    <Pressable
      ref={register}
      onPress={() => onPress(index)}
      style={[styles.cell, { width: size, height: size, backgroundColor: bg }]}
    >
      {label !== null && (
        <Text
          style={[
            styles.cageLabel,
            {
              fontSize: labelSize,
              color: skin.textMuted,
              top: 1,
              left: 2,
              lineHeight: labelSize + 1,
            },
          ]}
        >
          {label}
        </Text>
      )}
      {value ? (
        <Animated.Text
          style={{
            fontSize: Math.floor(size * 0.52),
            fontWeight: given ? '900' : '700',
            color: given ? skin.text : skin.accent,
            transform: [{ scale: pop }],
          }}
        >
          {value}
        </Animated.Text>
      ) : notes ? (
        <View
          style={[styles.notes, { paddingTop: labelSize * 0.6, paddingHorizontal: size * 0.08 }]}
        >
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
            <Text
              key={d}
              style={{
                width: '33.3%',
                textAlign: 'center',
                fontSize: noteSize,
                lineHeight: noteSize + 1,
                color: skin.textMuted,
                fontWeight: '700',
              }}
            >
              {notes & (1 << (d - 1)) ? d : ' '}
            </Text>
          ))}
        </View>
      ) : null}
    </Pressable>
  );
});

/* ---------------------------------- Board --------------------------------- */

interface BoardProps {
  puzzle: KillerPuzzle;
  board: number[];
  notes: number[];
  selected: number | null;
  cell: number;
  skin: ArcadeSkin;
  onSelect: (i: number) => void;
  registry: ViewRegistry;
}

const Board = memo(function Board({
  puzzle,
  board,
  notes,
  selected,
  cell,
  skin,
  onSelect,
  registry,
}: BoardProps) {
  const total = cell * 9;
  const { cageOf, cages } = puzzle;

  // Cage label sits in the first (top-left) cell of each cage.
  const labels = useMemo(() => {
    const out = new Array<number | null>(81).fill(null);
    for (const cage of cages) out[cage.cells[0]] = cage.sum;
    return out;
  }, [cages]);

  const cageLines = useMemo(() => {
    const inset = Math.max(2, Math.round(cell * 0.09));
    const labelW = Math.max(9, Math.floor(cell * 0.22)) * 1.4 + 2;
    const labelH = Math.max(7, Math.floor(cell * 0.22)) + 3;
    const same = (a: number, r: number, c: number) =>
      r >= 0 && r < 9 && c >= 0 && c < 9 && cageOf[r * 9 + c] === cageOf[a];
    const lines: { x1: number; y1: number; x2: number; y2: number }[] = [];
    for (let i = 0; i < 81; i++) {
      const r = rowOf(i);
      const c = colOf(i);
      const x0 = c * cell;
      const y0 = r * cell;
      const x1 = x0 + cell;
      const y1 = y0 + cell;
      const isLabel = labels[i] !== null;
      const top = !same(i, r - 1, c);
      const bottom = !same(i, r + 1, c);
      const left = !same(i, r, c - 1);
      const right = !same(i, r, c + 1);
      // How far in from the cell corner an edge line starts: pulled in at an
      // outer corner, flush where the cage edge continues straight into the
      // next cell, pushed out past the corner at an inner (concave) corner.
      const ext = (sideBoundary: boolean, diagSame: boolean) =>
        sideBoundary ? inset : diagSame ? -inset : 0;
      if (top) {
        const a = ext(left, same(i, r - 1, c - 1));
        const b = ext(right, same(i, r - 1, c + 1));
        const start = isLabel ? Math.max(a, labelW) : a;
        lines.push({ x1: x0 + start, y1: y0 + inset, x2: x1 - b, y2: y0 + inset });
      }
      if (bottom) {
        const a = ext(left, same(i, r + 1, c - 1));
        const b = ext(right, same(i, r + 1, c + 1));
        lines.push({ x1: x0 + a, y1: y1 - inset, x2: x1 - b, y2: y1 - inset });
      }
      if (left) {
        const a = ext(top, same(i, r - 1, c - 1));
        const b = ext(bottom, same(i, r + 1, c - 1));
        const start = isLabel ? Math.max(a, labelH) : a;
        lines.push({ x1: x0 + inset, y1: y0 + start, x2: x0 + inset, y2: y1 - b });
      }
      if (right) {
        const a = ext(top, same(i, r - 1, c + 1));
        const b = ext(bottom, same(i, r + 1, c + 1));
        lines.push({ x1: x1 - inset, y1: y0 + a, x2: x1 - inset, y2: y1 - b });
      }
    }
    return lines.filter((l) => l.x2 - l.x1 > 0.5 || l.y2 - l.y1 > 0.5);
  }, [cageOf, cell, labels]);

  const selValue = selected !== null ? board[selected] : 0;

  return (
    <View
      ref={registry.tag('board')}
      collapsable={false}
      style={[
        styles.board,
        {
          width: total + 4,
          height: total + 4,
          borderColor: skin.text,
          backgroundColor: skin.surface,
        },
      ]}
    >
      <View
        style={{
          width: total,
          height: total,
          flexDirection: 'row',
          flexWrap: 'wrap',
        }}
      >
        {board.map((v, i) => (
          <Cell
            key={i}
            index={i}
            size={cell}
            value={v}
            notes={notes[i]}
            given={puzzle.givens[i] !== 0}
            selected={selected === i}
            related={selected !== null && selected !== i && isPeer(selected, i)}
            sameDigit={selValue !== 0 && v === selValue && selected !== i}
            label={labels[i]}
            skin={skin}
            onPress={onSelect}
            register={registry.tag(`k${i}`)}
          />
        ))}
      </View>
      <Svg width={total} height={total} style={StyleSheet.absoluteFill} pointerEvents="none">
        {Array.from({ length: 8 }, (_, k) => k + 1).map((k) => {
          const thick = k % 3 === 0;
          return (
            <React.Fragment key={k}>
              <Line
                x1={k * cell}
                y1={0}
                x2={k * cell}
                y2={total}
                stroke={thick ? skin.text : skin.border}
                strokeWidth={thick ? 2 : 1}
              />
              <Line
                x1={0}
                y1={k * cell}
                x2={total}
                y2={k * cell}
                stroke={thick ? skin.text : skin.border}
                strokeWidth={thick ? 2 : 1}
              />
            </React.Fragment>
          );
        })}
        {cageLines.map((l, k) => (
          <Line
            key={`c${k}`}
            x1={l.x1}
            y1={l.y1}
            x2={l.x2}
            y2={l.y2}
            stroke={skin.accentDark}
            strokeWidth={1.2}
            strokeDasharray="3,2.5"
            strokeLinecap="round"
          />
        ))}
      </Svg>
    </View>
  );
});

/* --------------------------------- Screen --------------------------------- */

export default function KillerSudokuScreen() {
  const skin = useArcadeSkin('killer_sudoku');
  const L = useLocalText();
  const { triggerHaptic } = usePlayer();
  const { width: winW, height: winH } = useWindowDimensions();
  const landscape = winW > winH;

  const [difficulty, setDifficulty] = useState<KillerDifficulty>('easy');
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [puzzle, setPuzzle] = useState<KillerPuzzle | null>(null);
  const [board, setBoard] = useState<number[]>(() => new Array<number>(81).fill(0));
  const [notes, setNotes] = useState<number[]>(() => new Array<number>(81).fill(0));
  const [selected, setSelected] = useState<number | null>(null);
  const [notesMode, setNotesMode] = useState(false);
  const [entries, setEntries] = useState(0);
  const [burst, setBurst] = useState<Burst | null>(null);
  const [demoActive, setDemoActive] = useState(false);
  const seconds = useGameTimer(result === null && puzzle !== null && !demoActive, roundKey);
  const registry = useViewRegistry();

  // Latest state for the demo (built and run from callbacks, after renders).
  const latest = useRef({ puzzle, board, notes, selected, notesMode, entries, result });
  const enterRef = useRef<(i: number, digit: number) => void>(() => {});
  useEffect(() => {
    latest.current = { puzzle, board, notes, selected, notesMode, entries, result };
  });

  // Build the puzzle just after the frame paints so the loader shows first.
  useEffect(() => {
    const id = setTimeout(() => {
      const p = generateKillerSudoku(difficulty);
      setPuzzle(p);
      setBoard(p.givens.slice());
      setNotes(new Array<number>(81).fill(0));
    }, 30);
    return () => clearTimeout(id);
  }, [difficulty, roundKey]);

  const newGame = useCallback(() => {
    setPuzzle(null);
    setSelected(null);
    setNotesMode(false);
    setEntries(0);
    setResult(null);
    setRoundKey((k) => k + 1);
  }, []);

  const changeDifficulty = (d: KillerDifficulty) => {
    if (d === difficulty) return;
    setDifficulty(d);
    newGame();
  };

  const onSelect = useCallback((i: number) => setSelected(i), []);

  const enterAt = (i: number, digit: number) => {
    if (!puzzle || result || puzzle.givens[i]) return;
    if (notesMode && digit) {
      if (board[i]) return;
      const next = notes.slice();
      next[i] ^= 1 << (digit - 1);
      setNotes(next);
      triggerHaptic('light');
      return;
    }
    if (!digit && !board[i]) {
      // Erase on an empty cell clears its notes.
      if (notes[i]) {
        const next = notes.slice();
        next[i] = 0;
        setNotes(next);
      }
      return;
    }
    const nextBoard = board.slice();
    nextBoard[i] = digit;
    setBoard(nextBoard);
    if (digit) {
      const nextNotes = notes.slice();
      nextNotes[i] = 0;
      const bit = 1 << (digit - 1);
      for (let j = 0; j < 81; j++) if (j !== i && isPeer(i, j)) nextNotes[j] &= ~bit;
      setNotes(nextNotes);
      setEntries((e) => e + 1);
    }
    triggerHaptic('light');

    if (isSolved(nextBoard, puzzle.solution)) {
      setBurst((b) => ({ id: (b?.id ?? 0) + 1, label: L('Solved!', 'تم الحل!') }));
      setResult({
        outcome: 'win',
        timeSec: seconds,
        score: Math.max(100, 3000 - seconds * 2),
        stats: [
          { label: L('Time', 'الوقت'), value: formatTime(seconds) },
          {
            label: L('Level', 'المستوى'),
            value: difficulty === 'easy' ? L('Easy', 'سهل') : L('Hard', 'صعب'),
          },
          { label: L('Entries', 'الإدخالات'), value: String(entries + 1) },
        ],
      });
      return;
    }
    // A filled cage that adds up is something the player can verify by eye.
    if (digit) {
      const cage = puzzle.cages[puzzle.cageOf[i]];
      const vals = cage.cells.map((c) => nextBoard[c]);
      if (
        cage.cells.length > 1 &&
        vals.every(Boolean) &&
        new Set(vals).size === vals.length &&
        vals.reduce((a, b) => a + b, 0) === cage.sum
      ) {
        setBurst((b) => ({ id: (b?.id ?? 0) + 1, label: L('Cage done', 'اكتمل القفص') }));
      }
    }
  };

  const enter = (digit: number) => {
    if (selected !== null) enterAt(selected, digit);
  };

  useEffect(() => {
    enterRef.current = enterAt;
  });

  // "Watch a demo": a fixed easy puzzle whose first certain cells fill themselves.
  const buildDemo = useCallback((): DemoScript | null => {
    const saved = latest.current;
    if (!saved.puzzle) return null;
    const deal = killerDemoDeal();
    const plan = planKillerDemo(deal);
    if (plan.length === 0) return null;
    const cellsOf = (k: number) => deal.cages[k].cells.map((c) => `k${c}`);

    const board = deal.givens.slice();
    const moveSteps: DemoStep[] = plan.map((m) => {
      const cage = deal.cages[m.cage];
      const v = m.value;
      const sum = cage.sum;
      let step: DemoStep;
      if (m.reason === 'cage1') {
        step = {
          titleEn: 'One-cell cage',
          titleAr: 'قفص بخانة واحدة',
          textEn: `This cage has a single cell and its sum is ${sum}, so the cell must be ${v}. Free digit!`,
          textAr: `هذا القفص فيه خانة واحدة ومجموعه ${sum}، إذن الخانة هي ${v}. رقم مجاني!`,
          focus: () => registry.rect(`k${m.cell}`),
        };
      } else if (m.reason === 'combo') {
        const len = cage.cells.length;
        const combo = (m.combo ?? []).join(' + ');
        const ex = m.excluded ?? [];
        const countEn = ['', 'One', 'Two', 'Three', 'Four', 'Five'][len];
        step = {
          titleEn: 'Only one combo',
          titleAr: 'تركيبة وحيدة',
          textEn: `${countEn} different digits adding up to ${sum} can only be ${combo}. This cell's row, column or box already has ${ex.join(' and ')}, so it's ${v}.`,
          textAr:
            (len === 2
              ? `رقمان مختلفان مجموعهما ${sum} لا يكونان إلا ${combo}. `
              : `${len} أرقام مختلفة مجموعها ${sum} لا تكون إلا ${combo}. `) +
            `صف هذه الخانة أو عمودها أو مربعها فيه ${ex.join(' و')} بالفعل، إذن هي ${v}.`,
          focus: () => registry.union(cellsOf(m.cage)),
        };
      } else if (m.reason === 'rest') {
        const have = cage.cells.filter((c) => c !== m.cell).map((c) => board[c]);
        const math = `${sum} − ${have.join(' − ')} = ${v}`;
        step = {
          titleEn: 'Finish the cage',
          titleAr: 'أكمل القفص',
          textEn: `This cage adds up to ${sum} and already has ${have.join(' and ')}. ${math}, so the last cell is ${v}.`,
          textAr: `مجموع هذا القفص ${sum} وفيه ${have.join(' و')} بالفعل. ${math}، إذن الخانة الأخيرة هي ${v}.`,
          focus: () => registry.union(cellsOf(m.cage)),
        };
      } else {
        step = {
          titleEn: 'Only one fits',
          titleAr: 'رقم واحد يناسب',
          textEn: `This cell's row, column and box already hold every digit except ${v}, so it's ${v}.`,
          textAr: `صف هذه الخانة وعمودها ومربعها تحتوي كل الأرقام عدا ${v}، إذن هي ${v}.`,
          focus: () => registry.rect(`k${m.cell}`),
        };
      }
      board[m.cell] = v;
      return {
        ...step,
        run: () => {
          const s = latest.current;
          if (!s.puzzle || s.board[m.cell] !== 0 || s.puzzle.solution[m.cell] !== v) return;
          setSelected(m.cell);
          enterRef.current(m.cell, v);
        },
        afterMs: 1300,
      };
    });

    return {
      setup: () => {
        setDemoActive(true);
        setPuzzle(deal);
        setBoard(deal.givens.slice());
        setNotes(new Array<number>(81).fill(0));
        setSelected(null);
        setNotesMode(false);
        setResult(null);
      },
      teardown: () => {
        setResult(saved.result);
        setPuzzle(saved.puzzle);
        setBoard(saved.board);
        setNotes(saved.notes);
        setSelected(saved.selected);
        setNotesMode(saved.notesMode);
        setEntries(saved.entries);
        setDemoActive(false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: 'Place 1 to 9 once in every row, column and box. The digits in each dashed cage add up to its small number, with no repeats.',
          textAr: 'ضع الأرقام من 1 إلى 9 مرة واحدة في كل صف وعمود ومربع. مجموع أرقام كل قفص منقّط يساوي رقمه الصغير، دون تكرار.',
          focus: () => registry.rect('board'),
          readMs: 4600,
        },
        ...moveSteps,
        {
          titleEn: 'Use notes',
          titleAr: 'استخدم الملاحظات',
          textEn: 'Unsure about a cell? Turn on Notes to pencil in the digits its cage allows, then cross them off as the grid fills.',
          textAr: 'لست متأكداً من خانة؟ فعّل الملاحظات لتدوين الأرقام التي يسمح بها قفصها، ثم احذفها مع امتلاء الشبكة.',
          focus: () => registry.rect('tools'),
        },
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'Start with very small or very large cage sums: they have few combinations. Every certain digit unlocks the cages next to it.',
          textAr: 'ابدأ بالأقفاص ذات المجاميع الصغيرة جداً أو الكبيرة جداً، فتركيباتها قليلة. كل رقم مؤكد يفتح الأقفاص المجاورة له.',
        },
      ],
    };
  }, [registry]);

  const counts = useMemo(() => {
    const c = new Array<number>(10).fill(0);
    for (const v of board) c[v]++;
    return c;
  }, [board]);

  const controls = (
    <View style={styles.controls}>
      <View style={styles.row}>
        <ArcadeButton
          skin={skin}
          label={L('Easy', 'سهل')}
          variant="secondary"
          active={difficulty === 'easy'}
          onPress={() => changeDifficulty('easy')}
        />
        <ArcadeButton
          skin={skin}
          label={L('Hard', 'صعب')}
          variant="secondary"
          active={difficulty === 'hard'}
          onPress={() => changeDifficulty('hard')}
        />
      </View>
      <View style={styles.row} ref={registry.tag('tools')} collapsable={false}>
        <ArcadeButton
          skin={skin}
          icon="pencil"
          label={L('Notes', 'ملاحظات')}
          variant="secondary"
          active={notesMode}
          onPress={() => setNotesMode((m) => !m)}
        />
        <ArcadeButton
          skin={skin}
          icon="backspace-outline"
          label={L('Erase', 'مسح')}
          variant="secondary"
          onPress={() => enter(0)}
        />
      </View>
      <View style={[styles.pad, landscape && styles.padSide]}>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
          <Pressable
            key={d}
            onPress={() => enter(d)}
            style={({ pressed }) => [
              styles.padKey,
              landscape ? styles.padKeySide : styles.padKeyRow,
              {
                backgroundColor: notesMode ? skin.surfaceAlt : skin.surface,
                borderColor: skin.border,
                opacity: counts[d] >= 9 ? 0.4 : 1,
              },
              pressed && { transform: [{ scale: 0.92 }] },
            ]}
          >
            <Text style={[styles.padText, { color: notesMode ? skin.textMuted : skin.accent }]}>
              {d}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );

  return (
    <ArcadeShell
      game="killer_sudoku"
      demo={buildDemo}
      roundKey={roundKey}
      onNewGame={newGame}
      result={result}
      hud={
        <>
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
          <HudChip
            skin={skin}
            icon="speedometer-outline"
            value={difficulty === 'easy' ? L('Easy', 'سهل') : L('Hard', 'صعب')}
          />
          {notesMode && (
            <HudChip skin={skin} icon="pencil" value={L('Notes', 'ملاحظات')} highlight />
          )}
        </>
      }
      controls={controls}
    >
      {({ width, height, celebrate }) => {
        const cell = Math.max(16, Math.floor(Math.min((width - 4) / 9, (height - 4) / 9)));
        return (
          <>
            <Celebrator burst={burst} celebrate={celebrate} />
            {puzzle ? (
              <Board
                puzzle={puzzle}
                board={board}
                notes={notes}
                selected={selected}
                cell={cell}
                skin={skin}
                onSelect={onSelect}
                registry={registry}
              />
            ) : (
              <View style={styles.loading}>
                <ActivityIndicator color={skin.accent} />
                <Text style={[styles.loadingText, { color: skin.textMuted }]}>
                  {L('Building puzzle...', 'جارٍ بناء اللغز...')}
                </Text>
              </View>
            )}
          </>
        );
      }}
    </ArcadeShell>
  );
}

interface Burst {
  id: number;
  label: string;
}

/** Fires the shell's celebration badge whenever a new burst is queued. */
function Celebrator({ burst, celebrate }: { burst: Burst | null; celebrate: (l: string) => void }) {
  const id = burst?.id;
  const label = burst?.label;
  useEffect(() => {
    if (id && label) celebrate(label);
    // Only a new burst id should fire; celebrate identity may change with the skin.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return null;
}

const styles = StyleSheet.create({
  board: {
    borderWidth: 2,
    borderRadius: 6,
    overflow: 'hidden',
    ...SHADOWS.card,
  },
  cell: { alignItems: 'center', justifyContent: 'center' },
  cageLabel: { position: 'absolute', fontWeight: '800' },
  notes: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'center',
  },
  controls: { gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  pad: { flexDirection: 'row', gap: 5, justifyContent: 'center' },
  padSide: { flexWrap: 'wrap' },
  padKey: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    ...SHADOWS.soft,
  },
  padKeyRow: { flex: 1, height: 46 },
  padKeySide: { width: '30%', height: 40 },
  padText: { fontSize: 20, fontWeight: '900' },
  loading: { alignItems: 'center', gap: 10 },
  loadingText: { fontSize: 13, fontWeight: '700' },
});
