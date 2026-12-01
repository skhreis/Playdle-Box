import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ArcadeButton, ArcadeResult, ArcadeShell, HudChip, useGameTimer } from '../../components/ArcadeShell';
import { DemoScript, DemoStep, useViewRegistry, ViewRegistry } from '../../components/GameDemo';
import {
  DragArena,
  DropZone,
  PRESS_NOW,
  useCardDrag,
  ViewHandle,
  ViewRef,
} from '../../components/CardDrag';
import { formatTime } from '../../components/GameHeader';
import { CardData, isRedSuit, PlayingCard, Suit, SUIT_SYMBOLS } from '../../components/PlayingCard';
import type { ArcadeSkin } from '../../data/extraSkins';
import { useArcadeSkin } from '../../hooks/useArcadeSkin';
import { useGameSetting } from '../../hooks/useGameSetting';
import { useLocalText } from '../../hooks/useLocalText';
import { usePlayer } from '../../context/PlayerContext';
import { RADIUS, SHADOWS } from '../../theme';
import { Flight, FlightLayer, nextFlightKey, Point, useFlights } from '../pyramid/CardFx';
import { SlideCard } from '../spades/SlideCard';
import {
  canDraw,
  canPass,
  chooseAiAction,
  createCrazyEightsGame,
  CrazyEightsState,
  Difficulty,
  drawableCount,
  drawCard,
  isPlayable,
  pass,
  playableCards,
  playCard,
  sortHand,
  SUITS,
  topCard,
} from './engine';
import { applyDemoMove, cardName, crazyEightsDemoDeal, demoAiAction, planCrazyEightsDemo } from './demo';

const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];

/** What is being dragged: a card from your hand, or the top of the draw pile. */
type DragSource = { kind: 'hand'; card: CardData } | { kind: 'pile' };
type DropTarget = 'discard' | 'hand';

type Text2 = (en: string, ar: string) => string;

function seatNames(L: Text2): string[] {
  return [L('You', 'أنت'), L('Maya', 'مايا'), L('Omar', 'عمر'), L('Leo', 'ليو')];
}

function suitName(L: Text2, s: Suit): string {
  if (s === 'spades') return L('Spades', 'بستوني');
  if (s === 'hearts') return L('Hearts', 'كبة');
  if (s === 'diamonds') return L('Diamonds', 'ديناري');
  return L('Clubs', 'سباتي');
}

function cardPoints(c: CardData): number {
  if (c.rank === 8) return 50;
  if (c.rank >= 11) return 10;
  return c.rank;
}

export default function CrazyEightsScreen() {
  const skin = useArcadeSkin('crazy_eights');
  const L = useLocalText();
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [game, setGame] = useState<CrazyEightsState>(createCrazyEightsGame);
  const [played, setPlayed] = useState(0);
  const [difficulty, setDifficulty] = useGameSetting<Difficulty>('crazy_eights.difficulty', 'medium', DIFFICULTIES);
  const [demoActive, setDemoActive] = useState(false);
  const seconds = useGameTimer(result === null && !demoActive, roundKey);
  const secondsRef = useRef(0);
  const roundToken = useRef(0);
  const registry = useViewRegistry();
  const boardRef = useRef<BoardActions | null>(null);
  const latestGame = useRef(game);
  useEffect(() => {
    secondsRef.current = seconds;
  }, [seconds]);
  useEffect(() => {
    latestGame.current = game;
  }, [game]);

  const newGame = useCallback(() => {
    roundToken.current += 1;
    setGame(createCrazyEightsGame());
    setPlayed(0);
    setResult(null);
    setRoundKey((k) => k + 1);
  }, []);

  const commit = useCallback(
    (next: CrazyEightsState, humanPlayed: boolean) => {
      setGame(next);
      if (humanPlayed) setPlayed((n) => n + 1);
      if (next.winner === null) return;
      const token = roundToken.current;
      const winner = next.winner;
      const names = seatNames(L);
      const t = secondsRef.current;
      const points = next.hands.reduce(
        (sum, h, p) => (p === winner ? sum : sum + h.reduce((s, c) => s + cardPoints(c), 0)),
        0
      );
      const blockedNote = next.blocked ? L('Nobody could play.', 'لم يستطع أحد اللعب.') : undefined;
      // Let the last card land before the result appears.
      setTimeout(() => {
        if (roundToken.current !== token) return;
        setResult(
          winner === 0
            ? {
                outcome: 'win',
                subtitle: blockedNote,
                timeSec: t,
                score: points,
                stats: [
                  { label: L('Points', 'النقاط'), value: String(points) },
                  { label: L('Time', 'الوقت'), value: formatTime(t) },
                ],
              }
            : {
                outcome: 'loss',
                title: L(`${names[winner]} wins`, `فاز ${names[winner]}`),
                subtitle: blockedNote ?? L(`${names[winner]} went out first.`, `أنهى ${names[winner]} أوراقه أولاً.`),
                timeSec: t,
                stats: [
                  { label: L('Your cards', 'أوراقك'), value: String(next.hands[0].length) },
                  { label: L('Time', 'الوقت'), value: formatTime(t) },
                ],
              }
        );
      }, 700);
    },
    [L]
  );

  const diffLabels: Record<Difficulty, string> = {
    easy: L('Easy', 'سهل'),
    medium: L('Medium', 'متوسط'),
    hard: L('Hard', 'صعب'),
  };

  // "Watch a demo": a fixed deal against the AI (at your difficulty, with a
  // fixed random stream) where your first moves play by themselves.
  const buildDemo = useCallback((): DemoScript | null => {
    const deal = crazyEightsDemoDeal();
    const plan = planCrazyEightsDemo(difficulty);
    if (plan.length === 0) return null;
    const saved = { game: latestGame.current, played, result };
    const myTurn = () => {
      const g = latestGame.current;
      return g.turn === 0 && g.winner === null;
    };

    const moveSteps = plan.map(({ before, move }): DemoStep => {
      const top = topCard(before);
      const topName = cardName(top);
      const follow = SUIT_SYMBOLS[before.activeSuit];
      const run = () => {
        if (!applyDemoMove(latestGame.current, move)) return;
        if (move.kind === 'draw') boardRef.current?.draw();
        else boardRef.current?.play(move.cardId, move.suit);
      };
      if (move.kind === 'draw') {
        const what = before.activeSuit === top.suit ? topName : follow;
        return {
          titleEn: 'No match? Draw',
          titleAr: 'لا تطابق؟ اسحب',
          textEn: `Nothing matches the ${what} and you have no 8. Tap the pile to draw a card, up to 3 a turn.`,
          textAr: `لا ورقة تطابق ${what} وليس لديك ثمانية. اضغط الكومة لتسحب ورقة، حتى 3 في الدور.`,
          waitFor: myTurn,
          focus: () => registry.union(['c8-draw', 'c8-discard']),
          run,
        };
      }
      const card = before.hands[0].find((c) => c.id === move.cardId)!;
      const name = cardName(card);
      const focus = () => registry.union([card.id, 'c8-discard']);
      if (move.lesson === 'rank') {
        return {
          titleEn: 'Match the rank',
          titleAr: 'طابق الرقم',
          textEn: `Your ${name} has the same rank as the ${topName}, so it goes on top even though the suit is different.`,
          textAr: `ورقتك ${name} لها رقم ${topName} نفسه، فتُلعب فوقها رغم اختلاف النوع.`,
          waitFor: myTurn,
          focus,
          run,
        };
      }
      if (move.lesson === 'suit') {
        return {
          titleEn: 'Match the suit',
          titleAr: 'طابق النوع',
          textEn: `The suit to follow is ${follow}. Your ${name} is the same suit, so play it.`,
          textAr: `النوع المطلوب هو ${follow}، وورقتك ${name} من النوع نفسه، فالعبها.`,
          waitFor: myTurn,
          focus,
          run,
        };
      }
      const call = SUIT_SYMBOLS[move.suit ?? before.activeSuit];
      return {
        titleEn: 'Eights are wild',
        titleAr: 'الثمانيات جوكر',
        textEn: `Nothing else fits, but an 8 goes on anything. Play the ${name} and call ${call}, the suit you hold most.`,
        textAr: `لا ورقة أخرى تناسب، لكن الثمانية تُلعب على أي ورقة. العب ${name} واختر ${call}، النوع الأكثر في يدك.`,
        waitFor: myTurn,
        focus,
        run,
      };
    });

    return {
      setup: () => {
        // Drop any pending result of your own round; it comes back on teardown.
        roundToken.current += 1;
        setDemoActive(true);
        setGame(deal);
        setPlayed(0);
        setResult(null);
      },
      teardown: () => {
        roundToken.current += 1;
        setGame(saved.game);
        setPlayed(saved.played);
        setResult(saved.result);
        setDemoActive(false);
        // Your round had just ended and its result was still on its way.
        if (saved.game.winner !== null && !saved.result) commit(saved.game, false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: 'Be the first to play every card in your hand. Each card must match the top card’s suit or rank.',
          textAr: 'كن أول من يلعب كل أوراق يده. يجب أن تطابق كل ورقة نوع الورقة العليا أو رقمها.',
          focus: () => registry.union([...deal.hands[0].map((c) => c.id), 'c8-discard']),
          readMs: 4000,
        },
        ...moveSteps,
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'Play high cards early and save your eights for when nothing else fits. Watch out for anyone down to one card!',
          textAr: 'العب الأوراق العالية مبكراً واحتفظ بالثمانيات لوقت الحاجة. وانتبه لمن بقيت معه ورقة واحدة!',
        },
      ],
    };
  }, [commit, difficulty, played, registry, result]);

  return (
    <ArcadeShell
      game="crazy_eights"
      demo={buildDemo}
      roundKey={roundKey}
      onNewGame={newGame}
      result={result}
      hud={
        <>
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
          <HudChip skin={skin} icon="hand-left-outline" label={L('Hand', 'يدك')} value={game.hands[0].length} />
          <HudChip skin={skin} icon="layers-outline" label={L('Played', 'لُعبت')} value={played} />
        </>
      }
      controls={
        <View style={styles.diffRow}>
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
      }
    >
      {({ width, height, celebrate }) => (
        <CrazyEightsBoard
          // A fresh board for the demo and again after it (no stray flights or suit picker).
          key={demoActive ? 'demo' : roundKey}
          demoRef={boardRef}
          demoActive={demoActive}
          registry={registry}
          game={game}
          difficulty={difficulty}
          width={width}
          height={height}
          skin={skin}
          disabled={result !== null}
          onCommit={commit}
          celebrate={celebrate}
          L={L}
        />
      )}
    </ArcadeShell>
  );
}

/* --------------------------------- Layout ---------------------------------- */

interface Geometry {
  cw: number;
  ch: number;
  sw: number;
  sh: number;
  seatW: number;
  seatH: number;
  seats: { left: number; top: number }[];
  seatAnchor: Point[];
  drawPile: Point;
  discard: Point;
  centerY: number;
  handTop: number;
  lift: number;
}

const PILL_H = 22;

function computeGeometry(W: number, H: number): Geometry {
  const cw = Math.round(Math.max(30, Math.min(W / 6.2, H / 5.6, 84)));
  const ch = Math.round(cw * 1.4);
  const sw = Math.max(18, Math.round(cw * 0.5));
  const sh = Math.round(sw * 1.4);
  const seatW = Math.max(74, Math.round(sw * 2.4));
  const seatH = sh + 4 + PILL_H;
  const lift = Math.round(ch * 0.14);
  const handTop = H - ch - 4;
  const topBand = seatH + 6;
  const centerTop = topBand;
  const centerBottom = handTop - lift - 4;
  const centerY = Math.round((centerTop + centerBottom) / 2);
  const sideTop = Math.round(centerY - seatH / 2);
  const seats = [
    { left: 0, top: 0 }, // you (unused)
    { left: 2, top: sideTop },
    { left: Math.round((W - seatW) / 2), top: 2 },
    { left: W - seatW - 2, top: sideTop },
  ];
  const seatAnchor = seats.map((s) => ({ x: s.left + seatW / 2, y: s.top + sh / 2 }));
  // Piles sit slightly below the centre line so the status row fits above.
  const pileY = centerY + 16;
  return {
    cw,
    ch,
    sw,
    sh,
    seatW,
    seatH,
    seats,
    seatAnchor,
    drawPile: { x: W / 2 - cw * 0.62, y: pileY },
    discard: { x: W / 2 + cw * 0.62, y: pileY },
    centerY,
    handTop,
    lift,
  };
}

/** Left offset and step for a hand of n cards across width W. */
function handLayout(W: number, cw: number, n: number): { start: number; step: number } {
  const avail = W - 12;
  const step = n > 1 ? Math.min(cw * 0.78, (avail - cw) / (n - 1)) : 0;
  const total = cw + step * Math.max(0, n - 1);
  return { start: Math.round((W - total) / 2), step };
}

/* ---------------------------------- Seats ---------------------------------- */

const Seat = React.memo(function Seat({
  name,
  count,
  active,
  left,
  top,
  geo,
  skin,
}: {
  name: string;
  count: number;
  active: boolean;
  left: number;
  top: number;
  geo: Geometry;
  skin: ArcadeSkin;
}) {
  const shown = Math.min(count, 5);
  const off = Math.round(geo.sw * 0.3);
  const fanW = shown > 0 ? geo.sw + off * (shown - 1) : geo.sw;
  const back: CardData = { id: 'seat-back', suit: 'spades', rank: 1, faceUp: false };
  return (
    <View style={[styles.abs, { left, top, width: geo.seatW, height: geo.seatH, alignItems: 'center' }]}>
      <View style={{ width: fanW, height: geo.sh }}>
        {Array.from({ length: shown }, (_, i) => (
          <View key={i} style={[styles.abs, { left: i * off, top: 0 }]}>
            <PlayingCard
              card={back}
              width={geo.sw}
              height={geo.sh}
              cardBackColors={skin.cardBack}
              cardBackArt={skin.cardBackArt}
            />
          </View>
        ))}
      </View>
      <View
        style={[
          styles.pill,
          {
            backgroundColor: active ? skin.accent : skin.surface,
            borderColor: active ? skin.accent : skin.border,
          },
        ]}
      >
        <Text numberOfLines={1} style={[styles.pillName, { color: active ? '#FFFFFF' : skin.text }]}>
          {name}
        </Text>
        <View style={[styles.countBadge, { backgroundColor: active ? '#FFFFFF' : skin.accent }]}>
          <Text style={[styles.countText, { color: active ? skin.accent : '#FFFFFF' }]}>{count}</Text>
        </View>
      </View>
    </View>
  );
});

/* ---------------------------------- Board ---------------------------------- */

/** Moves the demo makes through the board, so they animate like yours. */
interface BoardActions {
  play: (cardId: string, suit?: Suit) => void;
  draw: () => void;
}

interface BoardProps {
  demoRef: React.RefObject<BoardActions | null>;
  /** A demo is playing: the AI uses its fixed random stream. */
  demoActive: boolean;
  registry: ViewRegistry;
  game: CrazyEightsState;
  difficulty: Difficulty;
  width: number;
  height: number;
  skin: ArcadeSkin;
  disabled: boolean;
  onCommit: (next: CrazyEightsState, humanPlayed: boolean) => void;
  celebrate: (label: string, color?: string) => void;
  L: Text2;
}

const CrazyEightsBoard = React.memo(function CrazyEightsBoard({
  demoRef,
  demoActive,
  registry,
  game,
  difficulty,
  width,
  height,
  skin,
  disabled,
  onCommit,
  celebrate,
  L,
}: BoardProps) {
  const { triggerHaptic } = usePlayer();
  const geo = useMemo(() => computeGeometry(width, height), [width, height]);
  const { flights, add, finish } = useFlights();
  // An 8 waiting for its suit; `dropped` when it was dragged onto the pile.
  const [pendingEight, setPendingEight] = useState<{ id: string; dropped: boolean } | null>(null);
  const pileTouchRef = useRef<ViewHandle | null>(null);
  const names = useMemo(() => seatNames(L), [L]);
  const { cw, ch } = geo;

  const handPoint = useCallback(
    (hand: CardData[], id: string): Point => {
      const { start, step } = handLayout(width, cw, hand.length);
      const i = Math.max(0, hand.findIndex((c) => c.id === id));
      return { x: start + i * step + cw / 2, y: geo.handTop + ch / 2 };
    },
    [ch, cw, geo.handTop, width]
  );

  // Computer turns on short timers.
  useEffect(() => {
    if (disabled || game.winner !== null || game.turn === 0) return;
    const p = game.turn;
    const id = setTimeout(
      () => {
        const action = demoActive ? demoAiAction(game, difficulty) : chooseAiAction(game, difficulty);
        if (action.kind === 'play') {
          const card = game.hands[p].find((c) => c.id === action.cardId)!;
          const next = playCard(game, action.cardId, action.suit);
          if (!next) return;
          add({
            key: nextFlightKey('ai-play'),
            card: { ...card, faceUp: true },
            from: geo.seatAnchor[p],
            to: geo.discard,
            mode: 'fly',
          });
          if (next.winner === null && next.hands[p].length === 1) {
            celebrate(L(`${names[p]}: last card!`, `${names[p]}: آخر ورقة!`), skin.danger);
          }
          onCommit(next, false);
        } else if (action.kind === 'draw') {
          const res = drawCard(game);
          if (!res) return;
          add({
            key: nextFlightKey('ai-draw'),
            card: { ...res.card, faceUp: false },
            from: geo.drawPile,
            to: geo.seatAnchor[p],
            mode: 'fly',
            duration: 300,
          });
          onCommit(res.state, false);
        } else {
          onCommit(pass(game), false);
        }
      },
      game.drawsThisTurn > 0 ? 480 : 820
    );
    return () => clearTimeout(id);
  }, [add, celebrate, demoActive, difficulty, disabled, game, geo, L, names, onCommit, skin.danger]);

  const myTurn = !disabled && game.winner === null && game.turn === 0;

  /** `dropped`: the card was dragged onto the pile, so it is already there (no flight). */
  const doPlay = (card: CardData, suit?: Suit, dropped = false) => {
    const next = playCard(game, card.id, suit);
    if (!next) return;
    if (!dropped) {
      add({
        key: nextFlightKey('play'),
        card: { ...card, faceUp: true },
        from: handPoint(game.hands[0], card.id),
        to: geo.discard,
        mode: 'fly',
      });
    }
    triggerHaptic(card.rank === 8 ? 'medium' : 'light');
    if (card.rank === 8) celebrate(L(`Wild! ${SUIT_SYMBOLS[suit!]}`, `جوكر! ${SUIT_SYMBOLS[suit!]}`));
    else if (next.winner === null && next.hands[0].length === 1) celebrate(L('Last card!', 'آخر ورقة!'));
    onCommit(next, true);
  };

  const tapHandCard = (card: CardData) => {
    if (!myTurn) return;
    if (!isPlayable(game, card)) {
      triggerHaptic('light');
      return;
    }
    if (card.rank === 8) {
      triggerHaptic('light');
      setPendingEight({ id: card.id, dropped: false });
      return;
    }
    doPlay(card);
  };

  const tapHandCardId = (id: string) => {
    const card = game.hands[0].find((c) => c.id === id);
    if (card) tapHandCard(card);
  };

  const chooseSuit = (suit: Suit) => {
    const pending = pendingEight;
    const card = game.hands[0].find((c) => c.id === pending?.id);
    setPendingEight(null);
    if (card) doPlay(card, suit, pending?.dropped);
  };

  /**
   * Draw one card. `landedId`/`landedAt`: the pile's top was dragged into the
   * hand; if that card is the one drawn it is already in place (no flight).
   */
  const doDraw = (landedId?: string, landedAt?: Point) => {
    if (!myTurn || !canDraw(game, 0)) return;
    const res = drawCard(game);
    if (!res) return;
    if (res.card.id !== landedId) {
      add({
        key: nextFlightKey('draw'),
        card: { ...res.card, faceUp: true },
        from: landedAt ?? geo.drawPile,
        to: handPoint(res.state.hands[0], res.card.id),
        mode: 'fly',
        duration: landedAt ? 220 : 320,
      });
    }
    triggerHaptic('light');
    onCommit(res.state, false);
  };

  const tapDraw = () => doDraw();

  /* ------------------------------ Dragging ------------------------------ */

  // The card a draw would take (unknown when the discards must be reshuffled).
  const nextDraw = game.drawPile.length ? game.drawPile[game.drawPile.length - 1] : null;
  const handZoneTop = geo.handTop - geo.lift - 6;
  // Where the drawn card will sit in the hand, so a dragged draw lands right there.
  let drawLand = { x: width / 2 - cw / 2, y: geo.lift + 6 };
  if (nextDraw) {
    const after = sortHand([...game.hands[0], nextDraw]);
    const at = handLayout(width, cw, after.length);
    const idx = after.findIndex((c) => c.id === nextDraw.id);
    drawLand = {
      x: at.start + idx * at.step,
      y: geo.handTop - (isPlayable(game, nextDraw) ? geo.lift : 0) - handZoneTop,
    };
  }

  const drag = useCardDrag<DragSource, DropTarget>({
    enabled: myTurn && !pendingEight,
    canDrop: (p, to) => {
      if (!myTurn || pendingEight) return false;
      if (p.source.kind === 'hand') return to === 'discard' && isPlayable(game, p.source.card);
      return to === 'hand' && canDraw(game, 0);
    },
    onDrop: (p, to) => {
      if (p.source.kind === 'hand' && to === 'discard') {
        const card = p.source.card;
        if (card.rank === 8) {
          // The 8 sits on the pile while you pick its suit.
          triggerHaptic('light');
          setPendingEight({ id: card.id, dropped: true });
        } else {
          doPlay(card, undefined, true);
        }
      } else if (p.source.kind === 'pile' && to === 'hand') {
        doDraw(p.cards[0].id, {
          x: drawLand.x + cw / 2,
          y: handZoneTop + drawLand.y + ch / 2,
        });
      }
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

  const onHandPressIn = (id: string, view: ViewRef) => {
    if (!myTurn || pendingEight) return;
    const card = game.hands[0].find((c) => c.id === id);
    if (!card) return; // any card lifts; an unplayable one glides back (like Solitaire)
    drag.arm({ source: { kind: 'hand', card }, cards: [card] }, view);
  };

  const onPilePressIn = () => {
    if (!myTurn || pendingEight || !canDraw(game, 0)) return;
    const top: CardData = nextDraw
      ? { ...nextDraw, faceUp: false }
      : { id: 'pile-back', suit: 'spades', rank: 1, faceUp: false };
    drag.arm({ source: { kind: 'pile' }, cards: [top] }, pileTouchRef);
  };

  const tapPass = () => {
    if (!myTurn || !canPass(game, 0)) return;
    triggerHaptic('light');
    onCommit(pass(game), false);
  };

  // The demo plays through the same paths as a tap (an 8 comes with its suit).
  useImperativeHandle(demoRef, () => ({
    play: (cardId: string, suit?: Suit) => {
      const card = game.hands[0].find((c) => c.id === cardId);
      if (myTurn && card) doPlay(card, suit);
    },
    draw: () => doDraw(),
  }));

  /* ------------------------------- Render ------------------------------- */

  const flyingIds = new Set(flights.map((f: Flight) => f.card.id));
  let discardTop: CardData | null = null;
  for (let i = game.discard.length - 1; i >= 0; i--) {
    if (!flyingIds.has(game.discard[i].id)) {
      discardTop = game.discard[i];
      break;
    }
  }
  const under = game.discard.length > 1 ? game.discard[game.discard.length - 2] : null;

  const hand = game.hands[0];
  const { start, step } = handLayout(width, cw, hand.length);
  const playableIds = myTurn ? new Set(playableCards(game, 0).map((c) => c.id)) : new Set<string>();
  const iCanDraw = myTurn && canDraw(game, 0);
  const iCanPass = myTurn && canPass(game, 0);
  const pileCount = game.drawPile.length;

  let status: string;
  if (game.winner !== null) {
    status = game.winner === 0 ? L('You went out!', 'أنهيت أوراقك!') : L(`${names[game.winner]} went out`, `أنهى ${names[game.winner]} أوراقه`);
  } else if (game.turn !== 0) {
    status = L(`${names[game.turn]} is playing…`, `${names[game.turn]} يلعب…`);
  } else if (playableIds.size) {
    status = L('Your turn: play a card', 'دورك: العب ورقة');
  } else if (iCanDraw) {
    status = L(`No match: draw (${3 - game.drawsThisTurn} left)`, `لا تطابق: اسحب (${3 - game.drawsThisTurn} متبقية)`);
  } else {
    status = L('No play: pass', 'لا لعب: مرّر');
  }

  const suitColor = isRedSuit(game.activeSuit) ? '#E11D48' : skin.isDark ? '#FFFFFF' : '#0F172A';
  const top = topCard(game);
  const showSuitChip = top.rank === 8 || game.activeSuit !== top.suit;
  const pileTop = geo.drawPile.y - ch / 2;
  const statusTop = pileTop - 34;

  const droppedEight =
    pendingEight?.dropped ? (hand.find((c) => c.id === pendingEight.id) ?? null) : null;

  return (
    <DragArena drag={drag} style={{ width, height }}>
      {[1, 2, 3].map((p) => (
        <Seat
          key={p}
          name={names[p]}
          count={game.hands[p].length}
          active={game.winner === null && game.turn === p}
          left={geo.seats[p].left}
          top={geo.seats[p].top}
          geo={geo}
          skin={skin}
        />
      ))}

      {/* Status or Pass button */}
      <View style={[styles.abs, styles.statusRow, { top: statusTop, left: geo.seatW, right: geo.seatW }]}>
        {iCanPass ? (
          <Pressable
            onPress={tapPass}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.passBtn,
              { backgroundColor: skin.accent },
              pressed && { transform: [{ scale: 0.96 }] },
            ]}
          >
            <Ionicons name="play-skip-forward" size={15} color="#FFFFFF" />
            <Text style={styles.passText}>{L('Pass', 'مرّر')}</Text>
          </Pressable>
        ) : (
          <Text
            numberOfLines={1}
            style={[styles.status, { color: game.turn === 0 ? skin.accent : skin.textMuted }]}
          >
            {status}
          </Text>
        )}
      </View>

      {/* Draw pile */}
      <Pressable
        ref={pileTouchRef}
        onPress={tapDraw}
        onPressIn={iCanDraw ? onPilePressIn : undefined}
        {...PRESS_NOW}
        disabled={!iCanDraw}
        accessibilityRole="button"
        accessibilityLabel={L('Draw a card', 'اسحب ورقة')}
        style={[styles.abs, { left: geo.drawPile.x - cw / 2, top: pileTop, width: cw, height: ch }]}
      >
        {pileCount > 0 || drawableCount(game) > 0 ? (
          <View>
            <PlayingCard
              card={{ id: 'pile-back', suit: 'spades', rank: 1, faceUp: false }}
              width={cw}
              height={ch}
              highlighted={iCanDraw}
              cardBackColors={skin.cardBack}
              cardBackArt={skin.cardBackArt}
            />
            <View style={[styles.badge, { backgroundColor: skin.accent }]}>
              <Text style={styles.badgeText}>{pileCount}</Text>
            </View>
          </View>
        ) : (
          <View style={[styles.emptySlot, { width: cw, height: ch, borderColor: skin.border, backgroundColor: skin.surfaceAlt }]} />
        )}
      </Pressable>

      {/* Discard */}
      <DropZone
        drag={drag}
        id="discard"
        target="discard"
        land={{ x: 0, y: 0 }}
        highlightColor={skin.accent}
        style={[styles.abs, { left: geo.discard.x - cw / 2, top: pileTop, width: cw, height: ch }]}
      >
        {under && discardTop && under.id !== discardTop.id && (
          <View style={[styles.abs, { left: 3, top: 3, transform: [{ rotate: '-6deg' }] }]}>
            <PlayingCard card={under} width={cw} height={ch} cardBackColors={skin.cardBack} cardBackArt={skin.cardBackArt} />
          </View>
        )}
        {discardTop && (
          <PlayingCard card={discardTop} width={cw} height={ch} cardBackColors={skin.cardBack} cardBackArt={skin.cardBackArt} />
        )}
        {droppedEight && (
          <View style={[styles.abs, { left: 0, top: 0 }]}>
            <PlayingCard card={droppedEight} width={cw} height={ch} cardBackColors={skin.cardBack} cardBackArt={skin.cardBackArt} />
          </View>
        )}
        {showSuitChip && (
          <View
            style={[
              styles.suitChip,
              {
                left: cw - 10,
                top: -10,
                backgroundColor: skin.surface,
                borderColor: skin.accent,
              },
            ]}
          >
            <Text style={[styles.suitChipText, { color: suitColor }]}>{SUIT_SYMBOLS[game.activeSuit]}</Text>
          </View>
        )}
      </DropZone>

      {/* Where the piles are, for demo spotlights */}
      <View
        ref={registry.tag('c8-draw')}
        collapsable={false}
        pointerEvents="none"
        style={[styles.abs, { left: geo.drawPile.x - cw / 2, top: pileTop, width: cw, height: ch }]}
      />
      <View
        ref={registry.tag('c8-discard')}
        collapsable={false}
        pointerEvents="none"
        style={[styles.abs, { left: geo.discard.x - cw / 2, top: pileTop, width: cw, height: ch }]}
      />

      {/* Your hand */}
      {hand.map((card, i) => {
        const playable = playableIds.has(card.id);
        const hidden =
          flyingIds.has(card.id) || drag.draggingIds.has(card.id) || droppedEight?.id === card.id;
        return (
          <SlideCard
            key={card.id}
            card={card}
            x={start + i * step}
            y={geo.handTop - (playable ? geo.lift : 0)}
            w={cw}
            h={ch}
            z={i + 1}
            animateEntrance
            highlighted={playable && card.rank === 8}
            ringColor={skin.accent}
            cardBack={skin.cardBack}
            cardBackArt={skin.cardBackArt}
            onPress={myTurn ? tapHandCardId : undefined}
            onPressIn={myTurn ? onHandPressIn : undefined}
            hidden={hidden}
            snap={drag.landedIds.has(card.id)}
            register={registry.tag(card.id)}
          />
        );
      })}

      {/* Drag the draw pile's top card down here to draw it */}
      <DropZone
        drag={drag}
        id="hand"
        target="hand"
        land={drawLand}
        highlightColor={skin.accent}
        style={[
          styles.abs,
          styles.dropLayer,
          { left: 0, top: handZoneTop, width, height: Math.max(ch, height - handZoneTop) },
        ]}
      />

      <FlightLayer flights={flights} width={cw} height={ch} skin={skin} onDone={finish} />

      {/* Suit picker for an 8 */}
      {pendingEight && (
        <Pressable style={[StyleSheet.absoluteFill, styles.pickerBackdrop]} onPress={() => setPendingEight(null)}>
          <View style={[styles.picker, { backgroundColor: skin.surface, borderColor: skin.border }]}>
            <Text style={[styles.pickerTitle, { color: skin.text }]}>{L('Choose a suit', 'اختر النوع')}</Text>
            <View style={styles.pickerRow}>
              {SUITS.map((s) => (
                <Pressable
                  key={s}
                  onPress={() => chooseSuit(s)}
                  accessibilityRole="button"
                  accessibilityLabel={suitName(L, s)}
                  style={({ pressed }) => [
                    styles.suitBtn,
                    { backgroundColor: '#FFFFFF', borderColor: skin.border },
                    pressed && { transform: [{ scale: 0.94 }] },
                  ]}
                >
                  <Text style={[styles.suitBtnText, { color: isRedSuit(s) ? '#E11D48' : '#0F172A' }]}>
                    {SUIT_SYMBOLS[s]}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </Pressable>
      )}
    </DragArena>
  );
});

const styles = StyleSheet.create({
  diffRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  abs: { position: 'absolute' },
  dropLayer: { zIndex: 60 },
  pill: {
    marginTop: 4,
    height: PILL_H,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingLeft: 8,
    paddingRight: 3,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  pillName: { fontSize: 11, fontWeight: '800', flexShrink: 1 },
  countBadge: {
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { fontSize: 10, fontWeight: '900' },
  statusRow: { height: 30, alignItems: 'center', justifyContent: 'center' },
  status: { fontSize: 13, fontWeight: '800' },
  passBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 30,
    paddingHorizontal: 16,
    borderRadius: RADIUS.full,
    ...SHADOWS.soft,
  },
  passText: { color: '#FFFFFF', fontSize: 13, fontWeight: '900' },
  emptySlot: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: RADIUS.sm,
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
  suitChip: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
    ...SHADOWS.soft,
  },
  suitChipText: { fontSize: 16, fontWeight: '900', lineHeight: 19 },
  pickerBackdrop: {
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
    elevation: 100,
  },
  picker: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 10,
    ...SHADOWS.card,
  },
  pickerTitle: { fontSize: 15, fontWeight: '900' },
  pickerRow: { flexDirection: 'row', gap: 10 },
  suitBtn: {
    width: 52,
    height: 52,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suitBtnText: { fontSize: 28, fontWeight: '900' },
});
