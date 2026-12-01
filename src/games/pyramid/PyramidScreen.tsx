import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ArcadeButton, ArcadeResult, ArcadeShell, HudChip, useGameTimer } from '../../components/ArcadeShell';
import { DragArena, DropZone, useCardDrag, ViewRef } from '../../components/CardDrag';
import { formatTime } from '../../components/GameHeader';
import { DemoScript, DemoStep, useViewRegistry, ViewRegistry } from '../../components/GameDemo';
import { CardData, rankLabel, SUIT_SYMBOLS } from '../../components/cards';
import { PlayingCard } from '../../components/PlayingCard';
import type { ArcadeSkin } from '../../data/extraSkins';
import { useArcadeSkin } from '../../hooks/useArcadeSkin';
import { useGameSetting } from '../../hooks/useGameSetting';
import { useLocalText } from '../../hooks/useLocalText';
import { usePlayer } from '../../context/PlayerContext';
import { RADIUS } from '../../theme';
import { FlightLayer, Flight, nextFlightKey, Point, TouchCard, useFlights } from './CardFx';
import { applyPyramidDemoMove, planPyramidDemo, pyramidDemoDeal } from './demo';
import {
  canDraw,
  canRecycle,
  cardAt,
  createPyramidGame,
  draw,
  hasAnyMove,
  isAvailable,
  isExposed,
  isWon,
  MAX_PASSES,
  PYRAMID_DIFFICULTIES,
  PYRAMID_ROWS,
  PYRAMID_SIZE,
  PyramidDifficulty,
  PyramidState,
  recycle,
  removeKing,
  removePair,
  slotIndex,
  slotRowCol,
  Source,
} from './engine';

type Text2 = (en: string, ar: string) => string;

/** What the board lets the demo do through its normal move path. */
interface BoardApi {
  pair: (a: Source, b: Source) => void;
  king: (src: Source) => void;
  draw: () => void;
}

const cardName = (c: CardData) => `${rankLabel(c.rank)}${SUIT_SYMBOLS[c.suit]}`;
const cardTag = (src: Source, game: PyramidState) =>
  src.kind === 'waste' ? 'waste' : (game.pyramid[src.index]?.id ?? '');

function scoreOf(state: PyramidState, won: boolean, seconds: number): number {
  return state.removed * 5 + (won ? 150 + Math.max(0, 300 - seconds) : 0);
}

export default function PyramidScreen() {
  const skin = useArcadeSkin('pyramid');
  const L = useLocalText();
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [difficulty, setDifficulty, difficultyLoaded] = useGameSetting<PyramidDifficulty>(
    'pyramid.difficulty',
    'normal',
    PYRAMID_DIFFICULTIES
  );
  const [game, setGame] = useState<PyramidState>(() => createPyramidGame('normal'));
  const [dealtFor, setDealtFor] = useState<PyramidDifficulty>('normal');
  const [selected, setSelected] = useState<Source | null>(null);
  const [demoActive, setDemoActive] = useState(false);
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

  const newGame = useCallback((d: PyramidDifficulty) => {
    roundToken.current += 1;
    setSelected(null);
    setGame(createPyramidGame(d));
    setDealtFor(d);
    setResult(null);
    setRoundKey((k) => k + 1);
  }, []);

  // The saved difficulty loads after the first deal: re-deal if nothing was played yet.
  const [settingApplied, setSettingApplied] = useState(false);
  if (difficultyLoaded && !settingApplied) {
    setSettingApplied(true);
    const untouched = game.removed === 0 && game.waste.length === 0 && game.pass === 1;
    if (difficulty !== dealtFor && untouched) {
      setGame(createPyramidGame(difficulty));
      setDealtFor(difficulty);
    }
  }

  const commit = useCallback(
    (next: PyramidState) => {
      setGame(next);
      const won = isWon(next);
      if (!won && hasAnyMove(next)) return;
      const t = secondsRef.current;
      const left = next.pyramid.filter(Boolean).length;
      const token = roundToken.current;
      const outcome: ArcadeResult = {
        outcome: won ? 'win' : 'loss',
        title: won ? undefined : L('Out of moves', 'لا توجد حركات'),
        timeSec: t,
        score: scoreOf(next, won, t),
        stats: [
          { label: L('Time', 'الوقت'), value: formatTime(t) },
          { label: L('Cleared', 'أزيلت'), value: String(next.removed) },
          won
            ? { label: L('Passes', 'الجولات'), value: `${next.pass}/${MAX_PASSES}` }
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

  const left = game.pyramid.filter(Boolean).length;

  // "Watch a demo": a fixed Easy deal whose first moves play by themselves.
  const buildDemo = useCallback((): DemoScript | null => {
    const deal = pyramidDemoDeal();
    const plan = planPyramidDemo(deal);
    if (plan.length === 0) return null;
    const saved = { game: latestGame.current, result, selected };

    let s = deal;
    const moveSteps: DemoStep[] = [];
    for (const m of plan) {
      const before = s;
      const next = applyPyramidDemoMove(s, m);
      if (!next) break;
      s = next;
      const perform = () => {
        const api = boardApi.current;
        if (!api || !applyPyramidDemoMove(latestGame.current, m)) return;
        if (m.kind === 'pair') api.pair(m.a, m.b);
        else if (m.kind === 'king') api.king(m.src);
        else api.draw();
      };
      if (m.kind === 'pair') {
        const a = cardAt(before, m.a)!;
        const b = cardAt(before, m.b)!;
        const tags = [cardTag(m.a, before), cardTag(m.b, before)];
        const waste = m.a.kind === 'waste' ? a : m.b.kind === 'waste' ? b : null;
        const other = waste === a ? b : a;
        moveSteps.push(
          waste
            ? {
                titleEn: 'Use the waste',
                titleAr: 'استخدم الورقة المسحوبة',
                textEn: `The drawn ${cardName(waste)} pairs with the ${cardName(other)}: ${waste.rank} + ${other.rank} = 13. Drag one onto the other.`,
                textAr: `الورقة المسحوبة ${cardName(waste)} تكوّن زوجاً مع ${cardName(other)}: ${waste.rank} + ${other.rank} = 13. اسحب إحداهما فوق الأخرى.`,
                focus: () => registry.union(tags),
                run: perform,
              }
            : {
                titleEn: 'Make 13',
                titleAr: 'كوّن 13',
                textEn: `${cardName(a)} and ${cardName(b)} add up to 13 (${a.rank} + ${b.rank}). Both are uncovered, so tap one, then the other, to remove them.`,
                textAr: `مجموع ${cardName(a)} و${cardName(b)} هو 13 (${a.rank} + ${b.rank}). كلتاهما مكشوفة، فاضغط إحداهما ثم الأخرى لإزالتهما.`,
                focus: () => registry.union(tags),
                run: perform,
              }
        );
      } else if (m.kind === 'king') {
        const k = cardAt(before, m.src)!;
        const tag = cardTag(m.src, before);
        moveSteps.push({
          titleEn: 'Kings go alone',
          titleAr: 'الملك يُزال وحده',
          textEn: `A King counts as 13 by itself. Tap the ${cardName(k)} to remove it with no partner.`,
          textAr: `الملك يساوي 13 وحده. اضغط ${cardName(k)} لإزالته دون شريك.`,
          focus: () => registry.rect(tag),
          run: perform,
        });
      } else {
        moveSteps.push({
          titleEn: 'Draw a card',
          titleAr: 'اسحب ورقة',
          textEn: 'No more pairs? Tap the stock to turn a card face up. You can go through the stock 3 times.',
          textAr: 'لا توجد أزواج أخرى؟ اضغط الكومة لكشف ورقة. يمكنك المرور على الكومة 3 مرات.',
          focus: () => registry.union(['stock', 'waste']),
          run: perform,
        });
      }
    }

    const ids = deal.pyramid.filter((c): c is CardData => !!c).map((c) => c.id);
    return {
      setup: () => {
        roundToken.current += 1;
        setDemoActive(true);
        setResult(null);
        setGame(deal);
        setSelected(null);
      },
      teardown: () => {
        roundToken.current += 1;
        setGame(saved.game);
        setResult(saved.result);
        setSelected(saved.selected);
        setDemoActive(false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: 'Clear all 28 pyramid cards by removing uncovered pairs that add up to 13. You lose when no pair is left and the stock is used up.',
          textAr: 'أزل أوراق الهرم الـ28 كلها بإزالة أزواج مكشوفة مجموعها 13. تخسر إذا لم يبقَ زوج ونفدت الكومة.',
          focus: () => registry.union(ids),
          readMs: 4200,
        },
        ...moveSteps,
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'Work from the bottom up, and before using a card, check whether another card needs it to make 13. Good luck!',
          textAr: 'ابدأ من الأسفل إلى الأعلى، وقبل استخدام ورقة تأكد أن ورقة أخرى لا تحتاجها لتكوين 13. بالتوفيق!',
        },
      ],
    };
  }, [registry, result, selected]);

  return (
    <ArcadeShell
      game="pyramid"
      demo={buildDemo}
      roundKey={roundKey}
      onNewGame={() => newGame(difficulty)}
      result={result}
      hud={
        <>
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
          <HudChip skin={skin} icon="triangle-outline" label={L('Left', 'متبقية')} value={left} />
          <HudChip
            skin={skin}
            icon="refresh"
            label={L('Pass', 'الجولة')}
            value={`${game.pass}/${MAX_PASSES}`}
          />
        </>
      }
      controls={
        <View style={styles.row}>
          {PYRAMID_DIFFICULTIES.map((d) => (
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
        <PyramidBoard
          key={roundKey}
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
          selected={selected}
          setSelected={setSelected}
        />
      )}
    </ArcadeShell>
  );
}

/* ---------------------------------- Board ---------------------------------- */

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
  // Pyramid: 7 cards + gaps wide, 4 card heights tall (rows overlap by half).
  const below = Math.min(W / 7.5, H / 7.4);
  const side = Math.min(W / 8.95, H / 5.65);
  const sideMode = side > below;
  const cw = Math.max(20, Math.floor(Math.min(sideMode ? side : below, 96)));
  const ch = Math.round(cw * 1.4);
  const g = Math.max(2, Math.round(cw * 0.08));
  const step = cw + g;
  const rowStep = Math.round(ch * 0.5);
  const pyrW = 7 * cw + 6 * g;
  const pyrH = ch + 6 * rowStep;
  if (sideMode) {
    const gap = Math.round(cw * 0.4);
    const totalW = pyrW + gap + cw;
    const ox = Math.round((W - totalW) / 2);
    const oy = Math.round((H - pyrH) / 2);
    const cx = ox + pyrW + gap + cw / 2;
    return {
      cw,
      ch,
      step,
      rowStep,
      ox,
      oy,
      stock: { x: cx, y: H / 2 - ch * 0.62 },
      waste: { x: cx, y: H / 2 + ch * 0.62 },
    };
  }
  const gap = Math.round(ch * 0.25);
  const totalH = pyrH + gap + ch;
  const ox = Math.round((W - pyrW) / 2);
  const oy = Math.round((H - totalH) / 2);
  const y = oy + pyrH + gap + ch / 2;
  return {
    cw,
    ch,
    step,
    rowStep,
    ox,
    oy,
    stock: { x: W / 2 - cw * 0.65, y },
    waste: { x: W / 2 + cw * 0.65, y },
  };
}

function slotCenter(geo: Geometry, index: number): Point {
  const { row, col } = slotRowCol(index);
  return {
    x: geo.ox + ((PYRAMID_ROWS - 1 - row) / 2 + col) * geo.step + geo.cw / 2,
    y: geo.oy + row * geo.rowStep + geo.ch / 2,
  };
}

function sameSource(a: Source, b: Source): boolean {
  if (a.kind === 'waste' || b.kind === 'waste') return a.kind === b.kind;
  return a.index === b.index;
}

/** Stable drop targets (one per pyramid slot, plus the waste top). */
const SLOT_TARGETS: Source[] = Array.from({ length: PYRAMID_SIZE }, (_, index) => ({
  kind: 'pyramid',
  index,
}));
const WASTE_TARGET: Source = { kind: 'waste' };

function rowCleared(state: PyramidState, row: number): boolean {
  for (let c = 0; c <= row; c++) if (state.pyramid[slotIndex(row, c)]) return false;
  return true;
}

interface BoardProps {
  game: PyramidState;
  width: number;
  height: number;
  skin: ArcadeSkin;
  disabled: boolean;
  onCommit: (next: PyramidState) => void;
  celebrate: (label: string, color?: string) => void;
  L: Text2;
  registry: ViewRegistry;
  /** Hands the demo the board's move actions (refreshed after every render). */
  onApi: (api: BoardApi | null) => void;
  selected: Source | null;
  setSelected: (s: Source | null) => void;
}

const PyramidBoard = React.memo(function PyramidBoard({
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
  selected,
  setSelected,
}: BoardProps) {
  const { triggerHaptic } = usePlayer();
  const geo = useMemo(() => computeGeometry(width, height), [width, height]);
  const { flights, add, finish } = useFlights();

  const centerOf = useCallback(
    (src: Source): Point => (src.kind === 'waste' ? geo.waste : slotCenter(geo, src.index)),
    [geo]
  );

  const popAll = (srcs: Source[]) => {
    const list: Flight[] = [];
    for (const s of srcs) {
      const card = cardAt(game, s);
      if (card) list.push({ key: nextFlightKey('pop'), card, from: centerOf(s), mode: 'pop' });
    }
    add(list);
  };

  const afterRemoval = (next: PyramidState) => {
    for (let r = 0; r < PYRAMID_ROWS - 1; r++) {
      if (!rowCleared(game, r) && rowCleared(next, r) && !isWon(next)) {
        celebrate(L('Row cleared!', 'صف مكتمل!'));
        break;
      }
    }
    if (isWon(next)) celebrate(L('Pyramid cleared!', 'الهرم مكتمل!'), skin.success);
    onCommit(next);
  };

  const removeNow = (srcs: Source[], next: PyramidState) => {
    triggerHaptic('medium');
    popAll(srcs);
    setSelected(null);
    afterRemoval(next);
  };

  const tap = (src: Source) => {
    if (disabled || !isAvailable(game, src)) return;
    const card = cardAt(game, src)!;
    if (card.rank === 13) {
      const next = removeKing(game, src);
      if (next) removeNow([src], next);
      return;
    }
    if (!selected) {
      triggerHaptic('light');
      setSelected(src);
      return;
    }
    if (sameSource(selected, src)) {
      setSelected(null);
      return;
    }
    const next = removePair(game, selected, src);
    if (next) {
      removeNow([selected, src], next);
    } else {
      triggerHaptic('light');
      setSelected(src);
    }
  };

  const tapStock = () => {
    if (disabled) return;
    if (canDraw(game)) {
      const card = game.stock[game.stock.length - 1];
      add({ key: nextFlightKey('draw'), card: { ...card, faceUp: true }, from: geo.stock, to: geo.waste, mode: 'fly' });
      if (selected?.kind === 'waste') setSelected(null);
      triggerHaptic('light');
      onCommit(draw(game));
    } else if (canRecycle(game)) {
      const card = game.waste[game.waste.length - 1];
      add({ key: nextFlightKey('recycle'), card: { ...card, faceUp: false }, from: geo.waste, to: geo.stock, mode: 'fly' });
      if (selected?.kind === 'waste') setSelected(null);
      triggerHaptic('medium');
      onCommit(recycle(game));
    }
  };

  // The demo plays its moves through these, so they animate like a player's.
  useEffect(() => {
    onApi({
      pair: (a, b) => {
        const next = removePair(game, a, b);
        if (next) removeNow([a, b], next);
      },
      king: (src) => {
        const next = removeKing(game, src);
        if (next) removeNow([src], next);
      },
      draw: tapStock,
    });
  });
  useEffect(() => () => onApi(null), [onApi]);

  // Drag a card onto a partner summing to 13: both pop where it landed.
  const drag = useCardDrag<Source, Source>({
    enabled: !disabled,
    canDrop: (p, to) => !sameSource(p.source, to) && removePair(game, p.source, to) !== null,
    onDrop: (p, to) => {
      const next = removePair(game, p.source, to);
      if (!next) return;
      const at = centerOf(to);
      const list: Flight[] = [];
      for (const s of [to, p.source]) {
        const card = cardAt(game, s);
        if (card) list.push({ key: nextFlightKey('pop'), card, from: at, mode: 'pop' });
      }
      add(list);
      triggerHaptic('medium');
      setSelected(null);
      afterRemoval(next);
    },
    onPickUp: () => setSelected(null),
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

  const armCard = (src: Source, view: ViewRef) => {
    if (disabled || !isAvailable(game, src)) return;
    const card = cardAt(game, src);
    if (card) drag.arm({ source: src, cards: [card] }, view);
  };

  const flyingIds = new Set(flights.filter((f) => f.mode === 'fly').map((f) => f.card.id));
  let wasteTop: { card: (typeof game.waste)[number]; isTop: boolean } | null = null;
  for (let i = game.waste.length - 1; i >= 0; i--) {
    if (!flyingIds.has(game.waste[i].id)) {
      wasteTop = { card: game.waste[i], isTop: i === game.waste.length - 1 };
      break;
    }
  }
  const wasteDragged = !!wasteTop && drag.draggingIds.has(wasteTop.card.id);
  const wasteUnder = wasteDragged && game.waste.length > 1 ? game.waste[game.waste.length - 2] : null;

  const { cw, ch } = geo;
  const recyclesLeft = MAX_PASSES - game.pass;
  const stockEmpty = game.stock.length === 0;

  return (
    <DragArena drag={drag} style={{ width, height }}>
      {Array.from({ length: PYRAMID_SIZE }, (_, i) => {
        const card = game.pyramid[i];
        if (!card) return null;
        const c = slotCenter(geo, i);
        const exposed = isExposed(game.pyramid, i);
        const isSel = selected?.kind === 'pyramid' && selected.index === i;
        const live = exposed && !disabled;
        return (
          <View
            key={card.id}
            ref={registry.tag(card.id)}
            collapsable={false}
            style={[styles.abs, { left: c.x - cw / 2, top: c.y - ch / 2, zIndex: slotRowCol(i).row + 1 }]}
          >
            <TouchCard
              card={card}
              width={cw}
              height={ch}
              skin={skin}
              selected={isSel}
              hidden={drag.draggingIds.has(card.id)}
              onPress={live ? () => tap(SLOT_TARGETS[i]) : undefined}
              onPressIn={live ? (view) => armCard(SLOT_TARGETS[i], view) : undefined}
            />
          </View>
        );
      })}

      {/* Stock */}
      <Pressable
        ref={registry.tag('stock')}
        onPress={tapStock}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={stockEmpty ? L('Recycle stock', 'إعادة تدوير الكومة') : L('Draw a card', 'اسحب ورقة')}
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
            style={[
              styles.emptySlot,
              { width: cw, height: ch, borderColor: skin.border, backgroundColor: skin.surfaceAlt },
            ]}
          >
            <Ionicons
              name={canRecycle(game) ? 'refresh' : 'close'}
              size={Math.round(cw * 0.42)}
              color={canRecycle(game) ? skin.accent : skin.textMuted}
            />
            <Text style={[styles.slotText, { color: skin.textMuted, fontSize: Math.max(9, Math.round(cw * 0.2)) }]}>
              {recyclesLeft}
            </Text>
          </View>
        )}
      </Pressable>

      {/* Waste */}
      <View
        ref={registry.tag('waste')}
        collapsable={false}
        style={[styles.abs, { left: geo.waste.x - cw / 2, top: geo.waste.y - ch / 2 }]}
      >
        {wasteUnder && (
          <View style={styles.abs}>
            <PlayingCard
              card={wasteUnder}
              width={cw}
              height={ch}
              cardBackColors={skin.cardBack}
              cardBackArt={skin.cardBackArt}
            />
          </View>
        )}
        {wasteTop ? (
          <TouchCard
            key={wasteTop.card.id}
            card={wasteTop.card}
            width={cw}
            height={ch}
            skin={skin}
            selected={selected?.kind === 'waste'}
            hidden={wasteDragged}
            onPress={wasteTop.isTop && !disabled ? () => tap(WASTE_TARGET) : undefined}
            onPressIn={wasteTop.isTop && !disabled ? (view) => armCard(WASTE_TARGET, view) : undefined}
          />
        ) : (
          <View
            style={[
              styles.emptySlot,
              { width: cw, height: ch, borderColor: skin.border, backgroundColor: skin.surfaceAlt },
            ]}
          />
        )}
      </View>

      <FlightLayer flights={flights} width={cw} height={ch} skin={skin} onDone={finish} />

      {/* Drop targets: every exposed card and the waste top, landing right on it */}
      {SLOT_TARGETS.map((t, i) => {
        if (!isExposed(game.pyramid, i)) return null;
        const c = slotCenter(geo, i);
        return (
          <DropZone
            key={`drop${i}`}
            drag={drag}
            id={`slot${i}`}
            target={t}
            highlightColor={skin.accent}
            style={[styles.abs, styles.dropLayer, { left: c.x - cw / 2, top: c.y - ch / 2, width: cw, height: ch }]}
          />
        );
      })}
      {wasteTop?.isTop && (
        <DropZone
          drag={drag}
          id="waste"
          target={WASTE_TARGET}
          highlightColor={skin.accent}
          style={[
            styles.abs,
            styles.dropLayer,
            { left: geo.waste.x - cw / 2, top: geo.waste.y - ch / 2, width: cw, height: ch },
          ]}
        />
      )}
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
  slotText: { fontWeight: '800', marginTop: 2 },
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
