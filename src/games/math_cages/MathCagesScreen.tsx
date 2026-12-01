import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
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
import { CageOp, cageSatisfied, generateMathCages, MathPuzzle, opSymbol } from './engine';
import { MATH_DEMO_SIZE, mathDemoDeal, planMathDemo } from './demo';

const SIZES = [4, 5, 6] as const;

const withAlpha = (hex: string, alpha: number) =>
  /^#[0-9a-f]{6}$/i.test(hex)
    ? `${hex}${Math.round(alpha * 255)
        .toString(16)
        .padStart(2, '0')}`
    : hex;

/* ---------------------------------- Cell ---------------------------------- */

interface CellProps {
  index: number;
  size: number;
  n: number;
  value: number;
  notes: number;
  selected: boolean;
  related: boolean;
  label: string | null;
  skin: ArcadeSkin;
  onPress: (i: number) => void;
  /** Callback ref for demo spotlights. */
  register: ReturnType<ViewRegistry['tag']>;
}

const Cell = memo(function Cell({
  index,
  size,
  n,
  value,
  notes,
  selected,
  related,
  label,
  skin,
  onPress,
  register,
}: CellProps) {
  const [pop] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!value) return;
    pop.setValue(0.6);
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 160, useNativeDriver: true }).start();
  }, [pop, value]);

  const labelSize = Math.max(8, Math.floor(size * 0.2));
  const noteSize = Math.max(7, Math.floor(size * 0.18));
  const bg = selected ? withAlpha(skin.accent, 0.28) : related ? skin.surfaceAlt : skin.surface;

  return (
    <Pressable
      ref={register}
      onPress={() => onPress(index)}
      style={[styles.cell, { width: size, height: size, backgroundColor: bg }]}
    >
      {label !== null && (
        <Text
          numberOfLines={1}
          style={[
            styles.cageLabel,
            {
              fontSize: labelSize,
              lineHeight: labelSize + 2,
              color: skin.accentDark,
              top: 2,
              left: 4,
            },
          ]}
        >
          {label}
        </Text>
      )}
      {value ? (
        <Animated.Text
          style={{
            fontSize: Math.floor(size * 0.48),
            fontWeight: '800',
            color: skin.text,
            transform: [{ scale: pop }],
            marginTop: labelSize * 0.5,
          }}
        >
          {value}
        </Animated.Text>
      ) : notes ? (
        <View style={[styles.notes, { top: labelSize + 3, paddingHorizontal: size * 0.08 }]}>
          {Array.from({ length: n }, (_, k) => k + 1).map((d) => (
            <Text
              key={d}
              style={{
                width: '33.3%',
                textAlign: 'center',
                fontSize: noteSize,
                lineHeight: noteSize + 2,
                color: skin.textMuted,
                fontWeight: '700',
              }}
            >
              {notes & (1 << d) ? d : ' '}
            </Text>
          ))}
        </View>
      ) : null}
    </Pressable>
  );
});

/* ---------------------------------- Board --------------------------------- */

interface BoardProps {
  puzzle: MathPuzzle;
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
  const n = puzzle.size;
  const total = cell * n;
  const { cageOf, cages } = puzzle;

  const labels = useMemo(() => {
    const out = new Array<string | null>(n * n).fill(null);
    for (const cage of cages) out[cage.cells[0]] = `${cage.target}${opSymbol(cage.op)}`;
    return out;
  }, [cages, n]);

  const lines = useMemo(() => {
    const out: { x1: number; y1: number; x2: number; y2: number; thick: boolean }[] = [];
    for (let k = 1; k < n; k++) {
      for (let j = 0; j < n; j++) {
        // Vertical edge between (j, k-1) and (j, k)
        out.push({
          x1: k * cell,
          y1: j * cell,
          x2: k * cell,
          y2: (j + 1) * cell,
          thick: cageOf[j * n + k - 1] !== cageOf[j * n + k],
        });
        // Horizontal edge between (k-1, j) and (k, j)
        out.push({
          x1: j * cell,
          y1: k * cell,
          x2: (j + 1) * cell,
          y2: k * cell,
          thick: cageOf[(k - 1) * n + j] !== cageOf[k * n + j],
        });
      }
    }
    // Thin lines first so thick cage walls draw on top.
    return out.sort((a, b) => Number(a.thick) - Number(b.thick));
  }, [cageOf, cell, n]);

  const selCage = selected !== null ? cageOf[selected] : -1;

  return (
    <View
      ref={registry.tag('board')}
      collapsable={false}
      style={[
        styles.board,
        {
          width: total + 6,
          height: total + 6,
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
            n={n}
            value={v}
            notes={notes[i]}
            selected={selected === i}
            related={selCage !== -1 && cageOf[i] === selCage && selected !== i}
            label={labels[i]}
            skin={skin}
            onPress={onSelect}
            register={registry.tag(`m${i}`)}
          />
        ))}
      </View>
      <Svg width={total} height={total} style={StyleSheet.absoluteFill} pointerEvents="none">
        {lines.map((l, k) => (
          <Line
            key={k}
            x1={l.x1}
            y1={l.y1}
            x2={l.x2}
            y2={l.y2}
            stroke={l.thick ? skin.text : skin.border}
            strokeWidth={l.thick ? 3 : 1}
            strokeLinecap="round"
          />
        ))}
      </Svg>
    </View>
  );
});

/* --------------------------------- Screen --------------------------------- */

interface Burst {
  id: number;
  label: string;
}

function Celebrator({ burst, celebrate }: { burst: Burst | null; celebrate: (l: string) => void }) {
  const id = burst?.id;
  const label = burst?.label;
  useEffect(() => {
    if (id && label) celebrate(label);
    // Only a new burst id should fire.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return null;
}

export default function MathCagesScreen() {
  const skin = useArcadeSkin('math_cages');
  const L = useLocalText();
  const { triggerHaptic } = usePlayer();
  const { width: winW, height: winH } = useWindowDimensions();
  const landscape = winW > winH;

  const [size, setSize] = useState<number>(4);
  const [puzzle, setPuzzle] = useState<MathPuzzle>(() => generateMathCages(4));
  const [board, setBoard] = useState<number[]>(() => new Array<number>(16).fill(0));
  const [notes, setNotes] = useState<number[]>(() => new Array<number>(16).fill(0));
  const [selected, setSelected] = useState<number | null>(null);
  const [notesMode, setNotesMode] = useState(false);
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [burst, setBurst] = useState<Burst | null>(null);
  const [demoActive, setDemoActive] = useState(false);
  const seconds = useGameTimer(result === null && !demoActive, roundKey);
  const registry = useViewRegistry();

  // Latest state for the demo (built and run from callbacks, after renders).
  const latest = useRef({ size, puzzle, board, notes, selected, notesMode, result });
  const enterRef = useRef<(i: number, digit: number) => void>(() => {});
  useEffect(() => {
    latest.current = { size, puzzle, board, notes, selected, notesMode, result };
  });

  const startRound = useCallback((n: number) => {
    setPuzzle(generateMathCages(n));
    setBoard(new Array<number>(n * n).fill(0));
    setNotes(new Array<number>(n * n).fill(0));
    setSelected(null);
    setNotesMode(false);
    setResult(null);
    setRoundKey((k) => k + 1);
  }, []);

  const newGame = useCallback(() => startRound(size), [size, startRound]);

  const changeSize = (n: number) => {
    if (n === size) return;
    setSize(n);
    startRound(n);
  };

  const onSelect = useCallback((i: number) => setSelected(i), []);
  const n = puzzle.size;

  const enterAt = (i: number, digit: number) => {
    if (result) return;
    if (notesMode && digit) {
      if (board[i]) return;
      const next = notes.slice();
      next[i] ^= 1 << digit;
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
      const r = Math.floor(i / n);
      const c = i % n;
      for (let j = 0; j < n * n; j++) {
        if (Math.floor(j / n) === r || j % n === c) nextNotes[j] &= ~(1 << digit);
      }
      setNotes(nextNotes);
    }
    triggerHaptic('light');

    if (nextBoard.every((v, k) => v === puzzle.solution[k])) {
      setBurst((b) => ({ id: (b?.id ?? 0) + 1, label: L('Solved!', 'تم الحل!') }));
      setResult({
        outcome: 'win',
        timeSec: seconds,
        score: Math.max(100, n * 400 - seconds * 2),
        stats: [
          { label: L('Time', 'الوقت'), value: formatTime(seconds) },
          { label: L('Grid', 'الشبكة'), value: `${n}×${n}` },
          { label: L('Cages', 'الأقفاص'), value: String(puzzle.cages.length) },
        ],
      });
      return;
    }
    if (digit) {
      const cage = puzzle.cages[puzzle.cageOf[i]];
      const vals = cage.cells.map((c) => nextBoard[c]);
      if (
        cage.cells.length > 1 &&
        vals.every(Boolean) &&
        cageSatisfied(cage.op, cage.target, vals)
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

  // "Watch a demo": a fixed 4×4 puzzle whose first certain cells fill themselves.
  const buildDemo = useCallback((): DemoScript | null => {
    const deal = mathDemoDeal();
    const plan = planMathDemo(deal);
    if (plan.length === 0) return null;
    const saved = latest.current;
    const dn = deal.size;
    const labelOf = (k: number) => `${deal.cages[k].target}${opSymbol(deal.cages[k].op)}`;
    const needsEn = (op: CageOp, t: number) =>
      op === '+'
        ? `numbers that add up to ${t}`
        : op === '-'
          ? `two numbers that differ by ${t}`
          : op === '*'
            ? `numbers that multiply to ${t}`
            : `two numbers where one is ${t} times the other`;
    const needsAr = (op: CageOp, t: number) =>
      op === '+'
        ? `أرقاماً مجموعها ${t}`
        : op === '-'
          ? `رقمين الفرق بينهما ${t}`
          : op === '*'
            ? `أرقاماً حاصل ضربها ${t}`
            : `رقمين أحدهما ${t} أضعاف الآخر`;

    const board = new Array<number>(dn * dn).fill(0);
    const moveSteps: DemoStep[] = plan.map((m) => {
      const cage = deal.cages[m.cage];
      const label = labelOf(m.cage);
      const v = m.value;
      const r = Math.floor(m.cell / dn);
      const c = m.cell % dn;
      let step: DemoStep;
      if (m.reason === 'given') {
        step = {
          titleEn: 'Free number',
          titleAr: 'رقم مجاني',
          textEn: `A one-cell cage shows its own answer. This cage says ${v}, so the cell is ${v}.`,
          textAr: `القفص ذو الخانة الواحدة يعرض جوابه. هذا القفص يقول ${v}، إذن الخانة هي ${v}.`,
          focus: () => registry.rect(`m${m.cell}`),
        };
      } else if (m.reason === 'mixed') {
        const ex = m.options.filter((d) => d !== v);
        const inRow = ex.every((d) => Array.from({ length: dn }, (_, x) => board[r * dn + x]).includes(d));
        const inCol = ex.every((d) => Array.from({ length: dn }, (_, y) => board[y * dn + c]).includes(d));
        const whereEn = inCol ? `Column ${c + 1}` : inRow ? `Row ${r + 1}` : 'Its row and column';
        const whereAr = inCol ? `العمود ${c + 1}` : inRow ? `الصف ${r + 1}` : 'صفها وعمودها';
        step = {
          titleEn: 'Narrow it down',
          titleAr: 'ضيّق الاحتمالات',
          textEn: `The ${label} cage needs ${needsEn(cage.op, cage.target)}, so this cell is ${m.options.join(' or ')}. ${whereEn} already has ${ex.join(' and ')}, so it's ${v}.`,
          textAr: `قفص ${label} يحتاج ${needsAr(cage.op, cage.target)}، فهذه الخانة ${m.options.join(' أو ')}. ${whereAr} فيه ${ex.join(' و')} بالفعل، إذن هي ${v}.`,
          focus: () => registry.union(cage.cells.map((x) => `m${x}`)),
        };
      } else if (m.reason === 'cage') {
        const have = cage.cells.filter((x) => x !== m.cell && board[x]).map((x) => board[x]);
        step = {
          titleEn: 'Finish the cage',
          titleAr: 'أكمل القفص',
          textEn: have.length
            ? `The ${label} cage needs ${needsEn(cage.op, cage.target)}. With ${have.join(' and ')} already in it, only ${v} works here.`
            : `The ${label} cage needs ${needsEn(cage.op, cage.target)}. Only ${v} works in this cell.`,
          textAr: have.length
            ? `قفص ${label} يحتاج ${needsAr(cage.op, cage.target)}. ومع وجود ${have.join(' و')} فيه، لا يصلح هنا إلا ${v}.`
            : `قفص ${label} يحتاج ${needsAr(cage.op, cage.target)}. لا يصلح في هذه الخانة إلا ${v}.`,
          focus: () => registry.union(cage.cells.map((x) => `m${x}`)),
        };
      } else {
        const cells =
          m.line === 'row'
            ? Array.from({ length: dn }, (_, x) => r * dn + x)
            : Array.from({ length: dn }, (_, y) => y * dn + c);
        step = {
          titleEn: 'Last in line',
          titleAr: 'الأخير في السطر',
          textEn: `${m.line === 'row' ? `Row ${r + 1}` : `Column ${c + 1}`} has one empty cell left, and ${v} is the only number it is missing.`,
          textAr: `بقيت في ${m.line === 'row' ? `الصف ${r + 1}` : `العمود ${c + 1}`} خانة فارغة واحدة، و${v} هو الرقم الوحيد الناقص.`,
          focus: () => registry.union(cells.map((x) => `m${x}`)),
        };
      }
      board[m.cell] = v;
      return {
        ...step,
        run: () => {
          const s = latest.current;
          if (s.puzzle !== deal || s.board[m.cell] !== 0) return;
          setSelected(m.cell);
          enterRef.current(m.cell, v);
        },
        afterMs: 1300,
      };
    });

    return {
      setup: () => {
        setDemoActive(true);
        setSize(MATH_DEMO_SIZE);
        setPuzzle(deal);
        setBoard(new Array<number>(dn * dn).fill(0));
        setNotes(new Array<number>(dn * dn).fill(0));
        setSelected(null);
        setNotesMode(false);
        setResult(null);
      },
      teardown: () => {
        setSize(saved.size);
        setPuzzle(saved.puzzle);
        setBoard(saved.board);
        setNotes(saved.notes);
        setSelected(saved.selected);
        setNotesMode(saved.notesMode);
        setResult(saved.result);
        setDemoActive(false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: `Fill each row and column with 1 to ${dn}, once each. The numbers in each bold cage must make its target with its sign.`,
          textAr: `املأ كل صف وعمود بالأرقام من 1 إلى ${dn} دون تكرار. أرقام كل قفص يجب أن تعطي ناتجه بالعملية المكتوبة.`,
          focus: () => registry.rect('board'),
          readMs: 4400,
        },
        ...moveSteps,
        {
          titleEn: 'Use notes',
          titleAr: 'استخدم الملاحظات',
          textEn: 'Turn on Notes to jot the numbers a cage allows in each cell, then cross them off as rows and columns fill up.',
          textAr: 'فعّل الملاحظات لتدوين الأرقام التي يسمح بها القفص في كل خانة، ثم احذفها مع امتلاء الصفوف والأعمدة.',
          focus: () => registry.rect('tools'),
        },
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'Start with one-cell cages and cages with few options, like a big difference or product. Each number you place narrows its row and column.',
          textAr: 'ابدأ بالأقفاص ذات الخانة الواحدة والأقفاص قليلة الاحتمالات، كفرق كبير أو ناتج ضرب كبير. كل رقم تضعه يضيّق احتمالات صفه وعموده.',
        },
      ],
    };
  }, [registry]);

  const controls = (
    <View style={styles.controls}>
      <View style={styles.row}>
        {SIZES.map((s) => (
          <ArcadeButton
            key={s}
            skin={skin}
            label={`${s}×${s}`}
            variant="secondary"
            active={size === s}
            onPress={() => changeSize(s)}
          />
        ))}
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
        {Array.from({ length: n }, (_, k) => k + 1).map((d) => (
          <Pressable
            key={d}
            onPress={() => enter(d)}
            style={({ pressed }) => [
              styles.padKey,
              landscape ? styles.padKeySide : styles.padKeyRow,
              {
                backgroundColor: notesMode ? skin.surfaceAlt : skin.surface,
                borderColor: skin.border,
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
      game="math_cages"
      demo={buildDemo}
      roundKey={roundKey}
      onNewGame={newGame}
      result={result}
      hud={
        <>
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
          <HudChip skin={skin} icon="grid-outline" value={`${n}×${n}`} />
          {notesMode && (
            <HudChip skin={skin} icon="pencil" value={L('Notes', 'ملاحظات')} highlight />
          )}
        </>
      }
      controls={controls}
    >
      {({ width, height, celebrate }) => {
        const cell = Math.max(24, Math.floor(Math.min((width - 6) / n, (height - 6) / n)));
        return (
          <>
            <Celebrator burst={burst} celebrate={celebrate} />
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
          </>
        );
      }}
    </ArcadeShell>
  );
}

const styles = StyleSheet.create({
  board: {
    borderWidth: 3,
    borderRadius: 8,
    overflow: 'hidden',
    ...SHADOWS.card,
  },
  cell: { alignItems: 'center', justifyContent: 'center' },
  cageLabel: { position: 'absolute', fontWeight: '900' },
  notes: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'center',
  },
  controls: { gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  pad: { flexDirection: 'row', gap: 6, justifyContent: 'center' },
  padSide: { flexWrap: 'wrap' },
  padKey: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    ...SHADOWS.soft,
  },
  padKeyRow: { flex: 1, height: 48 },
  padKeySide: { width: '30%', height: 42 },
  padText: { fontSize: 20, fontWeight: '900' },
});
