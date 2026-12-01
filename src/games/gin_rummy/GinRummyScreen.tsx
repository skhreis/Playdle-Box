import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArcadeButton,
  ArcadeResult,
  ArcadeShell,
  HudChip,
  useGameTimer,
} from '../../components/ArcadeShell';
import {
  CardDrag,
  DragArena,
  DropZone,
  PRESS_NOW,
  useCardDrag,
  ViewHandle,
  ViewRef,
} from '../../components/CardDrag';
import { DemoScript, DemoStep, useViewRegistry, ViewRegistry } from '../../components/GameDemo';
import { formatTime } from '../../components/GameHeader';
import {
  CardData,
  isRedSuit,
  PlayingCard,
  rankLabel,
  SUIT_SYMBOLS,
} from '../../components/PlayingCard';
import { usePlayer } from '../../context/PlayerContext';
import type { ArcadeSkin } from '../../data/extraSkins';
import { useArcadeSkin } from '../../hooks/useArcadeSkin';
import { useGameSetting } from '../../hooks/useGameSetting';
import { useLocalText } from '../../hooks/useLocalText';
import { RADIUS, SHADOWS } from '../../theme';
import {
  aiDiscard,
  aiDraw,
  Arrangement,
  bestArrangement,
  canKnockWith,
  createGinMatch,
  deadwoodAfterDiscard,
  Difficulty,
  discardCard,
  drawFromDiscard,
  drawFromStock,
  GinState,
  knock,
  Meld,
  nextHand,
  sortCards,
} from './engine';
import { applyDemoMove, cardName, deadwoodOf, demoAiTurn, ginDemoDeal, planGinDemo } from './demo';
import { SlideCard } from './SlideCard';

type LFn = (en: string, ar: string) => string;

const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];
type SortBy = 'rank' | 'suit';

/** Where a dragged card was picked up. */
type DragSource = { kind: 'stock' } | { kind: 'discard' } | { kind: 'hand'; id: string };
/** Where a dragged card can be dropped (x/y: landing spot on the board). */
type DragTarget =
  | { kind: 'draw'; from: 'stock' | 'discard'; x: number; y: number }
  | { kind: 'discard' }
  | { kind: 'slot'; index: number; order: string[] };
type GinDrag = CardDrag<DragSource, DragTarget>;

/** The face-down card carried off the stock (its face stays hidden while dragging). */
const STOCK_DRAG_ID = 'stock-drag';
const STOCK_DRAG_CARD: CardData = { id: STOCK_DRAG_ID, suit: 'spades', rank: 1, faceUp: false };
const DISCARD_TARGET: DragTarget = { kind: 'discard' };

/** Manual hand order (from drag-reordering), valid only for the hand it was made in. */
interface ManualOrder {
  hand: number;
  ids: string[];
}
/** A card drawn by dragging the stock: it springs into the hand from where it was dropped. */
interface DropFrom {
  hand: number;
  id: string;
  x: number;
  y: number;
}

export default function GinRummyScreen() {
  const skin = useArcadeSkin('gin_rummy');
  const L = useLocalText();
  const { triggerHaptic } = usePlayer();
  const [game, setGame] = useState<GinState>(() => createGinMatch(100));
  const [difficulty, setDifficulty] = useGameSetting<Difficulty>('gin_rummy.difficulty', 'medium', DIFFICULTIES);
  const [selected, setSelected] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortBy>('rank');
  const [manual, setManual] = useState<ManualOrder | null>(null);
  const [dropFrom, setDropFrom] = useState<DropFrom | null>(null);
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [demoActive, setDemoActive] = useState(false);
  const seconds = useGameTimer(result === null && !demoActive, roundKey);
  const secondsRef = useRef(0);
  const registry = useViewRegistry();
  const latestGame = useRef(game);
  useEffect(() => {
    secondsRef.current = seconds;
  }, [seconds]);
  useEffect(() => {
    latestGame.current = game;
  }, [game]);

  const newGame = () => {
    setGame(createGinMatch(100));
    setSelected(null);
    setManual(null);
    setDropFrom(null);
    setResult(null);
    setRoundKey((k) => k + 1);
  };

  // AI turn and end of match on timers
  useEffect(() => {
    if (result) return;
    // During a demo the AI plays on a fixed random stream, so the scripted opening stays legal.
    if (game.current === 1 && game.phase === 'draw') {
      const id = setTimeout(() => setGame(demoActive ? demoAiTurn(game, difficulty) : aiDraw(game, difficulty)), 750);
      return () => clearTimeout(id);
    }
    if (game.current === 1 && game.phase === 'discard') {
      const id = setTimeout(() => setGame(demoActive ? demoAiTurn(game, difficulty) : aiDiscard(game, difficulty)), 800);
      return () => clearTimeout(id);
    }
    if (game.phase === 'match_end') {
      const id = setTimeout(() => {
        const won = game.scores[0] > game.scores[1];
        setResult({
          outcome: won ? 'win' : 'loss',
          title: won ? L('Match won!', 'فزت بالمباراة!') : L('Match lost', 'خسرت المباراة'),
          subtitle: L(`First to ${game.target}`, `الأول إلى ${game.target}`),
          timeSec: secondsRef.current,
          score: game.scores[0],
          stats: [
            { label: L('You', 'أنت'), value: String(game.scores[0]) },
            { label: L('Opponent', 'الخصم'), value: String(game.scores[1]) },
            { label: L('Hands', 'الأيدي'), value: String(game.hand) },
          ],
        });
      }, 2200);
      return () => clearTimeout(id);
    }
  }, [demoActive, difficulty, game, result, L]);

  const myDiscardTurn = game.phase === 'discard' && game.current === 0;
  const selectedId = myDiscardTurn ? selected : null;
  const { knockLegal, knockIsGin } = useMemo(() => {
    if (selectedId === null || !canKnockWith(game, selectedId)) {
      return { knockLegal: false, knockIsGin: false };
    }
    return { knockLegal: true, knockIsGin: deadwoodAfterDiscard(game.hands[0], selectedId) === 0 };
  }, [game, selectedId]);

  const onStock = useCallback(() => {
    triggerHaptic('light');
    setGame((g) => drawFromStock(g, 0));
  }, [triggerHaptic]);

  const onDiscardPile = useCallback(() => {
    triggerHaptic('light');
    setGame((g) => drawFromDiscard(g, 0));
  }, [triggerHaptic]);

  const onCard = useCallback(
    (id: string) => {
      if (game.phase !== 'discard' || game.current !== 0) return;
      if (id === game.takenFromDiscard) {
        triggerHaptic('error');
        return;
      }
      if (selected === id) {
        triggerHaptic('medium');
        setSelected(null);
        setGame(discardCard(game, 0, id));
      } else {
        triggerHaptic('light');
        setSelected(id);
      }
    },
    [game, selected, triggerHaptic]
  );

  const onKnock = () => {
    if (!selectedId || !knockLegal) return;
    triggerHaptic('success');
    setSelected(null);
    setGame(knock(game, 0, selectedId));
  };

  const onNextHand = useCallback(() => {
    triggerHaptic('light');
    setSelected(null);
    setGame((g) => nextHand(g));
  }, [triggerHaptic]);

  const manualIds = manual && manual.hand === game.hand ? manual.ids : null;
  const drawFrom = dropFrom && dropFrom.hand === game.hand ? dropFrom : null;
  const myDrawTurn = game.phase === 'draw' && game.current === 0;

  const setSort = (by: SortBy) => {
    setSortBy(by);
    setManual(null);
  };

  // Solitaire-style dragging: stock/discard top into the hand, hand cards onto
  // the discard pile, and hand cards sideways to reorder them.
  const drag = useCardDrag<DragSource, DragTarget>({
    enabled: !result && (myDrawTurn || myDiscardTurn),
    canDrop: (p, t) => {
      const src = p.source;
      if (t.kind === 'draw') return myDrawTurn && src.kind === t.from;
      if (src.kind !== 'hand') return false;
      if (t.kind === 'discard') return myDiscardTurn && src.id !== game.takenFromDiscard;
      const at = t.order.indexOf(src.id);
      return at >= 0 && at !== t.index;
    },
    onDrop: (p, t) => {
      const src = p.source;
      if (t.kind === 'draw') {
        if (t.from === 'stock') {
          const top = game.stock[0];
          if (top) setDropFrom({ hand: game.hand, id: top.id, x: t.x, y: t.y });
          onStock();
        } else {
          onDiscardPile();
        }
        return;
      }
      if (src.kind !== 'hand') return;
      if (t.kind === 'discard') {
        triggerHaptic('medium');
        setSelected(null);
        setGame(discardCard(game, 0, src.id));
        return;
      }
      triggerHaptic('light');
      const ids = t.order.filter((id) => id !== src.id);
      ids.splice(t.index, 0, src.id);
      setManual({ hand: game.hand, ids });
    },
    onPickUp: (p) => {
      if (p.source.kind === 'hand') setSelected(null);
    },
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

  const diffLabels: Record<Difficulty, string> = {
    easy: L('Easy', 'سهل'),
    medium: L('Medium', 'متوسط'),
    hard: L('Hard', 'صعب'),
  };

  // "Watch a demo": a fixed deal against the AI (at your difficulty, with a
  // fixed random stream) where your first two turns play by themselves.
  const buildDemo = useCallback((): DemoScript | null => {
    const deal = ginDemoDeal();
    const plan = planGinDemo(difficulty);
    if (plan.length === 0) return null;
    const saved = { game: latestGame.current, selected, manual, dropFrom, result };

    const moveSteps = plan.map(({ before, move }): DemoStep => {
      const waitFor = () => {
        const g = latestGame.current;
        return g.current === 0 && g.phase === before.phase;
      };
      const run = () => {
        if (!applyDemoMove(latestGame.current, move)) return;
        if (move.kind === 'draw') {
          if (move.from === 'stock') onStock();
          else onDiscardPile();
          return;
        }
        // As dropping the card on the pile does.
        triggerHaptic('medium');
        setSelected(null);
        setGame((g) => discardCard(g, 0, move.cardId));
      };
      const after = applyDemoMove(before, move)!;
      if (move.kind === 'draw') {
        const top = before.discard[before.discard.length - 1];
        const topName = cardName(top);
        if (move.from === 'discard') {
          const meld = bestArrangement(after.hands[0]).melds.find((m) => m.cards.some((c) => c.id === top.id));
          const mates = (meld?.cards ?? []).filter((c) => c.id !== top.id);
          const names = mates.map(cardName).join(' ');
          const isSet = meld?.kind === 'set';
          return {
            titleEn: 'Take the discard',
            titleAr: 'خذ من المرمى',
            textEn: `Start each turn by drawing. The ${topName} makes a ${isSet ? 'set' : 'run'} with your ${names}, so take it from the discard pile.`,
            textAr: `ابدأ كل دور بالسحب. ورقة ${topName} تكمل ${isSet ? 'مجموعة' : 'سلسلة'} مع ${names}، فخذها من المرمى.`,
            waitFor,
            focus: () => registry.union(['gin-discard', ...mates.map((c) => c.id)]),
            run,
          };
        }
        return {
          titleEn: 'Or draw from the stock',
          titleAr: 'أو اسحب من الكومة',
          textEn: `The ${topName} doesn’t help your hand, so draw an unknown card from the stock instead.`,
          textAr: `ورقة ${topName} لا تفيد يدك، فاسحب ورقة مجهولة من الكومة بدلاً منها.`,
          waitFor,
          focus: () => registry.union(['gin-stock', 'gin-discard']),
          run,
        };
      }
      const card = before.hands[0].find((c) => c.id === move.cardId)!;
      const name = cardName(card);
      const dw = deadwoodOf(after.hands[0]);
      return {
        titleEn: 'Throw deadwood',
        titleAr: 'ارمِ ورقة حرة',
        textEn: `End the turn by discarding. The ${name} fits no meld and high cards cost the most, so throw it. Deadwood is now ${dw}.`,
        textAr: `أنهِ الدور بالرمي. ورقة ${name} لا تدخل في أي تشكيلة والأوراق العالية تكلّف أكثر، فارمِها. أوراقك الحرة الآن ${dw}.`,
        waitFor,
        focus: () => registry.union([card.id, 'gin-discard']),
        run,
      };
    });

    return {
      setup: () => {
        setDemoActive(true);
        setGame(deal);
        setSelected(null);
        setManual(null);
        setDropFrom(null);
        setResult(null);
      },
      teardown: () => {
        setGame(saved.game);
        setSelected(saved.selected);
        setManual(saved.manual);
        setDropFrom(saved.dropFrom);
        setResult(saved.result);
        setDemoActive(false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: 'Group your cards into sets (one rank) and runs (one suit in order). Leftover cards are deadwood: get it low, then knock.',
          textAr: 'اجمع أوراقك في مجموعات من رقم واحد أو سلاسل متتالية من نوع واحد. الأوراق الباقية حرة: قلّلها ثم اطرق.',
          focus: () => registry.union(deal.hands[0].map((c) => c.id)),
          readMs: 4200,
        },
        ...moveSteps,
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'When your deadwood is 10 or less, select a card to throw and tap Knock. Zero deadwood is Gin, worth a 25-point bonus!',
          textAr: 'حين تصبح أوراقك الحرة 10 أو أقل، اختر ورقة للرمي واضغط اطرق. وصفر يعني جِن ومكافأة 25 نقطة!',
          focus: () => registry.rect('gin-knock'),
        },
      ],
    };
  }, [difficulty, dropFrom, manual, onDiscardPile, onStock, registry, result, selected, triggerHaptic]);

  return (
    <ArcadeShell
      game="gin_rummy"
      demo={buildDemo}
      roundKey={roundKey}
      onNewGame={newGame}
      result={result}
      hud={
        <>
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
          <HudChip skin={skin} icon="person" label={L('You', 'أنت')} value={game.scores[0]} highlight />
          <HudChip skin={skin} icon="hardware-chip-outline" label={L('AI', 'الخصم')} value={game.scores[1]} />
          <HudChip skin={skin} icon="flag-outline" value={`${L('To', 'إلى')} ${game.target}`} />
        </>
      }
      controls={
        <View style={styles.controls}>
          <View ref={registry.tag('gin-knock')} collapsable={false}>
            <ArcadeButton
              skin={skin}
              label={knockIsGin ? L('Gin!', 'جِن!') : L('Knock', 'اطرق')}
              icon="hand-left-outline"
              disabled={!knockLegal}
              onPress={onKnock}
            />
          </View>
          <View style={styles.controlRow}>
            <ArcadeButton
              skin={skin}
              label={L('By rank', 'حسب الرقم')}
              icon="swap-vertical"
              variant="secondary"
              active={sortBy === 'rank' && !manualIds}
              onPress={() => setSort('rank')}
            />
            <ArcadeButton
              skin={skin}
              label={L('By suit', 'حسب النوع')}
              icon="albums-outline"
              variant="secondary"
              active={sortBy === 'suit' && !manualIds}
              onPress={() => setSort('suit')}
            />
          </View>
          <View style={styles.controlRow}>
            {DIFFICULTIES.map((d) => (
              <ArcadeButton
                key={d}
                skin={skin}
                label={diffLabels[d]}
                variant="secondary"
                active={difficulty === d}
                onPress={() => {
                  if (d === difficulty) return;
                  setDifficulty(d);
                  newGame();
                }}
              />
            ))}
          </View>
        </View>
      }
    >
      {({ width, height, celebrate }) => (
        <GinBoard
          registry={registry}
          game={game}
          selected={selectedId}
          sortBy={sortBy}
          manualIds={manualIds}
          drawFrom={drawFrom}
          drag={drag}
          width={width}
          height={height}
          skin={skin}
          L={L}
          celebrate={celebrate}
          onStock={onStock}
          onDiscardPile={onDiscardPile}
          onCard={onCard}
          onNextHand={onNextHand}
        />
      )}
    </ArcadeShell>
  );
}

/* ---------------------------------- Board ---------------------------------- */

interface BoardProps {
  /** Finds cards and piles for demo spotlights. */
  registry: ViewRegistry;
  game: GinState;
  selected: string | null;
  sortBy: SortBy;
  /** Drag-made hand order, overriding the sort until a sort button is pressed. */
  manualIds: string[] | null;
  /** The stock card just drawn by dragging, and where it was dropped. */
  drawFrom: DropFrom | null;
  drag: GinDrag;
  width: number;
  height: number;
  skin: ArcadeSkin;
  L: LFn;
  celebrate: (label: string, color?: string) => void;
  onStock: () => void;
  onDiscardPile: () => void;
  onCard: (id: string) => void;
  onNextHand: () => void;
}

function orderMelds(melds: Meld[], by: SortBy): CardData[][] {
  // Runs come out in rank order, sets in suit order
  const groups = melds.map((m) => sortCards(m.cards, 'suit'));
  const SUIT_RANK = { spades: 0, hearts: 1, clubs: 2, diamonds: 3 } as const;
  return groups.sort((a, b) => {
    if (by === 'suit' && a[0].suit !== b[0].suit) return SUIT_RANK[a[0].suit] - SUIT_RANK[b[0].suit];
    return a[0].rank - b[0].rank;
  });
}

/** Evenly spaced hand positions (manual order: no group gaps). */
function linearSpacing(n: number, width: number, cardW: number) {
  const step = n > 1 ? Math.min(cardW * 0.72, (width - 4 - cardW) / (n - 1)) : 0;
  const x0 = (width - (cardW + step * Math.max(0, n - 1))) / 2;
  return { x0, step };
}

interface HandLayout {
  arrangement: Arrangement;
  order: CardData[];
  xs: number[];
  bars: { x: number; w: number }[];
}

/**
 * Where every card of my hand sits: melds grouped first (sorted), or in the
 * player's own drag order, with green bars under the melds.
 */
function layoutHand(
  hand: CardData[],
  sortBy: SortBy,
  manualIds: string[] | null,
  width: number,
  cardW: number
): HandLayout {
  const arrangement = bestArrangement(hand);
  const n = hand.length;
  const order: CardData[] = [];
  const xs: number[] = [];
  const bars: { x: number; w: number }[] = [];

  if (manualIds) {
    const byId = new Map(hand.map((c) => [c.id, c]));
    const placed = new Set<string>();
    manualIds.forEach((id) => {
      const c = byId.get(id);
      if (c) {
        order.push(c);
        placed.add(id);
      }
    });
    // Newly drawn cards go to the right end
    hand.forEach((c) => {
      if (!placed.has(c.id)) order.push(c);
    });
    const { x0, step } = linearSpacing(n, width, cardW);
    order.forEach((_, i) => xs.push(x0 + i * step));
    // Bars under neighbouring cards of the same meld
    const meldOf = new Map<string, number>();
    arrangement.melds.forEach((m, mi) => m.cards.forEach((c) => meldOf.set(c.id, mi)));
    let i = 0;
    while (i < order.length) {
      const m = meldOf.get(order[i].id);
      let j = i + 1;
      while (m !== undefined && j < order.length && meldOf.get(order[j].id) === m) j++;
      if (m !== undefined && j - i >= 2) bars.push({ x: xs[i], w: xs[j - 1] + cardW - xs[i] });
      i = j;
    }
    return { arrangement, order, xs, bars };
  }

  const melded = orderMelds(arrangement.melds, sortBy).map((cards) => ({ meld: true, cards }));
  const dead = sortCards(arrangement.deadwood, sortBy);
  const groups = dead.length ? [...melded, { meld: false, cards: dead }] : melded;
  const groupGap = Math.max(8, Math.round(cardW * 0.16));
  const gaps = Math.max(0, groups.length - 1) * groupGap;
  const step = n > 1 ? Math.min(cardW * 0.72, (width - 4 - cardW - gaps) / (n - 1)) : 0;
  const totalW = cardW + step * Math.max(0, n - 1) + gaps;
  let hx = (width - totalW) / 2 - step;
  groups.forEach((g, gi) => {
    if (gi > 0) hx += groupGap;
    const startX = hx + step;
    g.cards.forEach((c) => {
      hx += step;
      order.push(c);
      xs.push(hx);
    });
    if (g.meld) bars.push({ x: startX, w: hx + cardW - startX });
  });
  return { arrangement, order, xs, bars };
}

const GinBoard = React.memo(function GinBoard({
  registry,
  game,
  selected,
  sortBy,
  manualIds,
  drawFrom,
  drag,
  width,
  height,
  skin,
  L,
  celebrate,
  onStock,
  onDiscardPile,
  onCard,
  onNextHand,
}: BoardProps) {
  const hand = game.hands[0];

  const summary = game.summary;
  useEffect(() => {
    if (!summary || summary.winner !== 0) return;
    if (summary.gin) celebrate(L('Gin!', 'جِن!'));
    else if (summary.undercut) celebrate(L('Undercut!', 'ضربة مضادة!'));
    else celebrate(L('Hand won', 'ربحت اليد'));
  }, [summary, celebrate, L]);

  /* ------------------------------ Geometry ------------------------------ */
  const oppW = Math.max(22, Math.min(46, Math.floor((height * 0.15) / 1.42)));
  const oppH = Math.round(oppW * 1.42);
  const cardW = Math.max(32, Math.min(72, Math.floor(width / 5.6), Math.floor((height * 0.27) / 1.42)));
  const cardH = Math.round(cardW * 1.42);
  const handY = height - cardH - 2;
  const infoH = 26;
  const infoY = handY - infoH - 14;
  const midTop = oppH + 10;
  const midH = Math.max(30, infoY - 6 - midTop);
  const pw = Math.max(28, Math.min(cardW, Math.floor(midH / 1.42)));
  const ph = Math.round(pw * 1.42);
  const cx = width / 2;
  const pileY = midTop + (midH - ph) / 2;
  const stockX = cx - pw - 12;
  const discardX = cx + 12;

  const deal = `${game.hand}`;
  const cards: React.ReactNode[] = [];

  const myDraw = game.phase === 'draw' && game.current === 0;
  const myTurnDiscard = game.phase === 'discard' && game.current === 0;
  const myTurn = myDraw || myTurnDiscard;
  const discardTop = game.discard.length > 0 ? game.discard[game.discard.length - 1] : null;

  // My hand, melds grouped first (or in my own drag order)
  const layout = useMemo(
    () => layoutHand(hand, sortBy, manualIds, width, cardW),
    [hand, sortBy, manualIds, width, cardW]
  );
  const { arrangement } = layout;

  /* ------------------------------ Dragging ------------------------------ */
  const stockRef = useRef<ViewHandle | null>(null);
  const discardHitRef = useRef<ViewHandle | null>(null);

  // Taking the discard top: it lands exactly where it will sit in the hand.
  const discardLandX = useMemo(() => {
    if (!myDraw || !discardTop) return (width - cardW) / 2;
    const next = layoutHand([...hand, discardTop], sortBy, manualIds, width, cardW);
    const at = next.order.findIndex((c) => c.id === discardTop.id);
    return at >= 0 ? next.xs[at] : (width - cardW) / 2;
  }, [myDraw, discardTop, hand, sortBy, manualIds, width, cardW]);
  // The stock card is unknown, so it lands mid-hand and then slides to its slot.
  const stockLandX = (width - cardW) / 2;

  const drawStockTarget = useMemo<DragTarget>(
    () => ({ kind: 'draw', from: 'stock', x: stockLandX, y: handY }),
    [stockLandX, handY]
  );
  const drawDiscardTarget = useMemo<DragTarget>(
    () => ({ kind: 'draw', from: 'discard', x: discardLandX, y: handY }),
    [discardLandX, handY]
  );
  const handOrder = useMemo(() => layout.order.map((c) => c.id), [layout]);
  const slotTargets = useMemo<DragTarget[]>(
    () => handOrder.map((_, index) => ({ kind: 'slot', index, order: handOrder })),
    [handOrder]
  );
  const slots = linearSpacing(hand.length, width, cardW);

  const onStockPressIn = () => {
    if (!myDraw || game.stock.length === 0) return;
    drag.arm({ source: { kind: 'stock' }, cards: [STOCK_DRAG_CARD] }, stockRef);
  };
  const onDiscardPressIn = () => {
    if (!myDraw || !discardTop) return;
    drag.arm({ source: { kind: 'discard' }, cards: [discardTop] }, discardHitRef);
  };
  const onHandPressIn = useCallback(
    (id: string, view: ViewRef) => {
      const card = hand.find((c) => c.id === id);
      if (!card) return;
      drag.arm({ source: { kind: 'hand', id }, cards: [card] }, view);
    },
    [drag, hand]
  );

  let z = 10;
  layout.order.forEach((c, i) => {
    const isSel = selected === c.id;
    const fromDrop = drawFrom && drawFrom.id === c.id ? drawFrom : null;
    cards.push(
      <SlideCard
        key={`${deal}-${c.id}`}
        card={c}
        x={layout.xs[i]}
        y={handY - (isSel ? 12 : 0)}
        w={cardW}
        h={cardH}
        fromX={fromDrop ? fromDrop.x : stockX}
        fromY={fromDrop ? fromDrop.y : pileY}
        z={z++}
        selected={isSel}
        disabled={myTurnDiscard && c.id === game.takenFromDiscard}
        showIndexSuit
        ringColor={skin.accent}
        marker={game.drawn === c.id && game.current === 0 && game.phase === 'discard' ? skin.accent : undefined}
        cardBack={skin.cardBack}
        cardBackArt={skin.cardBackArt}
        onPress={myTurnDiscard ? onCard : undefined}
        onPressIn={myTurn ? onHandPressIn : undefined}
        hidden={drag.draggingIds.has(c.id)}
        register={registry.tag(c.id)}
        snap={drag.landedIds.has(c.id)}
      />
    );
  });
  const meldBars = layout.bars;

  // Opponent hand (face down, revealed after the hand ends)
  const opp = game.hands[1];
  const revealed = game.phase === 'round_end' || game.phase === 'match_end';
  const oppStep = opp.length > 1 ? Math.min(oppW * 0.55, (width * 0.8 - oppW) / (opp.length - 1)) : 0;
  const oppX0 = (width - (oppW + oppStep * (opp.length - 1))) / 2;
  opp.forEach((c, i) => {
    cards.push(
      <SlideCard
        key={`${deal}-${c.id}`}
        card={c}
        x={oppX0 + i * oppStep}
        y={2}
        w={oppW}
        h={oppH}
        fromX={stockX}
        fromY={pileY}
        z={z++}
        faceDown={!revealed}
        ringColor={skin.accent}
        cardBack={skin.cardBack}
        cardBackArt={skin.cardBackArt}
      />
    );
  });

  // Top of the discard pile
  game.discard.slice(-2).forEach((c, i, arr) => {
    const isTop = i === arr.length - 1;
    cards.push(
      <SlideCard
        key={`${deal}-${c.id}`}
        card={c}
        x={discardX}
        y={pileY}
        w={pw}
        h={ph}
        fromX={stockX}
        fromY={pileY}
        z={isTop ? 6 : 5}
        ringColor={skin.accent}
        cardBack={skin.cardBack}
        cardBackArt={skin.cardBackArt}
        hidden={drag.draggingIds.has(c.id)}
        register={registry.tag(c.id)}
        snap={drag.landedIds.has(c.id)}
      />
    );
  });

  const dw = arrangement.deadwoodValue;
  // While the stock's top card is carried, show what is left underneath
  const stockShown = game.stock.length - (drag.draggingIds.has(STOCK_DRAG_ID) ? 1 : 0);

  let status: string;
  if (game.phase === 'draw') {
    status =
      game.current === 0
        ? L('Draw from the stock or the discard pile', 'اسحب من الكومة أو من المرمى')
        : L('Opponent is drawing…', 'الخصم يسحب…');
  } else if (game.phase === 'discard') {
    status =
      game.current === 0
        ? selected
          ? L('Tap again to discard, or Knock', 'اضغط مجدداً للرمي أو اطرق')
          : L('Pick a card to discard', 'اختر ورقة لترميها')
        : L('Opponent is discarding…', 'الخصم يرمي…');
  } else {
    status = L('Hand over', 'انتهت اليد');
  }

  return (
    <DragArena drag={drag} style={{ width, height }}>
      {/* Table felt behind the piles */}
      <View
        style={[
          styles.felt,
          {
            left: 6,
            right: 6,
            top: midTop - 4,
            height: midH + 8,
            backgroundColor: skin.surfaceAlt,
            borderColor: skin.border,
          },
        ]}
      />

      {/* Where the stock sits, for demo spotlights */}
      <View
        ref={registry.tag('gin-stock')}
        collapsable={false}
        pointerEvents="none"
        style={[styles.pile, { left: stockX, top: pileY, width: pw, height: ph }]}
      />

      {/* Stock (tap or drag its top card into the hand) */}
      <Pressable
        ref={stockRef}
        onPress={onStock}
        onPressIn={onStockPressIn}
        disabled={!myDraw}
        {...PRESS_NOW}
        style={[styles.pile, { left: stockX, top: pileY, width: pw, height: ph }]}
      >
        {stockShown > 0 ? (
          <PlayingCard
            card={{ id: 'stock', suit: 'spades', rank: 1, faceUp: false }}
            width={pw}
            height={ph}
            highlighted={myDraw}
            cardBackColors={skin.cardBack}
            cardBackArt={skin.cardBackArt}
          />
        ) : (
          <View style={[styles.emptySlot, { borderColor: skin.border, width: pw, height: ph }]} />
        )}
        <View style={[styles.countPill, { backgroundColor: skin.accent }]}>
          <Text style={styles.countText}>{game.stock.length}</Text>
        </View>
      </Pressable>

      {/* Discard slot (tap to take the top card) */}
      <View
        ref={registry.tag('gin-discard')}
        collapsable={false}
        style={[
          styles.emptySlot,
          styles.pile,
          { left: discardX, top: pileY, width: pw, height: ph, borderColor: skin.border },
        ]}
      />
      <Text
        style={[styles.pileLabel, { left: stockX, top: pileY + ph + 2, width: pw, color: skin.textMuted }]}
        numberOfLines={1}
      >
        {L('Stock', 'الكومة')}
      </Text>
      <Text
        style={[styles.pileLabel, { left: discardX, top: pileY + ph + 2, width: pw, color: skin.textMuted }]}
        numberOfLines={1}
      >
        {L('Discard', 'المرمى')}
      </Text>

      {/* Meld bars under the hand groups */}
      {meldBars.map((b, i) => (
        <View
          key={i}
          style={[
            styles.meldBar,
            { left: b.x, top: handY - 7, width: b.w, backgroundColor: skin.success },
          ]}
        />
      ))}

      {/* Info row: live deadwood + status */}
      <View style={[styles.infoRow, { top: infoY, height: infoH }]}>
        <View
          style={[
            styles.dwChip,
            { backgroundColor: dw <= 10 ? skin.success : skin.surface, borderColor: skin.border },
          ]}
        >
          <Text style={[styles.dwText, { color: dw <= 10 ? '#FFFFFF' : skin.text }]}>
            {L(`Deadwood ${dw}`, `الأوراق الحرة ${dw}`)}
          </Text>
        </View>
        <Text numberOfLines={1} style={[styles.status, { color: skin.text }]}>
          {status}
        </Text>
      </View>

      {cards}

      {/* Discard tap target above the top card */}
      {myDraw && discardTop && (
        <Pressable
          ref={discardHitRef}
          onPress={onDiscardPile}
          onPressIn={onDiscardPressIn}
          {...PRESS_NOW}
          style={[
            styles.pile,
            styles.discardHit,
            { left: discardX, top: pileY, width: pw, height: ph, borderColor: skin.accent },
          ]}
        />
      )}

      {/* Drop zones (box-none: taps still reach the cards) */}
      {myTurnDiscard && (
        <DropZone
          drag={drag}
          id="discard"
          target={DISCARD_TARGET}
          land={{ x: 0, y: 0 }}
          highlightColor={skin.accent}
          style={[styles.pile, styles.dropLayer, { left: discardX, top: pileY, width: pw, height: ph }]}
        />
      )}
      {myDraw && (
        <>
          <DropZone
            drag={drag}
            id="draw-stock"
            target={drawStockTarget}
            land={{ x: stockLandX, y: handY - infoY }}
            highlightColor={skin.accent}
            style={[styles.pile, styles.dropLayer, { left: 0, top: infoY, width, height: height - infoY }]}
          />
          <DropZone
            drag={drag}
            id="draw-discard"
            target={drawDiscardTarget}
            land={{ x: discardLandX, y: handY - infoY }}
            highlightColor={skin.accent}
            style={[styles.pile, styles.dropLayer, { left: 0, top: infoY, width, height: height - infoY }]}
          />
        </>
      )}
      {myTurn &&
        slotTargets.map((t, i) => (
          <DropZone
            key={`slot${i}`}
            drag={drag}
            id={`slot${i}`}
            target={t}
            land={{ x: 0, y: 0 }}
            highlightColor={skin.accent}
            style={[
              styles.pile,
              styles.dropLayer,
              { left: slots.x0 + i * slots.step, top: handY, width: cardW, height: cardH },
            ]}
          />
        ))}

      {summary && revealed && (
        <HandSummary
          game={game}
          skin={skin}
          L={L}
          width={width}
          height={height}
          onNext={onNextHand}
        />
      )}
    </DragArena>
  );
});

/* ---------------------------------- Summary ---------------------------------- */

function CardChips({ cards, skin }: { cards: CardData[]; skin: ArcadeSkin }) {
  return (
    <>
      {cards.map((c) => (
        <Text
          key={c.id}
          style={[
            styles.chipCard,
            { color: isRedSuit(c.suit) ? '#E11D48' : '#0F172A', borderColor: skin.border },
          ]}
        >
          {rankLabel(c.rank)}
          {SUIT_SYMBOLS[c.suit]}
        </Text>
      ))}
    </>
  );
}

function HandLine({
  title,
  melds,
  deadwood,
  value,
  skin,
  L,
}: {
  title: string;
  melds: Meld[];
  deadwood: CardData[];
  value: number;
  skin: ArcadeSkin;
  L: LFn;
}) {
  return (
    <View style={styles.handLine}>
      <Text style={[styles.lineTitle, { color: skin.text }]}>
        {title} · {L(`deadwood ${value}`, `حرة ${value}`)}
      </Text>
      <View style={styles.chipRow}>
        {melds.map((m, i) => (
          <View key={i} style={[styles.meldGroup, { borderColor: skin.success }]}>
            <CardChips cards={m.kind === 'run' ? sortCards(m.cards, 'suit') : m.cards} skin={skin} />
          </View>
        ))}
        {deadwood.length > 0 && (
          <View style={[styles.meldGroup, { borderColor: skin.danger, borderStyle: 'dashed' }]}>
            <CardChips cards={sortCards(deadwood, 'rank')} skin={skin} />
          </View>
        )}
      </View>
    </View>
  );
}

function HandSummary({
  game,
  skin,
  L,
  width,
  height,
  onNext,
}: {
  game: GinState;
  skin: ArcadeSkin;
  L: LFn;
  width: number;
  height: number;
  onNext: () => void;
}) {
  const s = game.summary!;
  const name = (p: 0 | 1) => (p === 0 ? L('You', 'أنت') : L('Opponent', 'الخصم'));
  let title: string;
  if (s.knocker === null) title = L('Stock ran out: no score', 'نفدت الكومة: بلا نقاط');
  else if (s.gin) title = L(`${name(s.knocker)}: Gin!`, `${name(s.knocker)}: جِن!`);
  else if (s.undercut) title = L(`Undercut by ${name(s.winner!)}!`, `ضربة مضادة من ${name(s.winner!)}!`);
  else title = L(`${name(s.knocker)} knocked`, `${name(s.knocker)} طرق`);

  const knockerTitle = s.knocker === null ? name(0) : name(s.knocker);
  const defenderTitle = s.knocker === null ? name(1) : name(s.knocker === 0 ? 1 : 0);

  return (
    <View style={[styles.overlay, { width, height }]}>
      <View
        style={[
          styles.panel,
          { width: Math.min(width - 8, 440), maxHeight: height - 8, backgroundColor: skin.surface, borderColor: skin.border },
        ]}
      >
        <ScrollView contentContainerStyle={styles.panelContent} showsVerticalScrollIndicator={false}>
          <Text style={[styles.panelTitle, { color: skin.text }]}>{title}</Text>
          {s.winner !== null && (
            <Text style={[styles.points, { color: s.winner === 0 ? skin.success : skin.danger }]}>
              {L(`${name(s.winner)} +${s.points}`, `${name(s.winner)} +${s.points}`)}
              {s.gin ? L('  (incl. 25 gin bonus)', '  (مع مكافأة 25)') : ''}
              {s.undercut ? L('  (incl. 25 undercut bonus)', '  (مع مكافأة 25)') : ''}
            </Text>
          )}
          <HandLine
            title={knockerTitle}
            melds={s.knockerMelds}
            deadwood={s.knockerDeadwood}
            value={s.knockerValue}
            skin={skin}
            L={L}
          />
          <HandLine
            title={defenderTitle}
            melds={s.defenderMelds}
            deadwood={s.defenderDeadwood}
            value={s.defenderValue}
            skin={skin}
            L={L}
          />
          {s.layoffs.length > 0 && (
            <View style={styles.handLine}>
              <Text style={[styles.lineTitle, { color: skin.textMuted }]}>{L('Laid off', 'أُلحقت')}</Text>
              <View style={styles.chipRow}>
                <CardChips cards={s.layoffs} skin={skin} />
              </View>
            </View>
          )}
          <Text style={[styles.totals, { color: skin.textMuted }]}>
            {L(
              `You ${game.scores[0]} · Opponent ${game.scores[1]}`,
              `أنت ${game.scores[0]} · الخصم ${game.scores[1]}`
            )}
          </Text>
          {game.phase === 'round_end' && (
            <Pressable onPress={onNext} style={({ pressed }) => [styles.nextBtn, pressed && { opacity: 0.85 }]}>
              <LinearGradient colors={skin.gradient} style={styles.nextFill}>
                <Text style={styles.nextText}>{L('Next hand', 'اليد التالية')}</Text>
              </LinearGradient>
            </Pressable>
          )}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  controls: { gap: 8 },
  controlRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  felt: { position: 'absolute', borderRadius: RADIUS.lg, borderWidth: 1, opacity: 0.85 },
  pile: { position: 'absolute' },
  emptySlot: { borderWidth: 2, borderStyle: 'dashed', borderRadius: 8 },
  discardHit: { zIndex: 50, elevation: 50, borderWidth: 2.5, borderRadius: 8 },
  dropLayer: { zIndex: 800 },
  countPill: {
    position: 'absolute',
    bottom: -6,
    right: -6,
    minWidth: 24,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  countText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  pileLabel: {
    position: 'absolute',
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  meldBar: { position: 'absolute', height: 4, borderRadius: 2 },
  infoRow: {
    position: 'absolute',
    left: 4,
    right: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dwChip: {
    paddingHorizontal: 10,
    height: 26,
    justifyContent: 'center',
    borderRadius: RADIUS.full,
    borderWidth: 1,
    ...SHADOWS.soft,
  },
  dwText: { fontSize: 12, fontWeight: '900' },
  status: { flex: 1, fontSize: 12, fontWeight: '700' },
  overlay: {
    position: 'absolute',
    left: 0,
    top: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    borderRadius: RADIUS.lg,
    zIndex: 100,
    elevation: 100,
  },
  panel: { borderRadius: RADIUS.lg, borderWidth: 1, overflow: 'hidden', ...SHADOWS.card },
  panelContent: { padding: 12, gap: 8, alignItems: 'stretch' },
  panelTitle: { fontSize: 17, fontWeight: '900', textAlign: 'center' },
  points: { fontSize: 14, fontWeight: '900', textAlign: 'center' },
  handLine: { gap: 4 },
  lineTitle: { fontSize: 12, fontWeight: '800' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  meldGroup: {
    flexDirection: 'row',
    gap: 2,
    borderWidth: 1.5,
    borderRadius: 8,
    padding: 2,
    backgroundColor: '#FFFFFF',
  },
  chipCard: {
    fontSize: 12,
    fontWeight: '900',
    paddingHorizontal: 3,
    paddingVertical: 1,
  },
  totals: { fontSize: 12, fontWeight: '800', textAlign: 'center' },
  nextBtn: { borderRadius: RADIUS.md, overflow: 'hidden' },
  nextFill: { paddingVertical: 10, alignItems: 'center', borderRadius: RADIUS.md },
  nextText: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
});
