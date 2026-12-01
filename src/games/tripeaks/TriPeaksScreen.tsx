import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ArcadeButton, ArcadeResult, ArcadeShell, HudChip, useGameTimer } from '../../components/ArcadeShell';
import { DragArena, DropZone, useCardDrag, ViewRef } from '../../components/CardDrag';
import { formatTime } from '../../components/GameHeader';
import { DemoScript, DemoStep, useViewRegistry, ViewRegistry } from '../../components/GameDemo';
import type { ViewHandle } from '../../components/CardDrag';
import { rankLabel, SUIT_SYMBOLS } from '../../components/cards';
import { CardData, PlayingCard } from '../../components/PlayingCard';
import type { ArcadeSkin } from '../../data/extraSkins';
import { useArcadeSkin } from '../../hooks/useArcadeSkin';
import { useGameSetting } from '../../hooks/useGameSetting';
import { useLocalText } from '../../hooks/useLocalText';
import { usePlayer } from '../../context/PlayerContext';
import { RADIUS } from '../../theme';
import { FlightLayer, nextFlightKey, Point, TouchCard, useFlights } from '../pyramid/CardFx';
import {
  canPlay,
  createTriPeaksGame,
  draw,
  isExposed,
  isStuck,
  isWon,
  play,
  SLOTS,
  TABLEAU_SIZE,
  TRIPEAKS_DIFFICULTIES,
  TriPeaksDifficulty,
  TriPeaksState,
} from './engine';
import { applyTriPeaksDemoMove, planTriPeaksDemo, triPeaksDemoDeal } from './demo';

type Text2 = (en: string, ar: string) => string;

/** What the board lets the demo do through its normal move path. */
interface BoardApi {
  play: (index: number) => void;
  draw: () => void;
}

const cardName = (c: CardData) => `${rankLabel(c.rank)}${SUIT_SYMBOLS[c.suit]}`;
/** True when `card` is one rank above `top` (King to Ace wraps). */
const isOneUp = (card: CardData, top: CardData) => (card.rank - top.rank + 13) % 13 === 1;

export default function TriPeaksScreen() {
  const skin = useArcadeSkin('tripeaks');
  const L = useLocalText();
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [difficulty, setDifficulty, difficultyLoaded] = useGameSetting<TriPeaksDifficulty>(
    'tripeaks.difficulty',
    'normal',
    TRIPEAKS_DIFFICULTIES
  );
  const [game, setGame] = useState<TriPeaksState>(() => createTriPeaksGame('normal'));
  const [dealtFor, setDealtFor] = useState<TriPeaksDifficulty>('normal');
  const [demoActive, setDemoActive] = useState(false);
  // Bumped when the demo swaps the deal in or out: the board remounts so each
  // card's flip state starts from the new deal.
  const [boardEpoch, setBoardEpoch] = useState(0);
  const seconds = useGameTimer(result === null && !demoActive, roundKey);
  const registry = useViewRegistry();
  const latestGame = useRef(game);
  useEffect(() => {
    latestGame.current = game;
  }, [game]);
  const boardApi = useRef<BoardApi | null>(null);
  const bindBoard = useCallback((api: BoardApi | null) => {
    boardApi.current = api;
  }, []);
  const secondsRef = useRef(0);
  const roundToken = useRef(0);
  useEffect(() => {
    secondsRef.current = seconds;
  }, [seconds]);

  const newGame = useCallback((d: TriPeaksDifficulty) => {
    roundToken.current += 1;
    setGame(createTriPeaksGame(d));
    setDealtFor(d);
    setResult(null);
    setRoundKey((k) => k + 1);
  }, []);

  // The saved difficulty loads after the first deal: re-deal if nothing was played yet.
  const [settingApplied, setSettingApplied] = useState(false);
  if (difficultyLoaded && !settingApplied) {
    setSettingApplied(true);
    const untouched = game.waste.length === 1 && game.stock.length === 23;
    if (difficulty !== dealtFor && untouched) {
      setGame(createTriPeaksGame(difficulty));
      setDealtFor(difficulty);
    }
  }

  const commit = useCallback(
    (next: TriPeaksState) => {
      setGame(next);
      const won = isWon(next);
      if (!won && !isStuck(next)) return;
      const t = secondsRef.current;
      const left = next.tableau.filter(Boolean).length;
      const token = roundToken.current;
      const outcome: ArcadeResult = {
        outcome: won ? 'win' : 'loss',
        title: won ? undefined : L('No more plays', 'لا توجد حركات'),
        timeSec: t,
        score: next.score,
        stats: [
          { label: L('Score', 'النقاط'), value: String(next.score) },
          { label: L('Best streak', 'أفضل سلسلة'), value: String(next.bestStreak) },
          won
            ? { label: L('Time', 'الوقت'), value: formatTime(t) }
            : { label: L('Left', 'متبقية'), value: String(left) },
        ],
      };
      // Let the last card animation finish before the result appears.
      setTimeout(() => {
        if (roundToken.current === token) setResult(outcome);
      }, 450);
    },
    [L]
  );

  // "Watch a demo": a fixed Easy deal whose first moves play by themselves.
  const buildDemo = useCallback((): DemoScript | null => {
    const deal = triPeaksDemoDeal();
    const plan = planTriPeaksDemo(deal);
    if (plan.length === 0) return null;
    const saved = { game: latestGame.current, result };

    let s = deal;
    let plays = 0;
    let drawn = false;
    const moveSteps: DemoStep[] = [];
    for (const m of plan) {
      const before = s;
      const next = applyTriPeaksDemoMove(s, m);
      if (!next) break;
      s = next;
      const perform = () => {
        const api = boardApi.current;
        if (!api || !applyTriPeaksDemoMove(latestGame.current, m)) return;
        if (m.kind === 'play') api.play(m.index);
        else api.draw();
      };
      const top = before.waste[before.waste.length - 1];
      if (m.kind === 'draw') {
        drawn = true;
        moveSteps.push({
          titleEn: 'Stuck? Draw',
          titleAr: 'لا حركة؟ اسحب',
          textEn: `Nothing fits the ${cardName(top)}. Tap the stock for a new open card. Drawing ends your streak, so play all you can first.`,
          textAr: `لا ورقة تناسب ${cardName(top)}. اضغط الكومة لورقة مفتوحة جديدة. السحب يقطع السلسلة، فالعب كل ما تستطيع أولاً.`,
          focus: () => registry.union(['stock', 'waste']),
          run: perform,
        });
        continue;
      }
      const card = before.tableau[m.index]!;
      const up = isOneUp(card, top);
      const relEn = `The ${cardName(card)} is one ${up ? 'above' : 'below'} the open ${cardName(top)}`;
      const relAr = `ورقة ${cardName(card)} ${up ? 'أعلى' : 'أقل'} برتبة واحدة من الورقة المفتوحة ${cardName(top)}`;
      const n = plays++;
      moveSteps.push({
        titleEn: n === 0 ? (up ? 'One rank up' : 'One rank down') : drawn ? 'Play the new card' : 'Keep the streak',
        titleAr: n === 0 ? (up ? 'أعلى برتبة' : 'أقل برتبة') : drawn ? 'العب على الورقة الجديدة' : 'واصل السلسلة',
        textEn:
          n === 0
            ? `${relEn}, so it can go there. Tap it or drag it onto the open card.`
            : drawn
              ? `${relEn}. Face-down cards turn over once nothing covers them.`
              : `${relEn} too. Cards played in a row build a streak worth more points.`,
        textAr:
          n === 0
            ? `${relAr}، لذا يمكن لعبها عليها. اضغطها أو اسحبها إلى الورقة المفتوحة.`
            : drawn
              ? `${relAr}. تنقلب الأوراق المقلوبة حين لا يغطيها شيء.`
              : `${relAr} أيضاً. الأوراق المتتالية تكوّن سلسلة تمنح نقاطاً أكثر.`,
        focus: () => registry.union([card.id, 'waste']),
        run: perform,
      });
    }

    const ids = deal.tableau.filter((c): c is CardData => !!c).map((c) => c.id);
    return {
      setup: () => {
        roundToken.current += 1;
        setDemoActive(true);
        setResult(null);
        setGame(deal);
        setBoardEpoch((e) => e + 1);
      },
      teardown: () => {
        roundToken.current += 1;
        setGame(saved.game);
        setResult(saved.result);
        setBoardEpoch((e) => e + 1);
        setDemoActive(false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: 'Clear all 28 cards from the three peaks onto the open card. The round ends when the stock is empty and nothing fits.',
          textAr: 'انقل أوراق القمم الثلاث الـ28 كلها إلى الورقة المفتوحة. تنتهي الجولة حين تنفد الكومة ولا تناسب أي ورقة.',
          focus: () => registry.union(ids),
          readMs: 4200,
        },
        ...moveSteps,
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'Before drawing, look for the longest up-and-down chain. King and Ace connect both ways. Good luck!',
          textAr: 'قبل السحب، ابحث عن أطول سلسلة صعوداً ونزولاً. الملك والآس متصلان. بالتوفيق!',
        },
      ],
    };
  }, [registry, result]);

  return (
    <ArcadeShell
      game="tripeaks"
      demo={buildDemo}
      roundKey={roundKey}
      onNewGame={() => newGame(difficulty)}
      result={result}
      hud={
        <>
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
          <HudChip skin={skin} icon="star-outline" label={L('Score', 'النقاط')} value={game.score} />
          <HudChip
            skin={skin}
            icon="flame-outline"
            label={L('Streak', 'سلسلة')}
            value={game.streak}
            highlight={game.streak >= 5}
          />
        </>
      }
      controls={
        <View style={styles.row}>
          {TRIPEAKS_DIFFICULTIES.map((d) => (
            <ArcadeButton
              key={d}
              skin={skin}
              icon={d === 'easy' ? 'leaf-outline' : 'triangle-outline'}
              label={d === 'easy' ? L('Easy', 'سهل') : L('Classic', 'كلاسيكي')}
              variant="secondary"
              active={difficulty === d}
              onPress={() => {
                if (d === difficulty) return;
                setDifficulty(d);
                newGame(d);
              }}
            />
          ))}
        </View>
      }
    >
      {({ width, height, celebrate }) => (
        <TriPeaksBoard
          key={`${roundKey}:${boardEpoch}`}
          game={game}
          width={width}
          height={height}
          skin={skin}
          disabled={result !== null}
          onCommit={commit}
          celebrate={celebrate}
          L={L}
          registry={registry}
          onApi={bindBoard}
        />
      )}
    </ArcadeShell>
  );
}

/* --------------------------------- Layout ---------------------------------- */

interface Geometry {
  cw: number;
  ch: number;
  step: number;
  rowStep: number;
  ox: number;
  oy: number;
  stock: Point;
  waste: Point;
}

function computeGeometry(W: number, H: number): Geometry {
  // Tableau: 10 cards (+ gaps) wide, 2.5 card heights tall.
  const below = Math.min(W / 10.65, H / 5.35);
  const side = Math.min(W / 12.05, H / 3.6);
  const sideMode = side > below;
  const cw = Math.max(20, Math.floor(Math.min(sideMode ? side : below, 90)));
  const ch = Math.round(cw * 1.4);
  const g = Math.max(2, Math.round(cw * 0.06));
  const step = cw + g;
  const rowStep = Math.round(ch * 0.5);
  const tabW = 10 * cw + 9 * g;
  const tabH = ch + 3 * rowStep;
  if (sideMode) {
    const gap = Math.round(cw * 0.4);
    const ox = Math.round((W - (tabW + gap + cw)) / 2);
    const oy = Math.round((H - tabH) / 2);
    const cx = ox + tabW + gap + cw / 2;
    return {
      cw,
      ch,
      step,
      rowStep,
      ox,
      oy,
      stock: { x: cx, y: H / 2 - ch * 0.6 },
      waste: { x: cx, y: H / 2 + ch * 0.6 },
    };
  }
  const gap = Math.round(ch * 0.3);
  const ox = Math.round((W - tabW) / 2);
  const oy = Math.round((H - (tabH + gap + ch)) / 2);
  const y = oy + tabH + gap + ch / 2;
  return {
    cw,
    ch,
    step,
    rowStep,
    ox,
    oy,
    stock: { x: W / 2 - cw * 0.7, y },
    waste: { x: W / 2 + cw * 0.7, y },
  };
}

function slotCenter(geo: Geometry, i: number): Point {
  const s = SLOTS[i];
  return {
    x: geo.ox + s.x * geo.step + geo.cw / 2,
    y: geo.oy + s.row * geo.rowStep + geo.ch / 2,
  };
}

/* ---------------------------------- Cards ---------------------------------- */

/** A tableau card that flips face up when revealed and shakes on a bad tap. */
const TableauCard = React.memo(function TableauCard({
  card,
  index,
  left,
  top,
  cw,
  ch,
  z,
  skin,
  shakeKey,
  hidden,
  onPress,
  onPressIn,
  register,
}: {
  card: CardData;
  index: number;
  left: number;
  top: number;
  cw: number;
  ch: number;
  z: number;
  skin: ArcadeSkin;
  shakeKey: number;
  /** Being carried by a drag (the drag overlay draws it). */
  hidden: boolean;
  onPress?: (index: number) => void;
  onPressIn?: (index: number, view: ViewRef) => void;
  /** Callback ref on the card view (demo spotlights find cards with it). */
  register?: (el: ViewHandle | null) => void;
}) {
  const [shownUp, setShownUp] = useState(card.faceUp !== false);
  const [flip] = useState(() => new Animated.Value(1));
  const [shake] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (card.faceUp === false || shownUp) return;
    Animated.timing(flip, {
      toValue: 0,
      duration: 130,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(() => {
      setShownUp(true);
      Animated.timing(flip, {
        toValue: 1,
        duration: 160,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
    });
  }, [card.faceUp, shownUp, flip]);

  useEffect(() => {
    if (!shakeKey) return;
    shake.setValue(0);
    Animated.sequence([
      Animated.timing(shake, { toValue: 1, duration: 50, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -1, duration: 70, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 1, duration: 70, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0, duration: 50, useNativeDriver: true }),
    ]).start();
  }, [shakeKey, shake]);

  const shown = shownUp ? card : { ...card, faceUp: false };
  const press = onPress && shownUp ? () => onPress(index) : undefined;
  const pressIn = onPressIn && shownUp ? (view: ViewRef) => onPressIn(index, view) : undefined;

  return (
    <Animated.View
      ref={register}
      style={[
        styles.abs,
        {
          left,
          top,
          zIndex: z,
          transform: [
            { translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-5, 5] }) },
            { scaleX: flip },
          ],
        },
      ]}
    >
      <TouchCard
        card={shown}
        width={cw}
        height={ch}
        skin={skin}
        hidden={hidden}
        onPress={press}
        onPressIn={pressIn}
      />
    </Animated.View>
  );
});

/* ---------------------------------- Board ---------------------------------- */

interface BoardProps {
  game: TriPeaksState;
  width: number;
  height: number;
  skin: ArcadeSkin;
  disabled: boolean;
  onCommit: (next: TriPeaksState) => void;
  celebrate: (label: string, color?: string) => void;
  L: Text2;
  registry: ViewRegistry;
  /** Hands the demo the board's move actions (refreshed after every render). */
  onApi: (api: BoardApi | null) => void;
}

const TriPeaksBoard = React.memo(function TriPeaksBoard({
  game,
  width,
  height,
  skin,
  disabled,
  onCommit,
  celebrate,
  L,
  registry,
  onApi,
}: BoardProps) {
  const { triggerHaptic } = usePlayer();
  const geo = useMemo(() => computeGeometry(width, height), [width, height]);
  const { flights, add, finish } = useFlights();
  const [shake, setShake] = useState<{ index: number; n: number }>({ index: -1, n: 0 });

  /** Play tableau card i onto the waste; `fly` animates it there (taps). */
  const playCard = (i: number, fly: boolean) => {
    const next = play(game, i);
    if (!next) return;
    const card = game.tableau[i]!;
    if (fly) add({ key: nextFlightKey('play'), card, from: slotCenter(geo, i), to: geo.waste, mode: 'fly' });
    triggerHaptic(next.streak >= 5 ? 'medium' : 'light');
    if (isWon(next)) celebrate(L('All peaks cleared!', 'أزيلت كل القمم!'), skin.success);
    else if (i < 3) celebrate(L('Peak cleared!', 'قمة مكتملة!'));
    else if (next.streak >= 5) celebrate(L(`Streak x${next.streak}!`, `سلسلة x${next.streak}!`));
    onCommit(next);
  };

  const tapCard = (i: number) => {
    if (disabled) return;
    if (!canPlay(game, i)) {
      triggerHaptic('light');
      setShake((s) => ({ index: i, n: s.n + 1 }));
      return;
    }
    playCard(i, true);
  };

  // Drag an exposed card onto the waste: it glides in there, so no extra flight.
  const drag = useCardDrag<number, 'waste'>({
    enabled: !disabled,
    canDrop: (p) => canPlay(game, p.source),
    onDrop: (p) => playCard(p.source, false),
    renderCard: (card, w, h) => (
      <PlayingCard
        card={card}
        width={w}
        height={h}
        cardBackColors={skin.cardBack}
        cardBackArt={skin.cardBackArt}
      />
    ),
  });

  const armCard = (i: number, view: ViewRef) => {
    const card = game.tableau[i];
    if (disabled || !card || !isExposed(game.tableau, i)) return;
    drag.arm({ source: i, cards: [card] }, view);
  };

  const tapStock = () => {
    if (disabled || !game.stock.length) return;
    const card = game.stock[game.stock.length - 1];
    add({ key: nextFlightKey('draw'), card: { ...card, faceUp: true }, from: geo.stock, to: geo.waste, mode: 'fly' });
    triggerHaptic('light');
    onCommit(draw(game));
  };

  // The demo plays its moves through these, so they animate like a player's.
  useEffect(() => {
    onApi({ play: (i) => playCard(i, true), draw: tapStock });
  });
  useEffect(() => () => onApi(null), [onApi]);

  const flyingIds = new Set(flights.map((f) => f.card.id));
  let wasteCard: CardData | null = null;
  for (let i = game.waste.length - 1; i >= 0; i--) {
    if (!flyingIds.has(game.waste[i].id)) {
      wasteCard = game.waste[i];
      break;
    }
  }

  const { cw, ch } = geo;
  const stockEmpty = game.stock.length === 0;

  return (
    <DragArena drag={drag} style={{ width, height }}>
      {Array.from({ length: TABLEAU_SIZE }, (_, i) => {
        const card = game.tableau[i];
        if (!card) return null;
        const c = slotCenter(geo, i);
        const exposed = isExposed(game.tableau, i);
        return (
          <TableauCard
            key={card.id}
            card={card}
            index={i}
            left={c.x - cw / 2}
            top={c.y - ch / 2}
            cw={cw}
            ch={ch}
            z={SLOTS[i].row + 1}
            skin={skin}
            shakeKey={shake.index === i ? shake.n : 0}
            hidden={drag.draggingIds.has(card.id)}
            onPress={exposed && !disabled ? tapCard : undefined}
            onPressIn={exposed && !disabled ? armCard : undefined}
            register={registry.tag(card.id)}
          />
        );
      })}

      <Pressable
        ref={registry.tag('stock')}
        onPress={tapStock}
        disabled={disabled || stockEmpty}
        accessibilityRole="button"
        accessibilityLabel={L('Draw a card', 'اسحب ورقة')}
        style={[styles.abs, { left: geo.stock.x - cw / 2, top: geo.stock.y - ch / 2, width: cw, height: ch }]}
      >
        {!stockEmpty ? (
          <View>
            <PlayingCard
              card={game.stock[game.stock.length - 1]}
              width={cw}
              height={ch}
              cardBackColors={skin.cardBack}
              cardBackArt={skin.cardBackArt}
            />
            <View style={[styles.badge, { backgroundColor: skin.accent }]}>
              <Text style={styles.badgeText}>{game.stock.length}</Text>
            </View>
          </View>
        ) : (
          <View
            style={[styles.emptySlot, { width: cw, height: ch, borderColor: skin.border, backgroundColor: skin.surfaceAlt }]}
          >
            <Ionicons name="close" size={Math.round(cw * 0.42)} color={skin.textMuted} />
          </View>
        )}
      </Pressable>

      <View
        ref={registry.tag('waste')}
        collapsable={false}
        style={[styles.abs, { left: geo.waste.x - cw / 2, top: geo.waste.y - ch / 2, width: cw, height: ch }]}
      >
        {wasteCard && (
          <PlayingCard
            card={wasteCard}
            width={cw}
            height={ch}
            cardBackColors={skin.cardBack}
            cardBackArt={skin.cardBackArt}
          />
        )}
      </View>

      <FlightLayer flights={flights} width={cw} height={ch} skin={skin} onDone={finish} />

      {/* Drop target: the waste pile, landing right on its top card */}
      <DropZone
        drag={drag}
        id="waste"
        target="waste"
        highlightColor={skin.accent}
        style={[
          styles.abs,
          styles.dropLayer,
          { left: geo.waste.x - cw / 2, top: geo.waste.y - ch / 2, width: cw, height: ch },
        ]}
      />
    </DragArena>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  abs: { position: 'absolute' },
  dropLayer: { zIndex: 800 },
  emptySlot: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
});
