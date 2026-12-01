import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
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
import { canMove, Direction, move, newBoard, spawnTile, Tile, WIN_VALUE } from './engine';
import { DemoScript, DemoStep, useViewRegistry, ViewRegistry } from '../../components/GameDemo';
import type { Rect, ViewHandle } from '../../components/CardDrag';
import { MERGE_DEMO_SIZE, mergeDemoDeal, mergeDemoSpawn, planMergeDemo } from './demo';

/* --------------------------------- Colours -------------------------------- */

function parseHex(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return null;
  const v = parseInt(m[1], 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function mix(a: string, b: string, t: number): string {
  const ca = parseHex(a);
  const cb = parseHex(b);
  if (!ca || !cb) return t < 0.5 ? a : b;
  const k = Math.max(0, Math.min(1, t));
  const out = ca.map((x, i) => Math.round(x + (cb[i] - x) * k));
  return `#${out.map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

function isLight(hex: string): boolean {
  const c = parseHex(hex);
  if (!c) return true;
  return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255 > 0.62;
}

function tileColors(value: number, skin: ArcadeSkin): { bg: string; fg: string; glow: boolean } {
  const tier = Math.log2(value); // 1 = 2, 11 = 2048
  let bg: string;
  // Low tiles start from the surface colour (not the empty-cell colour) so they
  // stand out clearly from empty cells.
  if (tier <= 1) bg = mix(skin.surface, skin.accent, 0.28);
  else if (tier === 2) bg = mix(skin.surface, skin.accent, 0.45);
  else if (tier <= 7) bg = mix(skin.surface, skin.accent, 0.45 + ((tier - 2) / 5) * 0.55);
  else if (tier <= 10) bg = mix(skin.accent, skin.accentDark, (tier - 7) / 3);
  else bg = skin.pieceB;
  return { bg, fg: isLight(bg) ? skin.text : '#FFFFFF', glow: tier >= 8 };
}

/* ---------------------------------- Tile ---------------------------------- */

interface TileViewProps {
  tile: Tile;
  cell: number;
  gap: number;
  skin: ArcadeSkin;
}

const TileView = memo(function TileView({ tile, cell, gap, skin }: TileViewProps) {
  const x = gap + tile.c * (cell + gap);
  const y = gap + tile.r * (cell + gap);
  const [anim] = useState(() => ({
    tx: new Animated.Value(x),
    ty: new Animated.Value(y),
    scale: new Animated.Value(tile.kind === 'move' ? 1 : 0),
  }));

  // Entrance: new tiles pop in, merged tiles bounce once the pair arrives.
  useEffect(() => {
    if (tile.kind === 'spawn') {
      Animated.sequence([
        Animated.delay(110),
        Animated.spring(anim.scale, {
          toValue: 1,
          friction: 6,
          tension: 140,
          useNativeDriver: true,
        }),
      ]).start();
    } else if (tile.kind === 'merge') {
      Animated.sequence([
        Animated.delay(90),
        Animated.timing(anim.scale, {
          toValue: 1.18,
          duration: 90,
          useNativeDriver: true,
        }),
        Animated.spring(anim.scale, {
          toValue: 1,
          friction: 4,
          tension: 180,
          useNativeDriver: true,
        }),
      ]).start();
    }
    // Entrance runs once per tile id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Slide to the new cell.
  useEffect(() => {
    Animated.parallel([
      Animated.timing(anim.tx, {
        toValue: x,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(anim.ty, {
        toValue: y,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start();
  }, [anim, x, y]);

  const { bg, fg, glow } = tileColors(tile.value, skin);
  const digits = String(tile.value).length;
  const fontSize = Math.floor(
    cell * (digits <= 2 ? 0.44 : digits === 3 ? 0.36 : digits === 4 ? 0.29 : 0.24)
  );
  const isTop = tile.value >= WIN_VALUE;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.tile,
        {
          width: cell,
          height: cell,
          borderRadius: Math.max(6, cell * 0.14),
          backgroundColor: bg,
          transform: [{ translateX: anim.tx }, { translateY: anim.ty }, { scale: anim.scale }],
        },
        glow && {
          shadowColor: skin.accent,
          shadowOpacity: 0.45,
          shadowRadius: 10,
          elevation: 6,
        },
      ]}
    >
      {isTop && (
        <LinearGradient
          colors={skin.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: Math.max(6, cell * 0.14) }]}
        />
      )}
      <Text style={[styles.tileText, { color: isTop ? '#FFFFFF' : fg, fontSize }]}>
        {tile.value}
      </Text>
    </Animated.View>
  );
});

/* ---------------------------------- Board --------------------------------- */

/** Board gap and cell size, shared by the board and the demo spotlight. */
function boardGeometry(px: number, n: number) {
  const gap = Math.max(4, Math.round(px * 0.025));
  return { gap, cell: (px - gap * (n + 1)) / n };
}

/** Window rectangle around some cells ([row, col]) of the board tagged 'board'. */
async function cellsRect(registry: ViewRegistry, cells: [number, number][], n: number): Promise<Rect | null> {
  const b = await registry.rect('board');
  if (!b) return null;
  const { gap, cell } = boardGeometry(b.width, n);
  const rs = cells.map(([r]) => r);
  const cs = cells.map(([, c]) => c);
  const r0 = Math.min(...rs);
  const c0 = Math.min(...cs);
  return {
    x: b.x + gap + c0 * (cell + gap),
    y: b.y + gap + r0 * (cell + gap),
    width: (Math.max(...cs) - c0) * (cell + gap) + cell,
    height: (Math.max(...rs) - r0) * (cell + gap) + cell,
  };
}

interface BoardProps {
  register: (el: ViewHandle | null) => void;
  tiles: Tile[];
  ghosts: Tile[];
  n: number;
  px: number;
  skin: ArcadeSkin;
}

const Board = memo(function Board({ register, tiles, ghosts, n, px, skin }: BoardProps) {
  const { gap, cell } = boardGeometry(px, n);
  // Ghosts first so the merged tile draws above them.
  const all = useMemo(() => {
    const live = new Set(tiles.map((t) => t.id));
    return [...ghosts.filter((g) => !live.has(g.id)), ...tiles];
  }, [ghosts, tiles]);

  return (
    <View
      ref={register}
      collapsable={false}
      style={[
        styles.board,
        {
          width: px,
          height: px,
          backgroundColor: skin.surface,
          borderColor: skin.border,
        },
      ]}
    >
      {Array.from({ length: n * n }, (_, i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            left: gap + (i % n) * (cell + gap),
            top: gap + Math.floor(i / n) * (cell + gap),
            width: cell,
            height: cell,
            borderRadius: Math.max(6, cell * 0.14),
            backgroundColor: skin.surfaceAlt,
          }}
        />
      ))}
      {all.map((t) => (
        <TileView key={t.id} tile={t} cell={cell} gap={gap} skin={skin} />
      ))}
    </View>
  );
});

/* --------------------------------- Screen --------------------------------- */

interface GameState {
  tiles: Tile[];
  ghosts: Tile[];
  score: number;
  moves: number;
  moveId: number;
}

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

const freshGame = (n: number): GameState => ({
  tiles: newBoard(n),
  ghosts: [],
  score: 0,
  moves: 0,
  moveId: 0,
});

export default function MergeTilesScreen() {
  const skin = useArcadeSkin('merge_tiles');
  const L = useLocalText();
  const { triggerHaptic } = usePlayer();
  const { width: winW, height: winH } = useWindowDimensions();
  const landscape = winW > winH;

  const [size, setSize] = useState(4);
  const [game, setGame] = useState<GameState>(() => freshGame(4));
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [burst, setBurst] = useState<Burst | null>(null);
  const [demoActive, setDemoActive] = useState(false);
  const seconds = useGameTimer(result === null && !demoActive, roundKey);
  const registry = useViewRegistry();

  // The round's result, shown after the last slide has finished animating.
  const [pending, setPending] = useState<ArcadeResult | null>(null);
  useEffect(() => {
    if (!pending) return;
    const id = setTimeout(() => setResult(pending), pending.outcome === 'win' ? 650 : 450);
    return () => clearTimeout(id);
  }, [pending]);

  const bestTile = useMemo(
    () => game.tiles.reduce((m, t) => Math.max(m, t.value), 0),
    [game.tiles]
  );

  const startRound = useCallback((n: number) => {
    setGame(freshGame(n));
    setPending(null);
    setResult(null);
    setRoundKey((k) => k + 1);
  }, []);
  const newGame = useCallback(() => startRound(size), [size, startRound]);
  const changeSize = (n: number) => {
    if (n === size) return;
    setSize(n);
    startRound(n);
  };

  /** `demoMove` seeds the new tile, so demo moves are always the same. */
  const doMove = useCallback(
    (dir: Direction, demoMove?: number) => {
      if (result || pending) return;
      const res = move(game.tiles, size, dir);
      if (!res.moved) return;
      const spawn = demoMove === undefined ? spawnTile(res.tiles, size) : mergeDemoSpawn(res.tiles, demoMove);
      const tiles = spawn ? [...res.tiles, spawn] : res.tiles;
      const moveId = game.moveId + 1;
      const score = game.score + res.gained;
      const moves = game.moves + 1;
      setGame({ tiles, ghosts: res.ghosts, score, moves, moveId });
      setTimeout(() => {
        setGame((g) => (g.moveId === moveId ? { ...g, ghosts: [] } : g));
      }, 140);

      if (res.merges.length) {
        triggerHaptic(res.merges.length > 1 ? 'medium' : 'light');
        const top = Math.max(...res.merges);
        if (top >= 256 && top < WIN_VALUE) {
          setBurst((b) => ({ id: (b?.id ?? 0) + 1, label: String(top) }));
        } else if (res.merges.length >= 3) {
          setBurst((b) => ({
            id: (b?.id ?? 0) + 1,
            label: L('Combo!', 'كومبو!'),
          }));
        }
      }

      const best = tiles.reduce((m, t) => Math.max(m, t.value), 0);
      const won = res.merges.some((v) => v >= WIN_VALUE);
      const stuck = !canMove(tiles, size);
      if (!won && !stuck) return;

      if (won) setBurst((b) => ({ id: (b?.id ?? 0) + 1, label: String(WIN_VALUE) }));
      const timeSec = seconds;
      const stats = [
        { label: L('Score', 'النقاط'), value: String(score) },
        { label: L('Best tile', 'أعلى مربع'), value: String(best) },
        { label: L('Moves', 'الحركات'), value: String(moves) },
      ];
      setPending(
        won
          ? { outcome: 'win', timeSec, score, stats }
          : {
              outcome: 'loss',
              title: L('Out of moves', 'لا حركات متبقية'),
              subtitle: L('The board is full.', 'امتلأت اللوحة.'),
              timeSec,
              score,
              stats,
            }
      );
    },
    [L, game, pending, result, seconds, size, triggerHaptic]
  );

  // Latest state and move handler for the demo, which acts long after render.
  const latest = useRef({ game, size, result, pending, doMove });
  useEffect(() => {
    latest.current = { game, size, result, pending, doMove };
  });

  // "Watch a demo": a fixed 4x4 start (with seeded new tiles): a slide, a
  // merge, then a move that keeps the big tile in its corner.
  const buildDemo = useCallback((): DemoScript | null => {
    const start = mergeDemoDeal();
    const plan = planMergeDemo(start);
    if (plan.length === 0) return null;
    const saved = { ...latest.current };
    const n = MERGE_DEMO_SIZE;
    const dirEn: Record<Direction, string> = { up: 'up', down: 'down', left: 'left', right: 'right' };
    const dirAr: Record<Direction, string> = { up: 'للأعلى', down: 'للأسفل', left: 'لليسار', right: 'لليمين' };
    const all = (ts: Tile[]): [number, number][] => ts.map((t) => [t.r, t.c]);

    let tiles = start;
    const moveSteps: DemoStep[] = plan.map((m, i) => {
      const before = tiles;
      const res = move(before, n, m.dir);
      const spawn = mergeDemoSpawn(res.tiles, i);
      tiles = spawn ? [...res.tiles, spawn] : res.tiles;
      const after = res.tiles;
      const run = () => latest.current.doMove(m.dir, i);
      if (m.merges.length) {
        const v = m.merges[0];
        const merged = res.ghosts.map((g) => before.find((t) => t.id === g.id)).filter((t): t is Tile => !!t);
        const target = after.filter((t) => t.kind === 'merge');
        return {
          titleEn: 'Equal tiles merge',
          titleAr: 'المربعات المتساوية تندمج',
          textEn: `Swipe ${dirEn[m.dir]}: the two ${v / 2}s meet and merge into a ${v}. Every merge adds its value to your score.`,
          textAr: `اسحب ${dirAr[m.dir]}: يلتقي المربعان ${v / 2} ويندمجان في ${v}. كل دمج يضيف قيمته إلى نقاطك.`,
          focus: () => cellsRect(registry, [...all(merged), ...all(target)], n),
          run,
        };
      }
      if (i === 0) {
        return {
          titleEn: `Swipe ${dirEn[m.dir]}`,
          titleAr: `اسحب ${dirAr[m.dir]}`,
          textEn: 'Swipe or tap an arrow and every tile slides as far as it can. A new tile appears after each move.',
          textAr: 'اسحب أو المس سهماً فتنزلق كل المربعات إلى أبعد ما يمكن. ويظهر مربع جديد بعد كل حركة.',
          focus: () => registry.rect('board'),
          run,
        };
      }
      const top = Math.max(...after.map((t) => t.value));
      return {
        titleEn: 'Keep the corner',
        titleAr: 'حافظ على الزاوية',
        textEn: `Swipe ${dirEn[m.dir]} so the ${top} stays in the bottom corner. Build the other tiles toward your biggest one.`,
        textAr: `اسحب ${dirAr[m.dir]} ليبقى ${top} في الزاوية السفلية. ابنِ بقية المربعات باتجاه أكبر مربع لديك.`,
        focus: () => cellsRect(registry, [[n - 1, 0]], n),
        run,
      };
    });

    return {
      setup: () => {
        setDemoActive(true);
        setSize(n);
        setGame({ tiles: start, ghosts: [], score: 0, moves: 0, moveId: 0 });
        setPending(null);
        setResult(null);
      },
      teardown: () => {
        setSize(saved.size);
        setGame(saved.game);
        setPending(saved.pending);
        setResult(saved.result);
        setDemoActive(false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: `Merge equal tiles until you make ${WIN_VALUE}. The round ends when the board is full and nothing can merge.`,
          textAr: `ادمج المربعات المتساوية حتى تصنع ${WIN_VALUE}. تنتهي الجولة حين تمتلئ اللوحة ولا يمكن دمج شيء.`,
          focus: () => registry.rect('board'),
          readMs: 3600,
        },
        ...moveSteps,
        {
          titleEn: 'Arrow buttons',
          titleAr: 'أزرار الأسهم',
          textEn: 'Prefer the arrows to swiping? They move the tiles the same way.',
          textAr: 'تفضّل الأزرار على السحب؟ الأسهم تحرك المربعات بالطريقة نفسها.',
          focus: () => registry.rect('arrows'),
        },
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'Stick to two or three directions so the big tile never leaves its corner. Swipe the fourth way only when stuck.',
          textAr: 'التزم باتجاهين أو ثلاثة كي لا يغادر المربع الكبير زاويته. ولا تسحب في الاتجاه الرابع إلا عند الضرورة.',
        },
      ],
    };
  }, [registry]);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 || Math.abs(g.dy) > 8,
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_, g) => {
          const ax = Math.abs(g.dx);
          const ay = Math.abs(g.dy);
          if (Math.max(ax, ay) < 22) return;
          if (ax > ay) doMove(g.dx > 0 ? 'right' : 'left');
          else doMove(g.dy > 0 ? 'down' : 'up');
        },
      }),
    [doMove]
  );

  const arrow = (dir: Direction, icon: keyof typeof Ionicons.glyphMap, label: string) => (
    <Pressable
      key={dir}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => doMove(dir)}
      style={({ pressed }) => [
        styles.arrow,
        landscape ? styles.arrowSide : styles.arrowRow,
        { backgroundColor: skin.surface, borderColor: skin.border },
        pressed && {
          transform: [{ scale: 0.92 }],
          backgroundColor: skin.surfaceAlt,
        },
      ]}
    >
      <Ionicons name={icon} size={22} color={skin.accent} />
    </Pressable>
  );

  const controls = (
    <View style={styles.controls}>
      <View style={styles.row}>
        {[4, 5].map((s) => (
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
      {landscape ? (
        <View ref={registry.tag('arrows')} collapsable={false} style={styles.cross}>
          {arrow('up', 'arrow-up', L('Up', 'أعلى'))}
          <View style={styles.row}>
            {arrow('left', 'arrow-back', L('Left', 'يسار'))}
            {arrow('down', 'arrow-down', L('Down', 'أسفل'))}
            {arrow('right', 'arrow-forward', L('Right', 'يمين'))}
          </View>
        </View>
      ) : (
        <View ref={registry.tag('arrows')} collapsable={false} style={styles.row}>
          {arrow('left', 'arrow-back', L('Left', 'يسار'))}
          {arrow('up', 'arrow-up', L('Up', 'أعلى'))}
          {arrow('down', 'arrow-down', L('Down', 'أسفل'))}
          {arrow('right', 'arrow-forward', L('Right', 'يمين'))}
        </View>
      )}
    </View>
  );

  return (
    <ArcadeShell
      game="merge_tiles"
      demo={buildDemo}
      roundKey={roundKey}
      onNewGame={newGame}
      result={result}
      hud={
        <>
          <HudChip
            skin={skin}
            icon="star"
            label={L('Score', 'النقاط')}
            value={game.score}
            highlight
          />
          <HudChip skin={skin} icon="trophy-outline" label={L('Best', 'الأعلى')} value={bestTile} />
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
        </>
      }
      controls={controls}
    >
      {({ width, height, celebrate }) => {
        const px = Math.floor(Math.min(width, height));
        return (
          <View {...pan.panHandlers} style={styles.swipeArea}>
            <Celebrator burst={burst} celebrate={celebrate} />
            <Board register={registry.tag('board')} tiles={game.tiles} ghosts={game.ghosts} n={size} px={px} skin={skin} />
          </View>
        );
      }}
    </ArcadeShell>
  );
}

const styles = StyleSheet.create({
  swipeArea: {
    flex: 1,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
  },
  board: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    overflow: 'hidden',
    ...SHADOWS.card,
  },
  tile: {
    position: 'absolute',
    left: 0,
    top: 0,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 2,
  },
  tileText: { fontWeight: '900' },
  controls: { gap: 8 },
  row: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
  },
  cross: { alignItems: 'center', gap: 8 },
  arrow: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    ...SHADOWS.soft,
  },
  arrowRow: { flex: 1, height: 48 },
  arrowSide: { width: 56, height: 46 },
});
