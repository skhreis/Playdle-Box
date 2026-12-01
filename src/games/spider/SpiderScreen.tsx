import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ArcadeButton,
  ArcadeResult,
  ArcadeShell,
  HudChip,
  useGameTimer,
} from '../../components/ArcadeShell';
import { CardDrag, DragArena, DropZone, useCardDrag, ViewRef } from '../../components/CardDrag';
import { formatTime } from '../../components/GameHeader';
import { DemoScript, useViewRegistry, ViewRegistry } from '../../components/GameDemo';
import { rankLabel, SUIT_SYMBOLS } from '../../components/cards';
import { planSpiderDemo, spiderDemoDeal } from './demo';
import { CardData, PlayingCard } from '../../components/PlayingCard';
import { usePlayer } from '../../context/PlayerContext';
import type { ArcadeSkin } from '../../data/extraSkins';
import { useArcadeSkin } from '../../hooks/useArcadeSkin';
import { useLocalText } from '../../hooks/useLocalText';
import { SHADOWS } from '../../theme';
import { CardSlot, CardSprite, cardMetrics, columnOffsets, runShake } from './CardSprite';
import {
  applyMove,
  canDeal,
  canMove,
  COLUMN_COUNT,
  createSpiderGame,
  dealRow,
  findCompleteRun,
  hasLegalMove,
  isRunFrom,
  isWon,
  removeRun,
  RUNS_TO_WIN,
  spiderScore,
  SpiderState,
  SuitCount,
} from './engine';

interface Selection {
  col: number;
  index: number;
}

const STOCK_ID = '__stock';
const NO_SHAKE = new Animated.Value(0);
const BACK_CARD: CardData = { id: 'stock-back', suit: 'spades', rank: 1, faceUp: false };

function spiderLayout(width: number, height: number) {
  const gap = Math.max(2, Math.floor(width * 0.008));
  const byW = (width - gap * (COLUMN_COUNT - 1)) / COLUMN_COUNT;
  const byH = (height - gap * 3) / (1.4 * 3.2);
  const m = cardMetrics(Math.min(byW, byH));
  const boardW = m.width * COLUMN_COUNT + gap * (COLUMN_COUNT - 1);
  const left = Math.max(0, Math.floor((width - boardW) / 2));
  const tableauY = m.height + gap * 3;
  return {
    m,
    gap,
    tableauY,
    tableauH: Math.max(m.height, height - tableauY),
    colX: (i: number) => left + i * (m.width + gap),
  };
}

function locate(state: SpiderState, id: string): Selection | null {
  for (let c = 0; c < state.columns.length; c++) {
    const i = state.columns[c].findIndex((card) => card.id === id);
    if (i >= 0) return { col: c, index: i };
  }
  return null;
}

/** Best column for a tap-again auto move: same suit first, then any legal pile. */
function autoTarget(state: SpiderState, sel: Selection): number {
  const lead = state.columns[sel.col][sel.index];
  let fallback = -1;
  let empty = -1;
  for (let c = 0; c < state.columns.length; c++) {
    if (!canMove(state, sel.col, sel.index, c)) continue;
    const dst = state.columns[c];
    if (dst.length === 0) {
      if (empty < 0) empty = c;
      continue;
    }
    if (dst[dst.length - 1].suit === lead.suit) return c;
    if (fallback < 0) fallback = c;
  }
  return fallback >= 0 ? fallback : empty;
}

interface BoardProps {
  game: SpiderState;
  width: number;
  height: number;
  skin: ArcadeSkin;
  selection: Selection | null;
  lastMoved: string[];
  shakeIds: string[];
  shake: Animated.Value;
  completeLabel: string;
  celebrate: (label: string) => void;
  onCardPress: (id: string) => void;
  onColumnPress: (col: number) => void;
  onStockPress: () => void;
  drag: CardDrag<Selection, number>;
  registry: ViewRegistry;
}

const SpiderBoard = React.memo(function SpiderBoard({
  game,
  width,
  height,
  skin,
  selection,
  lastMoved,
  shakeIds,
  shake,
  completeLabel,
  celebrate,
  onCardPress,
  onColumnPress,
  onStockPress,
  drag,
  registry,
}: BoardProps) {
  const lay = useMemo(() => spiderLayout(width, height), [width, height]);
  const { m } = lay;
  const stockX = lay.colX(0);

  const prevCompleted = useRef(game.completed.length);
  useEffect(() => {
    if (game.completed.length > prevCompleted.current) celebrate(completeLabel);
    prevCompleted.current = game.completed.length;
  }, [game.completed.length, celebrate, completeLabel]);

  const sprites = useMemo(() => {
    const moved = new Set(lastMoved);
    const out: {
      card: CardData;
      x: number;
      y: number;
      z: number;
      delay: number;
      selected: boolean;
    }[] = [];
    game.columns.forEach((col, c) => {
      const ys = columnOffsets(col, m, lay.tableauH);
      col.forEach((card, i) => {
        out.push({
          card,
          x: lay.colX(c),
          y: lay.tableauY + ys[i],
          z: i + 1 + (moved.has(card.id) ? 500 : 0),
          delay: c * 40 + i * 14,
          selected: !!selection && selection.col === c && i >= selection.index,
        });
      });
    });
    game.completed.forEach((run, r) => {
      run.forEach((card, i) => {
        out.push({
          card,
          x: lay.colX(2 + r),
          y: 0,
          z: 14 - i + (moved.has(card.id) ? 500 : 0),
          delay: 0,
          selected: false,
        });
      });
    });
    return out.sort((a, b) => a.z - b.z);
  }, [game, lay, m, lastMoved, selection]);

  const shaking = useMemo(() => new Set(shakeIds), [shakeIds]);

  const columnYs = useMemo(
    () => game.columns.map((col) => columnOffsets(col, m, lay.tableauH)),
    [game.columns, m, lay.tableauH]
  );

  // Touch down on a card: carry it and everything on top of it if it is a run.
  const onCardPressIn = useCallback(
    (id: string, view: ViewRef) => {
      const loc = locate(game, id);
      if (!loc) return;
      const col = game.columns[loc.col];
      if (!isRunFrom(col, loc.index)) return;
      const ys = columnYs[loc.col];
      drag.arm(
        {
          source: loc,
          cards: col.slice(loc.index),
          stackOffset: loc.index < col.length - 1 ? ys[loc.index + 1] - ys[loc.index] : m.faceUpOffset,
        },
        view
      );
    },
    [columnYs, drag, game, m.faceUpOffset]
  );
  const piles = Math.ceil(game.stock.length / COLUMN_COUNT);

  return (
    <DragArena drag={drag} style={{ width, height }}>
      {/* Foundations */}
      {Array.from({ length: RUNS_TO_WIN }, (_, r) => (
        <CardSlot
          key={`f${r}`}
          x={lay.colX(2 + r)}
          y={0}
          width={m.width}
          height={m.height}
          skin={skin}
          label="K"
        />
      ))}

      {/* Column hit areas */}
      {game.columns.map((col, c) => (
        <Pressable
          key={`col${c}`}
          onPress={() => onColumnPress(c)}
          style={[
            styles.abs,
            { left: lay.colX(c), top: lay.tableauY, width: m.width, height: lay.tableauH },
          ]}
        >
          {col.length === 0 && (
            <View
              style={[
                styles.emptyCol,
                {
                  width: m.width,
                  height: m.height,
                  borderRadius: Math.max(6, Math.round(m.width * 0.14)),
                  borderColor:
                    selection && selection.col !== c ? skin.accent : skin.border,
                  backgroundColor: skin.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.45)',
                },
              ]}
            />
          )}
        </Pressable>
      ))}

      {/* Stock */}
      {piles > 0 ? (
        <Animated.View
          style={[
            styles.abs,
            {
              left: stockX,
              top: 0,
              zIndex: 2,
              transform: [{ translateX: shaking.has(STOCK_ID) ? shake : NO_SHAKE }],
            },
          ]}
        >
          <Pressable onPress={onStockPress} hitSlop={4} ref={registry.tag('stock')}>
            <View style={{ width: m.width + (Math.min(piles, 5) - 1) * 3, height: m.height }}>
              {Array.from({ length: Math.min(piles, 5) }, (_, k) => (
                <View key={k} style={[styles.abs, { left: k * 3, top: 0 }]}>
                  <PlayingCard
                    card={BACK_CARD}
                    width={m.width}
                    height={m.height}
                    compact
                    cardBackColors={skin.cardBack}
                    cardBackArt={skin.cardBackArt}
                  />
                </View>
              ))}
              <View
                style={[
                  styles.stockBadge,
                  { backgroundColor: skin.accent, left: (Math.min(piles, 5) - 1) * 3 + m.width - 14 },
                ]}
              >
                <Text style={styles.stockBadgeText}>{piles}</Text>
              </View>
            </View>
          </Pressable>
        </Animated.View>
      ) : (
        <CardSlot x={stockX} y={0} width={m.width} height={m.height} skin={skin} />
      )}

      {/* Cards */}
      {sprites.map((s) => (
        <CardSprite
          key={s.card.id}
          card={s.card}
          x={s.x}
          y={s.y}
          z={s.z + 10}
          width={m.width}
          height={m.height}
          originX={stockX}
          originY={0}
          delay={s.delay}
          selected={s.selected}
          compact={m.compact}
          shake={shaking.has(s.card.id) ? shake : undefined}
          skin={skin}
          onPress={onCardPress}
          onPressIn={onCardPressIn}
          register={registry.tag(s.card.id)}
          hidden={drag.draggingIds.has(s.card.id)}
          snap={drag.landedIds.has(s.card.id)}
        />
      ))}

      {/* Drop piles: one per column, landing just below its last card */}
      {game.columns.map((col, c) => {
        const ys = columnYs[c];
        const landY =
          col.length === 0
            ? 0
            : Math.min(ys[col.length - 1] + m.faceUpOffset, Math.max(0, lay.tableauH - m.height));
        return (
          <DropZone
            key={`drop${c}`}
            drag={drag}
            id={`col${c}`}
            target={c}
            land={{ x: 0, y: landY }}
            highlightColor={skin.accent}
            style={[
              styles.abs,
              styles.dropLayer,
              { left: lay.colX(c), top: lay.tableauY, width: m.width, height: lay.tableauH },
            ]}
          />
        );
      })}
    </DragArena>
  );
});

export default function SpiderScreen() {
  const skin = useArcadeSkin('spider');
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

  const [suits, setSuits] = useState<SuitCount>(1);
  const [game, setGame] = useState<SpiderState>(() => createSpiderGame(1));
  const [selection, setSelection] = useState<Selection | null>(null);
  const [lastMoved, setLastMoved] = useState<string[]>([]);
  const [shakeIds, setShakeIds] = useState<string[]>([]);
  const [shake] = useState(() => new Animated.Value(0));
  const latestGame = useRef(game);
  useEffect(() => {
    latestGame.current = game;
  }, [game]);

  const newGame = useCallback((s: SuitCount) => {
    setGame(createSpiderGame(s));
    setSelection(null);
    setLastMoved([]);
    setShakeIds([]);
    setResult(null);
    setRoundKey((k) => k + 1);
  }, []);

  const shakeCards = useCallback(
    (ids: string[]) => {
      setShakeIds(ids);
      runShake(shake);
      triggerHaptic('error');
    },
    [shake, triggerHaptic]
  );

  const commit = useCallback(
    (next: SpiderState, moved: string[]) => {
      setGame(next);
      setSelection(null);
      setLastMoved(moved);
      if (isWon(next)) {
        const score = spiderScore(next);
        setResult({
          outcome: 'win',
          timeSec: secondsRef.current,
          score,
          stats: [
            { label: L('Time', 'الوقت'), value: formatTime(secondsRef.current) },
            { label: L('Moves', 'الحركات'), value: String(next.moves) },
            { label: L('Score', 'النقاط'), value: String(score) },
          ],
        });
      } else if (next.stock.length === 0 && findCompleteRun(next) < 0 && !hasLegalMove(next)) {
        setResult({
          outcome: 'loss',
          title: L('No moves left', 'لا توجد حركات متبقية'),
          timeSec: secondsRef.current,
          score: spiderScore(next),
          stats: [
            { label: L('Runs', 'المجموعات'), value: `${next.completed.length}/${RUNS_TO_WIN}` },
            { label: L('Moves', 'الحركات'), value: String(next.moves) },
            { label: L('Score', 'النقاط'), value: String(spiderScore(next)) },
          ],
        });
      }
    },
    [L]
  );

  // A finished K..A run flies to the foundations after it lands.
  useEffect(() => {
    if (result) return;
    const idx = findCompleteRun(game);
    if (idx < 0) return;
    const t = setTimeout(() => {
      const col = game.columns[idx];
      const ids = col.slice(col.length - 13).map((c) => c.id);
      triggerHaptic('success');
      commit(removeRun(game, idx), ids);
    }, 380);
    return () => clearTimeout(t);
  }, [game, result, commit, triggerHaptic]);

  const tryMove = useCallback(
    (sel: Selection, to: number) => {
      const src = game.columns[sel.col];
      if (canMove(game, sel.col, sel.index, to)) {
        triggerHaptic('light');
        commit(
          applyMove(game, sel.col, sel.index, to),
          src.slice(sel.index).map((c) => c.id)
        );
      } else {
        shakeCards(src.slice(sel.index).map((c) => c.id));
        setSelection(null);
      }
    },
    [commit, game, shakeCards, triggerHaptic]
  );

  const drag = useCardDrag<Selection, number>({
    enabled: !result,
    canDrop: (p, to) => canMove(game, p.source.col, p.source.index, to),
    onDrop: (p, to) => {
      triggerHaptic('light');
      commit(applyMove(game, p.source.col, p.source.index, to), p.cards.map((c) => c.id));
    },
    onPickUp: () => setSelection(null),
    renderCard: (card, w, h) => (
      <PlayingCard
        card={card}
        width={w}
        height={h}
        compact={w < 44}
        cardBackColors={skin.cardBack}
        cardBackArt={skin.cardBackArt}
      />
    ),
  });

  const onCardPress = useCallback(
    (id: string) => {
      if (result) return;
      const loc = locate(game, id);
      if (!loc) return;
      const col = game.columns[loc.col];
      if (selection) {
        if (loc.col !== selection.col) {
          tryMove(selection, loc.col);
          return;
        }
        if (loc.index === selection.index) {
          // Tap the selected card again: send it to the best pile (like Solitaire).
          const to = autoTarget(game, selection);
          if (to >= 0) tryMove(selection, to);
          else setSelection(null);
          return;
        }
        if (isRunFrom(col, loc.index)) {
          setSelection(loc);
          triggerHaptic('light');
        } else {
          setSelection(null);
        }
        return;
      }
      if (isRunFrom(col, loc.index)) {
        setSelection(loc);
        triggerHaptic('light');
      } else {
        shakeCards([id]);
      }
    },
    [game, result, selection, shakeCards, triggerHaptic, tryMove]
  );

  const onColumnPress = useCallback(
    (c: number) => {
      if (result || !selection) return;
      if (c === selection.col) setSelection(null);
      else tryMove(selection, c);
    },
    [result, selection, tryMove]
  );

  const onStockPress = useCallback(() => {
    if (result || game.stock.length === 0) return;
    if (!canDeal(game)) {
      shakeCards([STOCK_ID]);
      return;
    }
    const ids = game.stock.slice(-COLUMN_COUNT).map((c) => c.id);
    triggerHaptic('medium');
    commit(dealRow(game), ids);
  }, [commit, game, result, shakeCards, triggerHaptic]);

  const deals = Math.ceil(game.stock.length / COLUMN_COUNT);
  const hasEmpty = game.columns.some((c) => c.length === 0);
  const suitOptions: { value: SuitCount; label: string }[] = [
    { value: 1, label: L('1 suit', 'نوع واحد') },
    { value: 2, label: L('2 suits', 'نوعان') },
    { value: 4, label: L('4 suits', '4 أنواع') },
  ];

  // "Watch a demo": a fixed deal whose first moves play by themselves.
  const buildDemo = useCallback((): DemoScript | null => {
    const deal = spiderDemoDeal();
    const plan = planSpiderDemo(deal);
    if (plan.length === 0) return null;
    const saved = { game: latestGame.current, selection, lastMoved };
    const name = (c: { rank: Parameters<typeof rankLabel>[0]; suit: keyof typeof SUIT_SYMBOLS }) =>
      `${rankLabel(c.rank)}${SUIT_SYMBOLS[c.suit]}`;

    let s = deal;
    const moveSteps = plan.map((m, i) => {
      const src = s.columns[m.from];
      const moving = src.slice(m.index);
      const dst = s.columns[m.to];
      const onto = dst[dst.length - 1];
      const reveals = m.index > 0 && src[m.index - 1].faceUp === false;
      const what = name(moving[0]);
      const where = onto ? name(onto) : '';
      s = applyMove(s, m.from, m.index, m.to);
      return {
        titleEn: i === 0 ? 'Drag a card' : `Move the ${what}`,
        titleAr: i === 0 ? 'اسحب ورقة' : `انقل ${what}`,
        textEn:
          `Put the ${what} on the ${where}, one rank higher.` +
          (moving.length > 1 ? ' A same-suit run moves as one.' : '') +
          (reveals ? ' This turns over a hidden card.' : ''),
        textAr:
          `ضع ${what} على ${where}، الأعلى منها برتبة واحدة.` +
          (moving.length > 1 ? ' المجموعة من نوع واحد تنتقل معاً.' : '') +
          (reveals ? ' وهكذا تنكشف ورقة مخفية.' : ''),
        focus: () => registry.union([...moving.map((c) => c.id), ...(onto ? [onto.id] : [])]),
        run: () => {
          const g = latestGame.current;
          if (!canMove(g, m.from, m.index, m.to)) return;
          triggerHaptic('light');
          commit(applyMove(g, m.from, m.index, m.to), g.columns[m.from].slice(m.index).map((c) => c.id));
        },
      };
    });

    const tops = deal.columns.map((c) => c[c.length - 1].id);
    return {
      setup: () => {
        setDemoActive(true);
        setGame(deal);
        setSelection(null);
        setLastMoved([]);
      },
      teardown: () => {
        setGame(saved.game);
        setSelection(saved.selection);
        setLastMoved(saved.lastMoved);
        setDemoActive(false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: 'Build runs from King down to Ace in one suit. Each full run leaves the table; clear all 8 to win.',
          textAr: 'رتّب مجموعات من الملك نزولاً إلى الآس من نوع واحد. كل مجموعة كاملة تُزال، وأزل الثماني لتفوز.',
          focus: () => registry.union(tops),
          readMs: 4200,
        },
        ...moveSteps,
        {
          titleEn: 'Out of moves?',
          titleAr: 'نفدت الحركات؟',
          textEn: 'Tap Deal or the stock to add one card to every column. Fill empty columns first.',
          textAr: 'اضغط وزّع أو الكومة لإضافة ورقة إلى كل عمود. املأ الأعمدة الفارغة أولاً.',
          focus: () => registry.rect('stock'),
        },
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'Keep runs in one suit when you can, and uncover hidden cards early. Good luck!',
          textAr: 'حافظ على المجموعات من نوع واحد قدر الإمكان، واكشف الأوراق المخفية مبكراً. بالتوفيق!',
        },
      ],
    };
  }, [commit, lastMoved, registry, selection, triggerHaptic]);

  return (
    <ArcadeShell
      game="spider"
      demo={buildDemo}
      roundKey={roundKey}
      onNewGame={() => newGame(suits)}
      result={result}
      hud={
        <>
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
          <HudChip skin={skin} icon="footsteps-outline" label={L('Moves', 'الحركات')} value={game.moves} />
          <HudChip skin={skin} icon="star" value={spiderScore(game)} />
          <HudChip
            skin={skin}
            icon="layers-outline"
            value={`${game.completed.length}/${RUNS_TO_WIN}`}
            highlight={game.completed.length > 0}
          />
        </>
      }
      controls={
        <View style={styles.controls}>
          <View style={styles.row}>
            {suitOptions.map((o) => (
              <ArcadeButton
                key={o.value}
                skin={skin}
                label={o.label}
                variant="secondary"
                active={suits === o.value}
                onPress={() => {
                  setSuits(o.value);
                  newGame(o.value);
                }}
              />
            ))}
          </View>
          <ArcadeButton
            skin={skin}
            icon="albums-outline"
            label={
              hasEmpty && deals > 0
                ? L('Fill empty columns to deal', 'املأ الأعمدة الفارغة للتوزيع')
                : `${L('Deal', 'وزّع')} (${deals})`
            }
            onPress={onStockPress}
            disabled={deals === 0 || !!result}
          />
        </View>
      }
    >
      {({ width, height, celebrate }) => (
        <SpiderBoard
          key={roundKey}
          game={game}
          width={width}
          height={height}
          skin={skin}
          selection={selection}
          lastMoved={lastMoved}
          shakeIds={shakeIds}
          shake={shake}
          completeLabel={L('Suit complete!', 'اكتملت مجموعة!')}
          celebrate={celebrate}
          onCardPress={onCardPress}
          onColumnPress={onColumnPress}
          onStockPress={onStockPress}
          drag={drag}
          registry={registry}
        />
      )}
    </ArcadeShell>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  emptyCol: { borderWidth: 1.5, borderStyle: 'dashed' },
  dropLayer: { zIndex: 800 },
  stockBadge: {
    position: 'absolute',
    top: -6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    zIndex: 5,
    ...SHADOWS.soft,
  },
  stockBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  controls: { gap: 8 },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});
