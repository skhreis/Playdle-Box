import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  GestureResponderEvent,
  PanResponder,
  PanResponderGestureState,
  PanResponderInstance,
  StyleSheet,
  View,
} from 'react-native';
import Svg, { Circle, Line, Polyline, Rect } from 'react-native-svg';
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
import {
  cutOthers,
  extendPath,
  generateLevel,
  isConnected,
  isSolved,
  Paths,
  PipeLevel,
  walk,
} from './engine';
import { DemoScript, DemoStep, useViewRegistry, ViewRegistry } from '../../components/GameDemo';
import type { Rect as ScreenRect, ViewHandle } from '../../components/CardDrag';
import { drawPipe, pipeDemoLevel, planPipeDemo } from './demo';

const SIZES = [5, 6, 7] as const;

// Pipe colours are game content: one set for light boards, one for dark.
const PALETTE_LIGHT = [
  '#E11D48',
  '#2563EB',
  '#16A34A',
  '#D97706',
  '#9333EA',
  '#0891B2',
  '#EA580C',
  '#DB2777',
  '#4D7C0F',
];
const PALETTE_DARK = [
  '#FB7185',
  '#60A5FA',
  '#4ADE80',
  '#FACC15',
  '#C084FC',
  '#22D3EE',
  '#FB923C',
  '#F472B6',
  '#A3E635',
];

function isDarkColor(hex: string): boolean {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return false;
  const v = parseInt(m[1], 16);
  const lum = (0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255;
  return lum < 0.5;
}

const emptyPaths = (level: PipeLevel): Paths => level.pairs.map(() => []);

/** Window rectangle around some cells of the board tagged 'board'. */
async function cellsRect(registry: ViewRegistry, cells: number[], n: number): Promise<ScreenRect | null> {
  const b = await registry.rect('board');
  if (!b) return null;
  const s = b.width / n;
  const rows = cells.map((i) => Math.floor(i / n));
  const cols = cells.map((i) => i % n);
  const r0 = Math.min(...rows);
  const c0 = Math.min(...cols);
  return {
    x: b.x + c0 * s,
    y: b.y + r0 * s,
    width: (Math.max(...cols) - c0 + 1) * s,
    height: (Math.max(...rows) - r0 + 1) * s,
  };
}

/** Time per cell when the demo draws a pipe. */
const DEMO_DRAW_MS = 85;

/* ------------------------------ Drag controller ----------------------------- */

/**
 * Owns the drawing gesture. The PanResponder lives as long as the board;
 * `configure` feeds it the latest level, layout and callbacks after renders.
 */
class PipeDrag {
  level: PipeLevel | null = null;
  cell = 1;
  locked = false;
  getPaths: () => Paths = () => [];
  onUpdate: (paths: Paths) => void = () => {};
  onCommit: (paths: Paths, color: number, before: Paths) => void = () => {};
  private startX = 0;
  private startY = 0;
  private color = -1;
  private base: Paths = [];
  private before: Paths = [];
  private active: number[] = [];
  readonly responder: PanResponderInstance;

  constructor() {
    this.responder = PanResponder.create({
      onStartShouldSetPanResponder: () => !this.locked,
      onMoveShouldSetPanResponder: () => !this.locked,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => this.grant(e),
      onPanResponderMove: (_e, g) => this.move(g),
      onPanResponderRelease: () => this.release(),
      onPanResponderTerminate: () => this.release(),
    });
  }

  configure(cfg: {
    level: PipeLevel;
    cell: number;
    locked: boolean;
    getPaths: () => Paths;
    onUpdate: (paths: Paths) => void;
    onCommit: (paths: Paths, color: number, before: Paths) => void;
  }) {
    Object.assign(this, cfg);
  }

  private cellAt(x: number, y: number): number {
    const level = this.level;
    if (!level) return -1;
    const n = level.size;
    const c = Math.floor(x / this.cell);
    const r = Math.floor(y / this.cell);
    if (r < 0 || c < 0 || r >= n || c >= n) return -1;
    return r * n + c;
  }

  private compose(): Paths {
    const next = cutOthers(this.base, this.color, this.active);
    next[this.color] = this.active;
    return next;
  }

  private grant(e: GestureResponderEvent) {
    const level = this.level;
    this.color = -1;
    if (!level) return;
    this.startX = e.nativeEvent.locationX;
    this.startY = e.nativeEvent.locationY;
    const idx = this.cellAt(this.startX, this.startY);
    if (idx < 0) return;
    const paths = this.getPaths();
    let color = level.endpointColor[idx];
    let active: number[] = [idx];
    if (color < 0) {
      // Pick up an existing path from the touched cell.
      color = paths.findIndex((p) => p.includes(idx));
      if (color < 0) return;
      active = paths[color].slice(0, paths[color].indexOf(idx) + 1);
    }
    this.color = color;
    this.before = paths;
    this.base = paths.map((p, k) => (k === color ? [] : p));
    this.active = active;
    this.onUpdate(this.compose());
  }

  private move(g: PanResponderGestureState) {
    const level = this.level;
    if (!level || this.color < 0) return;
    const idx = this.cellAt(this.startX + g.dx, this.startY + g.dy);
    const last = this.active[this.active.length - 1];
    if (idx < 0 || idx === last) return;
    let active = this.active;
    // Walk through every cell between the last point and the finger.
    for (const step of walk(last, idx, level.size)) {
      const next = extendPath(level, active, this.color, step);
      if (next === active) break;
      active = next;
    }
    if (active === this.active) return;
    this.active = active;
    this.onUpdate(this.compose());
  }

  private release() {
    if (this.color < 0) return;
    const paths = this.compose();
    const color = this.color;
    this.color = -1;
    this.onCommit(paths, color, this.before);
  }
}

/* ---------------------------------- Board --------------------------------- */

interface BoardProps {
  register: (el: ViewHandle | null) => void;
  level: PipeLevel;
  paths: Paths;
  cell: number;
  palette: string[];
  skin: ArcadeSkin;
  responder: PanResponderInstance;
}

const Board = memo(function Board({ register, level, paths, cell, palette, skin, responder }: BoardProps) {
  const n = level.size;
  const total = cell * n;
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 1400,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const center = (i: number) => ({
    x: (i % n) * cell + cell / 2,
    y: Math.floor(i / n) * cell + cell / 2,
  });
  const connected = level.pairs.map((_, k) => isConnected(level, paths[k], k));
  const dot = cell * 0.3;

  return (
    <View
      {...responder.panHandlers}
      ref={register}
      collapsable={false}
      style={[
        styles.board,
        { width: total, height: total, backgroundColor: skin.surface, borderColor: skin.border },
      ]}
    >
      <Svg width={total} height={total} pointerEvents="none">
        {paths.map((p, k) =>
          p.map((c) => (
            <Rect
              key={`f${k}-${c}`}
              x={(c % n) * cell}
              y={Math.floor(c / n) * cell}
              width={cell}
              height={cell}
              fill={palette[k]}
              opacity={connected[k] ? 0.22 : 0.12}
            />
          ))
        )}
        {Array.from({ length: n - 1 }, (_, k) => k + 1).map((k) => (
          <React.Fragment key={`g${k}`}>
            <Line
              x1={k * cell}
              y1={0}
              x2={k * cell}
              y2={total}
              stroke={skin.border}
              strokeWidth={1}
            />
            <Line
              x1={0}
              y1={k * cell}
              x2={total}
              y2={k * cell}
              stroke={skin.border}
              strokeWidth={1}
            />
          </React.Fragment>
        ))}
        {paths.map((p, k) =>
          p.length > 1 ? (
            <Polyline
              key={`p${k}`}
              points={p.map((c) => `${center(c).x},${center(c).y}`).join(' ')}
              fill="none"
              stroke={palette[k]}
              strokeWidth={cell * 0.34}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null
        )}
        {level.pairs.map(([a, b], k) =>
          [a, b].map((c) => (
            <Circle
              key={`d${k}-${c}`}
              cx={center(c).x}
              cy={center(c).y}
              r={dot}
              fill={palette[k]}
              stroke="#FFFFFF"
              strokeOpacity={0.55}
              strokeWidth={Math.max(1, cell * 0.04)}
            />
          ))
        )}
      </Svg>
      {level.pairs.map(([a, b], k) =>
        connected[k]
          ? null
          : [a, b].map((c) => (
              <Animated.View
                key={`r${k}-${c}`}
                pointerEvents="none"
                style={[
                  styles.ring,
                  {
                    left: center(c).x - dot,
                    top: center(c).y - dot,
                    width: dot * 2,
                    height: dot * 2,
                    borderRadius: dot,
                    borderColor: palette[k],
                    opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
                    transform: [
                      { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) },
                    ],
                  },
                ]}
              />
            ))
      )}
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

export default function PipeLinkScreen() {
  const skin = useArcadeSkin('pipe_link');
  const L = useLocalText();
  const { triggerHaptic } = usePlayer();

  const [size, setSize] = useState<number>(5);
  const [level, setLevel] = useState<PipeLevel>(() => generateLevel(5));
  const [paths, setPaths] = useState<Paths>(() => level.pairs.map(() => []));
  const [moves, setMoves] = useState(0);
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [burst, setBurst] = useState<Burst | null>(null);
  const [drag] = useState(() => new PipeDrag());
  const [demoActive, setDemoActive] = useState(false);
  const seconds = useGameTimer(result === null && !demoActive, roundKey);
  const registry = useViewRegistry();
  const demoTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(
    () => () => {
      demoTimers.current.forEach(clearTimeout);
    },
    []
  );

  const palette = isDarkColor(skin.surface) ? PALETTE_DARK : PALETTE_LIGHT;

  const startRound = useCallback((n: number) => {
    const next = generateLevel(n);
    setLevel(next);
    setPaths(emptyPaths(next));
    setMoves(0);
    setResult(null);
    setRoundKey((k) => k + 1);
  }, []);
  const newGame = useCallback(() => startRound(size), [size, startRound]);
  const changeSize = (n: number) => {
    if (n === size) return;
    setSize(n);
    startRound(n);
  };

  const onCommit = useCallback(
    (next: Paths, color: number, before: Paths) => {
      setPaths(next);
      const changed = next.some(
        (p, k) => p.length !== before[k]?.length || p.some((c, j) => c !== before[k][j])
      );
      if (!changed) return;
      const total = moves + 1;
      setMoves(total);
      const nowLinked = isConnected(level, next[color], color);
      const wasLinked = isConnected(level, before[color], color);
      if (nowLinked && !wasLinked) triggerHaptic('medium');

      if (isSolved(level, next)) {
        setBurst((b) => ({ id: (b?.id ?? 0) + 1, label: L('All linked!', 'تم الوصل!') }));
        setResult({
          outcome: 'win',
          timeSec: seconds,
          score: Math.max(100, level.size * 300 - seconds * 2 - total * 5),
          stats: [
            { label: L('Time', 'الوقت'), value: formatTime(seconds) },
            { label: L('Grid', 'الشبكة'), value: `${level.size}×${level.size}` },
            { label: L('Strokes', 'الخطوط'), value: String(total) },
          ],
        });
        return;
      }
      const allLinked = level.pairs.every((_, k) => isConnected(level, next[k], k));
      if (allLinked && nowLinked && !wasLinked) {
        setBurst((b) => ({ id: (b?.id ?? 0) + 1, label: L('Fill every cell', 'املأ كل الخانات') }));
      }
    },
    [L, level, moves, seconds, triggerHaptic]
  );

  // Latest state and commit handler for the demo, which acts long after render.
  const latest = useRef({ level, paths, moves, result, onCommit });
  useEffect(() => {
    latest.current = { level, paths, moves, result, onCommit };
  });

  // "Watch a demo": a fixed 5x5 level; three pipes of its solution are drawn
  // cell by cell through the same path rules as a finger drag.
  const buildDemo = useCallback((): DemoScript | null => {
    const demoLevel = pipeDemoLevel();
    const plan = planPipeDemo(demoLevel);
    if (plan.length === 0) return null;
    const saved = { ...latest.current };
    const n = demoLevel.size;
    const clearDemoTimers = () => {
      demoTimers.current.forEach(clearTimeout);
      demoTimers.current = [];
    };
    const captions = [
      {
        titleEn: 'Draw a pipe',
        titleAr: 'ارسم أنبوباً',
        textEn: 'Press a dot and drag through the cells to the dot of the same colour. Short, obvious pairs are a good start.',
        textAr: 'اضغط نقطة واسحب عبر الخانات إلى النقطة التي بلونها. الأزواج القصيرة الواضحة بداية جيدة.',
      },
      {
        titleEn: 'Leave room',
        titleAr: 'اترك مجالاً',
        textEn: 'Pipes can bend as much as you like, but never cross. Route each one so the other pairs can still meet.',
        textAr: 'يمكن للأنابيب أن تنعطف كما تشاء لكنها لا تتقاطع. وجّه كل أنبوب بحيث تبقى الأزواج الأخرى قادرة على الالتقاء.',
      },
      {
        titleEn: 'Fill every cell',
        titleAr: 'املأ كل الخانات',
        textEn: 'Linking every pair is not enough: together the pipes must cover the whole grid. Let them wind through empty space.',
        textAr: 'وصل كل الأزواج لا يكفي، فيجب أن تغطي الأنابيب الشبكة كلها. دعها تلتف عبر الخانات الفارغة.',
      },
    ];
    // Board before each demo pipe, so a pipe skipped half-drawn (Next) is
    // still complete when the following one starts.
    const bases: Paths[] = [];
    plan.reduce((p, m) => {
      bases.push(p);
      return drawPipe(demoLevel, p, m.color, m.cells);
    }, emptyPaths(demoLevel));
    const moveSteps: DemoStep[] = plan.map((m, i) => ({
      ...captions[Math.min(i, captions.length - 1)],
      focus: () => cellsRect(registry, m.cells, n),
      afterMs: 900 + m.cells.length * DEMO_DRAW_MS,
      run: () => {
        if (latest.current.level !== demoLevel) return;
        clearDemoTimers();
        const before = bases[i];
        for (let k = 2; k <= m.cells.length; k++) {
          const next = drawPipe(demoLevel, before, m.color, m.cells.slice(0, k));
          demoTimers.current.push(
            setTimeout(() => {
              if (k < m.cells.length) setPaths(next);
              else latest.current.onCommit(next, m.color, before);
            }, (k - 1) * DEMO_DRAW_MS)
          );
        }
      },
    }));

    return {
      setup: () => {
        setDemoActive(true);
        setLevel(demoLevel);
        setPaths(emptyPaths(demoLevel));
        setMoves(0);
        setResult(null);
      },
      teardown: () => {
        clearDemoTimers();
        setLevel(saved.level);
        setPaths(saved.paths);
        setMoves(saved.moves);
        setResult(saved.result);
        setDemoActive(false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: 'Link each pair of matching dots with a pipe. Pipes never cross, and every cell must be filled to win.',
          textAr: 'صِل كل نقطتين من اللون نفسه بأنبوب. الأنابيب لا تتقاطع، ويجب ملء كل خانات الشبكة لتفوز.',
          focus: () => registry.rect('board'),
          readMs: 3600,
        },
        ...moveSteps,
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'One pair is left. Drawing over a pipe cuts it, and pressing any point on a pipe redraws it from there.',
          textAr: 'بقي زوج واحد. الرسم فوق أنبوب يقطعه، والضغط على أي نقطة من الأنبوب يعيد رسمه منها.',
          focus: () => registry.rect('board'),
        },
      ],
    };
  }, [registry]);

  const filled = useMemo(() => {
    const seen = new Set<number>();
    for (const p of paths) for (const c of p) seen.add(c);
    return Math.round((seen.size / (level.size * level.size)) * 100);
  }, [level.size, paths]);
  const linked = level.pairs.filter((_, k) => isConnected(level, paths[k], k)).length;

  const controls = (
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
  );

  return (
    <ArcadeShell
      game="pipe_link"
      demo={buildDemo}
      roundKey={roundKey}
      onNewGame={newGame}
      result={result}
      hud={
        <>
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
          <HudChip
            skin={skin}
            icon="git-merge"
            value={`${linked}/${level.pairs.length}`}
            highlight={linked === level.pairs.length}
          />
          <HudChip skin={skin} icon="grid-outline" value={`${filled}%`} />
        </>
      }
      controls={controls}
    >
      {({ width, height, celebrate }) => {
        const cell = Math.max(20, Math.floor(Math.min(width, height) / level.size));
        return (
          <>
            <Celebrator burst={burst} celebrate={celebrate} />
            <DragConfig
              drag={drag}
              level={level}
              cell={cell}
              locked={result !== null}
              paths={paths}
              setPaths={setPaths}
              onCommit={onCommit}
            />
            <Board
              register={registry.tag('board')}
              level={level}
              paths={paths}
              cell={cell}
              palette={palette}
              skin={skin}
              responder={drag.responder}
            />
          </>
        );
      }}
    </ArcadeShell>
  );
}

/** Keeps the drag controller in sync with the latest render, after commit. */
function DragConfig({
  drag,
  level,
  cell,
  locked,
  paths,
  setPaths,
  onCommit,
}: {
  drag: PipeDrag;
  level: PipeLevel;
  cell: number;
  locked: boolean;
  paths: Paths;
  setPaths: (p: Paths) => void;
  onCommit: (p: Paths, color: number, before: Paths) => void;
}) {
  useEffect(() => {
    drag.configure({ level, cell, locked, getPaths: () => paths, onUpdate: setPaths, onCommit });
  }, [cell, drag, level, locked, onCommit, paths, setPaths]);
  return null;
}

const styles = StyleSheet.create({
  board: {
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    overflow: 'hidden',
    ...SHADOWS.card,
  },
  ring: { position: 'absolute', borderWidth: 2 },
  row: { flexDirection: 'row', gap: 8 },
});
