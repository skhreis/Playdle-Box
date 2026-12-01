import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  ArcadeButton,
  ArcadeResult,
  ArcadeShell,
  HudChip,
  useGameTimer,
} from '../../components/ArcadeShell';
import { formatTime } from '../../components/GameHeader';
import { DemoScript, DemoStep, useViewRegistry, ViewRegistry } from '../../components/GameDemo';
import type { ViewHandle } from '../../components/CardDrag';
import { useArcadeSkin } from '../../hooks/useArcadeSkin';
import { useLocalText } from '../../hooks/useLocalText';
import { usePlayer } from '../../context/PlayerContext';
import type { ArcadeSkin } from '../../data/extraSkins';
import {
  DEPTH,
  Deal,
  EDGE,
  LayoutId,
  MjTile,
  createDeal,
  hasMove,
  isFree,
  layoutBounds,
  matchKey,
  preferTransposed,
  tileSize,
} from './engine';
import { canMatch, mahjongDemoDeal, planMahjongDemo } from './demo';

interface Game {
  deal: Deal;
  present: boolean[];
  matches: number;
}

const WIND_NAMES: Record<string, [string, string]> = {
  wE: ['East wind', 'ريح الشرق'],
  wS: ['South wind', 'ريح الجنوب'],
  wW: ['West wind', 'ريح الغرب'],
  wN: ['North wind', 'ريح الشمال'],
};
const DRAGON_NAMES: Record<string, [string, string]> = {
  rR: ['red dragon', 'التنين الأحمر'],
  rG: ['green dragon', 'التنين الأخضر'],
  rW: ['white dragon', 'التنين الأبيض'],
};

/** Plain tile name for demo captions: [English, Arabic]. */
function tileName(face: string): [string, string] {
  const n = face.slice(1);
  if (face[0] === 'd') return [`${n}-dot`, `${n} دوائر`];
  if (face[0] === 'b') return [`${n}-bamboo`, `${n} خيزران`];
  if (face[0] === 'c') return [`${n}-character`, `${n} أحرف`];
  if (face[0] === 'f') return ['flower', 'الزهرة'];
  if (face[0] === 's') return ['season', 'الفصل'];
  return WIND_NAMES[face] ?? DRAGON_NAMES[face] ?? [face, face];
}

/** Delay between the two taps of a demo match, so the selection shows. */
const DEMO_TAP_GAP = 450;

export default function MahjongScreen() {
  const skin = useArcadeSkin('mahjong');
  const L = useLocalText();
  const { triggerHaptic } = usePlayer();
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [demoActive, setDemoActive] = useState(false);
  const seconds = useGameTimer(result === null && !demoActive, roundKey);
  const registry = useViewRegistry();
  const secondsRef = useRef(0);
  useEffect(() => {
    secondsRef.current = seconds;
  }, [seconds]);
  const [layout, setLayout] = useState<LayoutId>('full');
  const [game, setGame] = useState<Game | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [shake, setShake] = useState<{ id: number; n: number }>({ id: -1, n: 0 });
  const [combo, setCombo] = useState({ count: 0, at: 0, token: 0 });

  const newGame = useCallback(() => {
    setGame(null);
    setSelected(null);
    setCombo({ count: 0, at: 0, token: 0 });
    setResult(null);
    setRoundKey((k) => k + 1);
  }, []);

  // The deal is made once the board knows its shape (wide or tall).
  const onNeedDeal = useCallback(
    (width: number, height: number) => {
      const deal = createDeal(layout, preferTransposed(layout, width, height));
      setGame({ deal, present: deal.tiles.map(() => true), matches: 0 });
    },
    [layout]
  );

  const left = game ? game.present.filter(Boolean).length : 0;

  const handleTap = useCallback(
    (i: number) => {
      if (!game || result) return;
      const { deal, present } = game;
      if (!isFree(i, present, deal)) {
        triggerHaptic('error');
        setShake((s) => ({ id: i, n: s.n + 1 }));
        return;
      }
      if (selected === null || selected === i) {
        triggerHaptic('light');
        setSelected(selected === i ? null : i);
        return;
      }
      if (matchKey(deal.tiles[selected].face) !== matchKey(deal.tiles[i].face)) {
        triggerHaptic('light');
        setSelected(i);
        return;
      }
      // A match: both tiles lift away
      triggerHaptic('medium');
      const nextPresent = present.slice();
      nextPresent[selected] = false;
      nextPresent[i] = false;
      const matches = game.matches + 1;
      setGame({ deal, present: nextPresent, matches });
      setSelected(null);
      const now = Date.now();
      setCombo((c) => {
        const count = now - c.at < 3500 ? c.count + 1 : 1;
        return { count, at: now, token: count >= 3 ? c.token + 1 : c.token };
      });
      const remaining = nextPresent.filter(Boolean).length;
      const stats = [
        { label: L('Pairs', 'الأزواج'), value: String(matches) },
        { label: L('Tiles left', 'المتبقي'), value: String(remaining) },
      ];
      if (remaining === 0) {
        setResult({
          outcome: 'win',
          title: L('Board cleared!', 'أزلت كل البلاط!'),
          timeSec: secondsRef.current,
          score: matches * 10,
          stats,
        });
      } else if (!hasMove(deal, nextPresent)) {
        setResult({
          outcome: 'loss',
          title: L('No more matches', 'لا توجد أزواج متاحة'),
          subtitle: L('No free pair is left on the board.', 'لم يبق زوج حر على اللوحة.'),
          timeSec: secondsRef.current,
          score: matches * 10,
          stats,
        });
      }
    },
    [L, game, result, selected, triggerHaptic]
  );

  // Stable tap handler so the 144 memoised tiles do not re-render on each tap
  const tapRef = useRef(handleTap);
  useEffect(() => {
    tapRef.current = handleTap;
  }, [handleTap]);
  const onTap = useCallback((i: number) => tapRef.current(i), []);

  const latestGame = useRef(game);
  useEffect(() => {
    latestGame.current = game;
  }, [game]);

  // "Watch a demo": a fixed Quick 72 deal whose first moves play by themselves.
  const buildDemo = useCallback((): DemoScript | null => {
    const current = latestGame.current;
    if (!current) return null;
    const deal = mahjongDemoDeal(current.deal.transposed);
    const plan = planMahjongDemo(deal);
    if (plan.blocked < 0 || plan.pairs.length === 0) return null;
    const saved = { game: current, selected, combo, result };
    const isDemoDeal = () => latestGame.current?.deal === deal;
    const tag = (i: number) => `tile${i}`;

    const pairSteps: DemoStep[] = plan.pairs.map(([a, b], n) => {
      const face = deal.tiles[a].face;
      const [en, ar] = tileName(face);
      const bonus = face[0] === 'f' || face[0] === 's';
      const high = Math.max(deal.tiles[a].z, deal.tiles[b].z) > 0;
      const textEn =
        n === 0
          ? `Both ${en} tiles are free: nothing on top, and a side open. Tap one, then the other, to remove the pair.`
          : bonus
            ? `Any ${en} matches any other ${en}. Tap both to clear them.`
            : high
              ? `The two ${en} tiles match too. Taking tiles off the tall stack early opens up the tiles below.`
              : `The two ${en} tiles match too. Each pair you clear can free the tiles beside it.`;
      const textAr =
        n === 0
          ? `قطعتا ${ar} حرّتان: لا شيء فوقهما وأحد جانبيهما مفتوح. المس إحداهما ثم الأخرى لإزالة الزوج.`
          : bonus
            ? `أي ${ar} تطابق أي ${ar} أخرى. المس القطعتين لإزالتهما.`
            : high
              ? `قطعتا ${ar} متطابقتان أيضاً. إزالة القطع عن الكومة العالية مبكراً تكشف ما تحتها.`
              : `قطعتا ${ar} متطابقتان أيضاً. كل زوج تزيله قد يحرّر القطع المجاورة له.`;
      return {
        titleEn: n === 0 ? 'Match a free pair' : 'Another pair',
        titleAr: n === 0 ? 'طابق زوجاً حراً' : 'زوج آخر',
        textEn,
        textAr,
        focus: () => registry.union([tag(a), tag(b)]),
        run: () => {
          const g = latestGame.current;
          if (!g || g.deal !== deal || !canMatch(deal, g.present, a, b)) return;
          onTap(a);
          setTimeout(() => {
            if (isDemoDeal()) onTap(b);
          }, DEMO_TAP_GAP);
        },
        afterMs: 1100 + DEMO_TAP_GAP,
      };
    });

    return {
      setup: () => {
        setDemoActive(true);
        setResult(null);
        setSelected(null);
        setCombo((c) => ({ count: 0, at: 0, token: c.token }));
        setGame({ deal, present: deal.tiles.map(() => true), matches: 0 });
      },
      teardown: () => {
        setGame(saved.game);
        setSelected(saved.selected);
        setCombo((c) => ({ ...saved.combo, token: c.token }));
        setResult(saved.result);
        setDemoActive(false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: 'Clear every tile in matching pairs. You can only take free tiles, and the round is lost when no free pair is left.',
          textAr: 'أزل كل البلاط في أزواج متطابقة. لا يمكنك أخذ إلا القطع الحرة، وتخسر الجولة إذا لم يبقَ زوج حر.',
          focus: () => registry.rect('board'),
          readMs: 4200,
        },
        {
          titleEn: 'Not free yet',
          titleAr: 'ليست حرة بعد',
          textEn: 'This tile is stuck: tiles touch both its left and right sides. A tile is free when nothing is on top and one side is open.',
          textAr: 'هذه القطعة محجوزة: البلاط يلامس جانبيها الأيمن والأيسر. تكون القطعة حرة إذا لم يغطّها شيء وكان أحد جانبيها مفتوحاً.',
          focus: () => registry.rect(tag(plan.blocked)),
          run: () => {
            if (isDemoDeal()) onTap(plan.blocked);
          },
        },
        ...pairSteps,
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'Before matching, check which pair frees the most tiles. When three copies are free, choose carefully which one to leave. Good luck!',
          textAr: 'قبل المطابقة، انظر أي زوج يحرّر أكثر القطع. وإذا كانت ثلاث نسخ حرة فاختر بعناية أيها تترك. بالتوفيق!',
        },
      ],
    };
  }, [combo, onTap, registry, result, selected]);

  return (
    <ArcadeShell
      game="mahjong"
      demo={buildDemo}
      roundKey={roundKey}
      onNewGame={newGame}
      result={result}
      hud={
        <>
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
          <HudChip skin={skin} icon="layers-outline" label={L('Tiles', 'البلاط')} value={left} />
          <HudChip skin={skin} icon="checkmark-done" label={L('Pairs', 'الأزواج')} value={game?.matches ?? 0} />
        </>
      }
      controls={
        <View style={styles.row}>
          {(['full', 'quick'] as LayoutId[]).map((id) => (
            <ArcadeButton
              key={id}
              skin={skin}
              icon={id === 'full' ? 'grid' : 'flash-outline'}
              label={id === 'full' ? L('Full 144', 'كاملة 144') : L('Quick 72', 'سريعة 72')}
              variant="secondary"
              active={layout === id}
              onPress={() => {
                if (layout === id) return;
                setLayout(id);
                newGame();
              }}
            />
          ))}
        </View>
      }
    >
      {({ width, height, celebrate }) => (
        <>
          <Celebrator
            token={combo.token}
            celebrate={celebrate}
            label={`${L('Combo', 'سلسلة')} x${combo.count}`}
          />
          <MahjongBoard
            width={width}
            height={height}
            skin={skin}
            game={game}
            selected={selected}
            shake={shake}
            onTap={onTap}
            onNeedDeal={onNeedDeal}
            registry={registry}
          />
        </>
      )}
    </ArcadeShell>
  );
}

function Celebrator({
  token,
  celebrate,
  label,
}: {
  token: number;
  celebrate: (label: string) => void;
  label: string;
}) {
  const shown = useRef(token);
  useEffect(() => {
    if (token !== shown.current) {
      shown.current = token;
      celebrate(label);
    }
  }, [celebrate, label, token]);
  return null;
}

/* --------------------------------- Board --------------------------------- */

interface TileColors {
  face: string;
  faceSelected: string;
  side: string;
  back: string;
  ink: string;
  red: string;
  green: string;
  blue: string;
  accent: string;
}

const MahjongBoard = memo(function MahjongBoard({
  width,
  height,
  skin,
  game,
  selected,
  shake,
  onTap,
  onNeedDeal,
  registry,
}: {
  width: number;
  height: number;
  skin: ArcadeSkin;
  game: Game | null;
  selected: number | null;
  shake: { id: number; n: number };
  onTap: (i: number) => void;
  onNeedDeal: (width: number, height: number) => void;
  registry: ViewRegistry;
}) {
  useEffect(() => {
    if (!game) onNeedDeal(width, height);
  }, [game, height, onNeedDeal, width]);

  const colors = useMemo<TileColors>(
    () => ({
      face: '#FFFBEF',
      faceSelected: '#FFF3C4',
      side: '#E6D8B5',
      back: skin.accentDark,
      ink: '#1F2937',
      red: skin.pieceB,
      green: skin.pieceA,
      blue: skin.accentDark,
      accent: skin.accent,
    }),
    [skin]
  );

  const geo = useMemo(() => {
    if (!game) return null;
    const b = layoutBounds(game.deal.tiles);
    const { tw, th } = tileSize(b, width, height);
    const dz = tw * DEPTH;
    const edge = Math.max(2, Math.round(tw * EDGE));
    const boardW = b.cols * tw + b.maxZ * dz + edge;
    const boardH = b.rows * th + b.maxZ * dz + edge;
    const order = game.deal.tiles
      .map((_, i) => i)
      .sort((p, q) => {
        const a = game.deal.tiles[p];
        const c = game.deal.tiles[q];
        return a.z - c.z || a.y - c.y || a.x - c.x;
      });
    return { b, tw, th, dz, edge, boardW, boardH, order };
  }, [game, height, width]);

  if (!game || !geo) return <View style={{ width, height }} />;
  const { b, tw, th, dz, edge, boardW, boardH, order } = geo;

  return (
    <View ref={registry.tag('board')} collapsable={false} style={{ width: boardW, height: boardH }}>
      {order.map((i) => {
        const t = game.deal.tiles[i];
        return (
          <MjTileView
            key={`${t.id}`}
            index={i}
            tile={t}
            left={((t.x - b.minX) / 2) * tw + (b.maxZ - t.z) * dz}
            top={((t.y - b.minY) / 2) * th + (b.maxZ - t.z) * dz}
            tw={tw}
            th={th}
            edge={edge}
            present={game.present[i]}
            selected={selected === i}
            shakeN={shake.id === i ? shake.n : 0}
            colors={colors}
            onTap={onTap}
            register={registry.tag(`tile${i}`)}
          />
        );
      })}
    </View>
  );
});

const MjTileView = memo(function MjTileView({
  index,
  tile,
  left,
  top,
  tw,
  th,
  edge,
  present,
  selected,
  shakeN,
  colors,
  onTap,
  register,
}: {
  index: number;
  tile: MjTile;
  left: number;
  top: number;
  tw: number;
  th: number;
  edge: number;
  present: boolean;
  selected: boolean;
  shakeN: number;
  colors: TileColors;
  onTap: (i: number) => void;
  /** Callback ref on the tile view (demo spotlights find tiles with it). */
  register?: (el: ViewHandle | null) => void;
}) {
  const [gone] = useState(() => new Animated.Value(present ? 0 : 1));
  const [shake] = useState(() => new Animated.Value(0));
  const [pick] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(gone, { toValue: present ? 0 : 1, duration: 300, useNativeDriver: true }).start();
  }, [gone, present]);

  useEffect(() => {
    Animated.spring(pick, { toValue: selected ? 1 : 0, friction: 6, tension: 140, useNativeDriver: true }).start();
  }, [pick, selected]);

  useEffect(() => {
    if (!shakeN) return;
    shake.setValue(0);
    Animated.sequence([
      Animated.timing(shake, { toValue: 1, duration: 45, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -1, duration: 70, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 1, duration: 70, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0, duration: 45, useNativeDriver: true }),
    ]).start();
  }, [shake, shakeN]);

  const fw = tw - edge;
  const fh = th - edge;
  const radius = Math.max(3, tw * 0.14);
  return (
    <Animated.View
      ref={register}
      pointerEvents={present ? 'auto' : 'none'}
      style={{
        position: 'absolute',
        left,
        top,
        width: tw,
        height: th,
        opacity: gone.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
        transform: [
          { translateY: Animated.add(gone.interpolate({ inputRange: [0, 1], outputRange: [0, -th * 0.6] }), pick.interpolate({ inputRange: [0, 1], outputRange: [0, -3] })) },
          { translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-3, 3] }) },
          { scale: gone.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) },
        ],
      }}
    >
      <Pressable onPress={() => onTap(index)} style={StyleSheet.absoluteFill}>
        {/* Depth: coloured back, then ivory side, then the face */}
        <View
          style={{
            position: 'absolute',
            left: edge,
            top: edge,
            width: fw,
            height: fh,
            borderRadius: radius,
            backgroundColor: colors.back,
          }}
        />
        <View
          style={{
            position: 'absolute',
            left: edge / 2,
            top: edge / 2,
            width: fw,
            height: fh,
            borderRadius: radius,
            backgroundColor: colors.side,
          }}
        />
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: fw,
            height: fh,
            borderRadius: radius,
            backgroundColor: selected ? colors.faceSelected : colors.face,
            borderWidth: selected ? 2 : 1,
            borderColor: selected ? colors.accent : 'rgba(0,0,0,0.12)',
            overflow: 'hidden',
          }}
        >
          <TileFace face={tile.face} w={fw} h={fh} colors={colors} />
        </View>
      </Pressable>
    </Animated.View>
  );
});

/* ------------------------------ Tile symbols ------------------------------ */

const NUMERALS = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const WINDS: Record<string, [string, string]> = {
  wE: ['東', 'E'],
  wS: ['南', 'S'],
  wW: ['西', 'W'],
  wN: ['北', 'N'],
};

const SPOTS: Record<number, [number, number][]> = {
  1: [[0.5, 0.5]],
  2: [[0.5, 0.27], [0.5, 0.73]],
  3: [[0.24, 0.2], [0.5, 0.5], [0.76, 0.8]],
  4: [[0.3, 0.27], [0.7, 0.27], [0.3, 0.73], [0.7, 0.73]],
  5: [[0.27, 0.22], [0.73, 0.22], [0.5, 0.5], [0.27, 0.78], [0.73, 0.78]],
  6: [[0.3, 0.18], [0.7, 0.18], [0.3, 0.5], [0.7, 0.5], [0.3, 0.82], [0.7, 0.82]],
  7: [[0.22, 0.14], [0.5, 0.26], [0.78, 0.38], [0.3, 0.62], [0.7, 0.62], [0.3, 0.86], [0.7, 0.86]],
  8: [[0.3, 0.13], [0.7, 0.13], [0.3, 0.38], [0.7, 0.38], [0.3, 0.62], [0.7, 0.62], [0.3, 0.87], [0.7, 0.87]],
  9: [[0.2, 0.18], [0.5, 0.18], [0.8, 0.18], [0.2, 0.5], [0.5, 0.5], [0.8, 0.5], [0.2, 0.82], [0.5, 0.82], [0.8, 0.82]],
};

const FLOWER_ICONS: (keyof typeof Ionicons.glyphMap)[] = ['flower', 'flower', 'flower', 'flower'];
const SEASON_ICONS: (keyof typeof Ionicons.glyphMap)[] = ['rose', 'sunny', 'leaf', 'snow'];

const TileFace = memo(function TileFace({
  face,
  w,
  h,
  colors,
}: {
  face: string;
  w: number;
  h: number;
  colors: TileColors;
}) {
  const kind = face[0];
  const n = Number(face.slice(1));
  const pad = Math.max(2, w * 0.1);
  const iw = w - pad * 2;
  const ih = h - pad * 2;
  const corner = (label: string, color: string) => (
    <Text style={[styles.corner, { fontSize: Math.max(7, w * 0.24), color, left: 2, top: 0 }]}>{label}</Text>
  );

  if (kind === 'd' || kind === 'b') {
    const spots = SPOTS[n];
    const dotColors = [colors.blue, colors.red, colors.green];
    return (
      <View style={StyleSheet.absoluteFill}>
        <View style={{ position: 'absolute', left: pad, top: pad, width: iw, height: ih }}>
          {spots.map(([sx, sy], k) => {
            if (kind === 'd') {
              const d = n === 1 ? iw * 0.78 : n <= 4 ? iw * 0.4 : n <= 6 ? iw * 0.34 : iw * 0.27;
              const c = n === 1 ? colors.red : dotColors[(k + n) % 3];
              return (
                <View
                  key={k}
                  style={{
                    position: 'absolute',
                    left: sx * iw - d / 2,
                    top: sy * ih - d / 2,
                    width: d,
                    height: d,
                    borderRadius: d / 2,
                    borderWidth: Math.max(1, d * 0.16),
                    borderColor: c,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <View style={{ width: d * 0.34, height: d * 0.34, borderRadius: d, backgroundColor: c }} />
                </View>
              );
            }
            const sw = n === 1 ? iw * 0.26 : Math.max(2, iw * 0.16);
            const sh = n === 1 ? ih * 0.8 : n <= 3 ? ih * 0.4 : n <= 6 ? ih * 0.28 : ih * 0.22;
            const c = n === 1 || (n >= 5 && k === Math.floor(spots.length / 2)) ? colors.red : colors.green;
            return (
              <View
                key={k}
                style={{
                  position: 'absolute',
                  left: sx * iw - sw / 2,
                  top: sy * ih - sh / 2,
                  width: sw,
                  height: sh,
                  borderRadius: sw / 2,
                  backgroundColor: c,
                  justifyContent: 'center',
                }}
              >
                <View style={{ height: Math.max(1, sh * 0.08), backgroundColor: 'rgba(255,255,255,0.7)' }} />
              </View>
            );
          })}
        </View>
        {corner(String(n), colors.ink)}
      </View>
    );
  }

  if (kind === 'c') {
    return (
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Text style={[styles.glyph, { fontSize: h * 0.32, color: colors.ink, lineHeight: h * 0.38 }]}>
          {NUMERALS[n - 1]}
        </Text>
        <Text style={[styles.glyph, { fontSize: h * 0.3, color: colors.red, lineHeight: h * 0.36 }]}>萬</Text>
        {corner(String(n), colors.ink)}
      </View>
    );
  }

  if (kind === 'w') {
    const [glyph, letter] = WINDS[face];
    return (
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Text style={[styles.glyph, { fontSize: h * 0.5, color: colors.ink }]}>{glyph}</Text>
        {corner(letter, colors.blue)}
      </View>
    );
  }

  if (kind === 'r') {
    if (face === 'rW') {
      return (
        <View style={[StyleSheet.absoluteFill, styles.center]}>
          <View
            style={{
              width: iw * 0.8,
              height: ih * 0.8,
              borderWidth: Math.max(2, w * 0.08),
              borderColor: colors.blue,
              borderRadius: 3,
            }}
          />
        </View>
      );
    }
    return (
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Text style={[styles.glyph, { fontSize: h * 0.52, color: face === 'rR' ? colors.red : colors.green }]}>
          {face === 'rR' ? '中' : '發'}
        </Text>
      </View>
    );
  }

  // Flowers (f1-f4) and seasons (s1-s4)
  const flower = kind === 'f';
  const tint = [colors.red, colors.blue, colors.green, colors.accent][n - 1];
  return (
    <View style={[StyleSheet.absoluteFill, styles.center]}>
      <Ionicons
        name={flower ? FLOWER_ICONS[n - 1] : SEASON_ICONS[n - 1]}
        size={Math.min(iw, ih) * 0.85}
        color={tint}
      />
      {corner(String(n), colors.ink)}
      <View style={[styles.bandBottom, { backgroundColor: flower ? colors.red : colors.blue, height: Math.max(2, h * 0.06) }]} />
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  center: { alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', fontWeight: '900' },
  glyph: { fontWeight: '700', textAlign: 'center', includeFontPadding: false },
  bandBottom: { position: 'absolute', left: 0, right: 0, bottom: 0, opacity: 0.6 },
});
