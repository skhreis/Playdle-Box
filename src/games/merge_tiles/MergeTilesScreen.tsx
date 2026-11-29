import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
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

interface BoardProps {
  tiles: Tile[];
  ghosts: Tile[];
  n: number;
  px: number;
  skin: ArcadeSkin;
}

const Board = memo(function Board({ tiles, ghosts, n, px, skin }: BoardProps) {
  const gap = Math.max(4, Math.round(px * 0.025));
  const cell = (px - gap * (n + 1)) / n;
  // Ghosts first so the merged tile draws above them.
  const all = useMemo(() => {
    const live = new Set(tiles.map((t) => t.id));
    return [...ghosts.filter((g) => !live.has(g.id)), ...tiles];
  }, [ghosts, tiles]);

  return (
    <View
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
  const seconds = useGameTimer(result === null, roundKey);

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

  const doMove = useCallback(
    (dir: Direction) => {
      if (result || pending) return;
      const res = move(game.tiles, size, dir);
      if (!res.moved) return;
      const spawn = spawnTile(res.tiles, size);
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
        <View style={styles.cross}>
          {arrow('up', 'arrow-up', L('Up', 'أعلى'))}
          <View style={styles.row}>
            {arrow('left', 'arrow-back', L('Left', 'يسار'))}
            {arrow('down', 'arrow-down', L('Down', 'أسفل'))}
            {arrow('right', 'arrow-forward', L('Right', 'يمين'))}
          </View>
        </View>
      ) : (
        <View style={styles.row}>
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
            <Board tiles={game.tiles} ghosts={game.ghosts} n={size} px={px} skin={skin} />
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
