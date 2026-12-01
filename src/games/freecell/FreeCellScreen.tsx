import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { ArcadeResult, ArcadeShell, HudChip, useGameTimer } from '../../components/ArcadeShell';
import { CardDrag, DragArena, DropZone, useCardDrag, ViewRef } from '../../components/CardDrag';
import { formatTime } from '../../components/GameHeader';
import { DemoScript, DemoStep, useViewRegistry, ViewRegistry } from '../../components/GameDemo';
import { rankLabel } from '../../components/cards';
import { CardData, PlayingCard, SUIT_SYMBOLS } from '../../components/PlayingCard';
import { usePlayer } from '../../context/PlayerContext';
import type { ArcadeSkin } from '../../data/extraSkins';
import { useArcadeSkin } from '../../hooks/useArcadeSkin';
import { useLocalText } from '../../hooks/useLocalText';
import { CardSlot, CardSprite, cardMetrics, columnOffsets, runShake } from '../spider/CardSprite';
import {
  applyMove,
  canMove,
  CELL_COUNT,
  COLUMN_COUNT,
  createFreeCellGame,
  foundationCount,
  FreeCellState,
  freeCellScore,
  cardsFrom,
  hasLegalMove,
  isAltRun,
  isWon,
  maxMovable,
  Source,
  SUIT_ORDER,
  Target,
} from './engine';
import { freeCellDemoDeal, planFreeCellDemo } from './demo';

const cardName = (c: CardData) => `${rankLabel(c.rank)}${SUIT_SYMBOLS[c.suit]}`;

type Location =
  | { kind: 'tableau'; col: number; index: number }
  | { kind: 'cell'; idx: number }
  | { kind: 'foundation'; f: number };

function freeCellLayout(width: number, height: number) {
  const gap = Math.max(3, Math.floor(width * 0.01));
  const byW = (width - gap * (COLUMN_COUNT - 1)) / COLUMN_COUNT;
  const byH = (height - gap * 3) / (1.4 * 3.8);
  const m = cardMetrics(Math.min(byW, byH));
  const boardW = m.width * COLUMN_COUNT + gap * (COLUMN_COUNT - 1);
  const left = Math.max(0, Math.floor((width - boardW) / 2));
  const tableauY = m.height + gap * 3;
  return {
    m,
    tableauY,
    tableauH: Math.max(m.height, height - tableauY),
    colX: (i: number) => left + i * (m.width + gap),
  };
}

function locate(state: FreeCellState, id: string): Location | null {
  for (let c = 0; c < state.columns.length; c++) {
    const i = state.columns[c].findIndex((card) => card.id === id);
    if (i >= 0) return { kind: 'tableau', col: c, index: i };
  }
  const idx = state.cells.findIndex((card) => card?.id === id);
  if (idx >= 0) return { kind: 'cell', idx };
  const f = state.foundations.findIndex((pile) => pile.some((card) => card.id === id));
  if (f >= 0) return { kind: 'foundation', f };
  return null;
}

/** A pile a card can be dropped on (foundations are told apart by suit slot). */
type DropTarget =
  | { kind: 'tableau'; col: number }
  | { kind: 'cell'; idx: number }
  | { kind: 'foundation'; f: number };

function canDropOn(state: FreeCellState, src: Source, to: DropTarget): boolean {
  if (to.kind === 'foundation') {
    const cards = cardsFrom(state, src);
    if (cards.length !== 1 || SUIT_ORDER[to.f] !== cards[0].suit) return false;
  }
  return canMove(state, src, to);
}

/** Best pile for a tap-again auto move: foundation, then a column, then a free cell. */
function autoTarget(state: FreeCellState, src: Source): Target | null {
  if (canMove(state, src, { kind: 'foundation' })) return { kind: 'foundation' };
  let empty = -1;
  for (let col = 0; col < COLUMN_COUNT; col++) {
    if (!canMove(state, src, { kind: 'tableau', col })) continue;
    if (state.columns[col].length > 0) return { kind: 'tableau', col };
    if (empty < 0) empty = col;
  }
  if (empty >= 0) return { kind: 'tableau', col: empty };
  if (src.kind === 'tableau') {
    const idx = state.cells.findIndex((c) => c === null);
    if (idx >= 0 && canMove(state, src, { kind: 'cell', idx })) return { kind: 'cell', idx };
  }
  return null;
}

function selectedCards(state: FreeCellState, sel: Source | null): CardData[] {
  if (!sel) return [];
  if (sel.kind === 'cell') {
    const c = state.cells[sel.idx];
    return c ? [c] : [];
  }
  return state.columns[sel.col].slice(sel.index);
}

interface BoardProps {
  game: FreeCellState;
  width: number;
  height: number;
  skin: ArcadeSkin;
  selection: Source | null;
  lastMoved: string[];
  shakeIds: string[];
  shake: Animated.Value;
  completeLabel: string;
  celebrate: (label: string) => void;
  onCardPress: (id: string) => void;
  onColumnPress: (col: number) => void;
  onCellPress: (idx: number) => void;
  onFoundationPress: () => void;
  drag: CardDrag<Source, DropTarget>;
  registry: ViewRegistry;
}

const COL_TARGETS: DropTarget[] = Array.from({ length: COLUMN_COUNT }, (_, col) => ({
  kind: 'tableau',
  col,
}));
const CELL_TARGETS: DropTarget[] = Array.from({ length: CELL_COUNT }, (_, idx) => ({
  kind: 'cell',
  idx,
}));
const FOUNDATION_TARGETS: DropTarget[] = SUIT_ORDER.map((_, f) => ({ kind: 'foundation', f }));

const FreeCellBoard = React.memo(function FreeCellBoard({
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
  onCellPress,
  onFoundationPress,
  drag,
  registry,
}: BoardProps) {
  const lay = useMemo(() => freeCellLayout(width, height), [width, height]);
  const { m } = lay;

  const fullPiles = game.foundations.filter((f) => f.length === 13).length;
  const prevFull = useRef(fullPiles);
  useEffect(() => {
    if (fullPiles > prevFull.current) celebrate(completeLabel);
    prevFull.current = fullPiles;
  }, [fullPiles, celebrate, completeLabel]);

  const sprites = useMemo(() => {
    const moved = new Set(lastMoved);
    const selIds = new Set(selectedCards(game, selection).map((c) => c.id));
    const out: { card: CardData; x: number; y: number; z: number; delay: number }[] = [];
    game.columns.forEach((col, c) => {
      const ys = columnOffsets(col, m, lay.tableauH);
      col.forEach((card, i) =>
        out.push({ card, x: lay.colX(c), y: lay.tableauY + ys[i], z: i + 1, delay: c * 35 + i * 30 })
      );
    });
    game.cells.forEach((card, idx) => {
      if (card) out.push({ card, x: lay.colX(idx), y: 0, z: 1, delay: 0 });
    });
    game.foundations.forEach((pile, f) =>
      pile.forEach((card, i) => out.push({ card, x: lay.colX(CELL_COUNT + f), y: 0, z: i + 1, delay: 0 }))
    );
    return out
      .map((s) => ({ ...s, z: s.z + (moved.has(s.card.id) ? 500 : 0), selected: selIds.has(s.card.id) }))
      .sort((a, b) => a.z - b.z);
  }, [game, lay, m, lastMoved, selection]);

  const shaking = useMemo(() => new Set(shakeIds), [shakeIds]);
  const originX = Math.round(width / 2 - m.width / 2);

  const columnYs = useMemo(
    () => game.columns.map((col) => columnOffsets(col, m, lay.tableauH)),
    [game.columns, m, lay.tableauH]
  );

  // Touch down on a card: carry it with the run on top of it, or a free-cell card.
  const onCardPressIn = useCallback(
    (id: string, view: ViewRef) => {
      const loc = locate(game, id);
      if (!loc || loc.kind === 'foundation') return;
      if (loc.kind === 'cell') {
        const card = game.cells[loc.idx];
        if (card) drag.arm({ source: loc, cards: [card] }, view);
        return;
      }
      const col = game.columns[loc.col];
      const cards = col.slice(loc.index);
      if (!isAltRun(cards)) return;
      const ys = columnYs[loc.col];
      drag.arm(
        {
          source: loc,
          cards,
          stackOffset: loc.index < col.length - 1 ? ys[loc.index + 1] - ys[loc.index] : m.faceUpOffset,
        },
        view
      );
    },
    [columnYs, drag, game, m.faceUpOffset]
  );

  return (
    <DragArena drag={drag} style={{ width, height }}>
      {Array.from({ length: CELL_COUNT }, (_, idx) => (
        <CardSlot
          key={`cell${idx}`}
          x={lay.colX(idx)}
          y={0}
          width={m.width}
          height={m.height}
          skin={skin}
          highlight={!!selection && game.cells[idx] === null}
          onPress={() => onCellPress(idx)}
        />
      ))}
      {SUIT_ORDER.map((suit, f) => (
        <CardSlot
          key={`f${suit}`}
          x={lay.colX(CELL_COUNT + f)}
          y={0}
          width={m.width}
          height={m.height}
          skin={skin}
          label={SUIT_SYMBOLS[suit]}
          onPress={onFoundationPress}
        />
      ))}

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
                  borderColor: selection ? skin.accent : skin.border,
                  backgroundColor: skin.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.45)',
                },
              ]}
            />
          )}
        </Pressable>
      ))}

      {sprites.map((s) => (
        <CardSprite
          key={s.card.id}
          card={s.card}
          x={s.x}
          y={s.y}
          z={s.z + 10}
          width={m.width}
          height={m.height}
          originX={originX}
          originY={lay.tableauY}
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

      {/* Invisible markers so the demo can spotlight free cells and home piles */}
      {Array.from({ length: CELL_COUNT + SUIT_ORDER.length }, (_, k) => (
        <View
          key={`mark${k}`}
          ref={registry.tag(k < CELL_COUNT ? `cell${k}` : `found${k - CELL_COUNT}`)}
          collapsable={false}
          pointerEvents="none"
          style={[styles.abs, { left: lay.colX(k), top: 0, width: m.width, height: m.height }]}
        />
      ))}

      {/* Drop piles: columns land just below their last card, cells and foundations on top */}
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
            target={COL_TARGETS[c]}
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
      {CELL_TARGETS.map((t, idx) => (
        <DropZone
          key={`dropcell${idx}`}
          drag={drag}
          id={`cell${idx}`}
          target={t}
          highlightColor={skin.accent}
          style={[
            styles.abs,
            styles.dropLayer,
            { left: lay.colX(idx), top: 0, width: m.width, height: m.height },
          ]}
        />
      ))}
      {FOUNDATION_TARGETS.map((t, f) => (
        <DropZone
          key={`dropf${f}`}
          drag={drag}
          id={`found${f}`}
          target={t}
          highlightColor={skin.accent}
          style={[
            styles.abs,
            styles.dropLayer,
            { left: lay.colX(CELL_COUNT + f), top: 0, width: m.width, height: m.height },
          ]}
        />
      ))}
    </DragArena>
  );
});

export default function FreeCellScreen() {
  const skin = useArcadeSkin('freecell');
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

  const [game, setGame] = useState<FreeCellState>(() => createFreeCellGame());
  const [selection, setSelection] = useState<Source | null>(null);
  const [lastMoved, setLastMoved] = useState<string[]>([]);
  const [shakeIds, setShakeIds] = useState<string[]>([]);
  const [shake] = useState(() => new Animated.Value(0));
  const latestGame = useRef(game);
  useEffect(() => {
    latestGame.current = game;
  }, [game]);

  const newGame = useCallback(() => {
    setGame(createFreeCellGame());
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

  /** Play a move on state `game` (the current one, or the latest for the demo). */
  const moveFrom = useCallback(
    (game: FreeCellState, src: Source, target: Target) => {
      const ids = selectedCards(game, src).map((c) => c.id);
      setSelection(null);
      if (!canMove(game, src, target)) {
        shakeCards(ids);
        return;
      }
      const next = applyMove(game, src, target);
      triggerHaptic('light');
      setGame(next);
      setLastMoved(ids);
      if (isWon(next)) {
        const score = freeCellScore(next);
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
      } else if (!hasLegalMove(next)) {
        setResult({
          outcome: 'loss',
          title: L('No moves left', 'لا توجد حركات متبقية'),
          timeSec: secondsRef.current,
          stats: [
            { label: L('Home', 'المؤسسة'), value: `${foundationCount(next)}/52` },
            { label: L('Moves', 'الحركات'), value: String(next.moves) },
          ],
        });
      }
    },
    [L, shakeCards, triggerHaptic]
  );
  const tryMove = useCallback(
    (src: Source, target: Target) => moveFrom(game, src, target),
    [game, moveFrom]
  );

  const drag = useCardDrag<Source, DropTarget>({
    enabled: !result,
    canDrop: (p, to) => canDropOn(game, p.source, to),
    onDrop: (p, to) => tryMove(p.source, to),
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
      if (!selection) {
        if (loc.kind === 'cell') {
          setSelection(loc);
          triggerHaptic('light');
        } else if (loc.kind === 'tableau' && isAltRun(game.columns[loc.col].slice(loc.index))) {
          setSelection(loc);
          triggerHaptic('light');
        } else {
          shakeCards([id]);
        }
        return;
      }
      const tappedAgain =
        (loc.kind === 'cell' && selection.kind === 'cell' && loc.idx === selection.idx) ||
        (loc.kind === 'tableau' &&
          selection.kind === 'tableau' &&
          loc.col === selection.col &&
          loc.index === selection.index);
      if (tappedAgain) {
        // Tap the selected card again: send it to the best pile (like Solitaire).
        const to = autoTarget(game, selection);
        if (to) tryMove(selection, to);
        else setSelection(null);
        return;
      }
      if (loc.kind === 'tableau' && selection.kind === 'tableau' && loc.col === selection.col) {
        if (isAltRun(game.columns[loc.col].slice(loc.index))) {
          setSelection(loc);
          triggerHaptic('light');
        } else {
          setSelection(null);
        }
        return;
      }
      const target: Target =
        loc.kind === 'tableau'
          ? { kind: 'tableau', col: loc.col }
          : loc.kind === 'cell'
            ? { kind: 'cell', idx: loc.idx }
            : { kind: 'foundation' };
      tryMove(selection, target);
    },
    [game, result, selection, shakeCards, triggerHaptic, tryMove]
  );

  const onColumnPress = useCallback(
    (c: number) => {
      if (result || !selection) return;
      if (selection.kind === 'tableau' && selection.col === c) setSelection(null);
      else tryMove(selection, { kind: 'tableau', col: c });
    },
    [result, selection, tryMove]
  );

  const onCellPress = useCallback(
    (idx: number) => {
      if (result || !selection) return;
      tryMove(selection, { kind: 'cell', idx });
    },
    [result, selection, tryMove]
  );

  const onFoundationPress = useCallback(() => {
    if (result || !selection) return;
    tryMove(selection, { kind: 'foundation' });
  }, [result, selection, tryMove]);

  // "Watch a demo": a fixed deal whose first moves play by themselves.
  const buildDemo = useCallback((): DemoScript | null => {
    const deal = freeCellDemoDeal();
    const plan = planFreeCellDemo(deal);
    if (plan.length === 0) return null;
    const saved = { game: latestGame.current, selection, lastMoved, result };

    let s = deal;
    const moveSteps: DemoStep[] = plan.map((m) => {
      const moving = cardsFrom(s, m.src);
      const lead = moving[0];
      const ids = moving.map((c) => c.id);
      const after = applyMove(s, m.src, m.to);
      let step: Omit<DemoStep, 'run'>;
      if (m.to.kind === 'cell') {
        const cell = `cell${m.to.idx}`;
        const col = m.src.kind === 'tableau' ? after.columns[m.src.col] : [];
        const freed = col[col.length - 1];
        step = {
          titleEn: 'Use a free cell',
          titleAr: 'استخدم خلية حرة',
          textEn:
            `Park the ${cardName(lead)} in a free cell. Each cell holds one card` +
            (freed ? `, and this uncovers the ${cardName(freed)}.` : '.'),
          textAr:
            `ضع ${cardName(lead)} مؤقتاً في خلية حرة. تتسع كل خلية لورقة واحدة` +
            (freed ? `، وهكذا تنكشف ${cardName(freed)}.` : '.'),
          focus: () => registry.union([...ids, cell]),
        };
      } else if (m.to.kind === 'foundation') {
        const home = `found${SUIT_ORDER.indexOf(lead.suit)}`;
        step = {
          titleEn: 'Send it home',
          titleAr: 'أرسلها إلى المؤسسة',
          textEn:
            lead.rank === 1
              ? `The ${cardName(lead)} starts its home pile. Build each pile up in one suit, from Ace to King.`
              : `The ${cardName(lead)} goes home on its suit's pile, one rank up.`,
          textAr:
            lead.rank === 1
              ? `تبدأ ${cardName(lead)} كومة المؤسسة. ابنِ كل كومة من نوع واحد تصاعدياً من الآس إلى الملك.`
              : `تنتقل ${cardName(lead)} إلى كومة نوعها في المؤسسة، أعلى برتبة واحدة.`,
          focus: () => registry.union([...ids, home]),
        };
      } else {
        const dst = s.columns[m.to.col];
        const onto = dst[dst.length - 1];
        step = {
          titleEn: 'Build down',
          titleAr: 'رتّب تنازلياً',
          textEn: `Put the ${cardName(lead)} on the ${cardName(onto)}: one rank lower and the other colour. That is how columns are built.`,
          textAr: `ضع ${cardName(lead)} على ${cardName(onto)}: أقل برتبة واحدة ومن اللون الآخر. هكذا تُبنى الأعمدة.`,
          focus: () => registry.union([...ids, onto.id]),
        };
      }
      s = after;
      return {
        ...step,
        run: () => {
          const g = latestGame.current;
          if (canMove(g, m.src, m.to)) moveFrom(g, m.src, m.to);
        },
      };
    });

    return {
      setup: () => {
        setDemoActive(true);
        setResult(null);
        setGame(deal);
        setSelection(null);
        setLastMoved([]);
      },
      teardown: () => {
        setGame(saved.game);
        setSelection(saved.selection);
        setLastMoved(saved.lastMoved);
        setResult(saved.result);
        setDemoActive(false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: 'Move all 52 cards to the four home piles, each one suit from Ace to King. Every card is face up, so you can plan ahead.',
          textAr: 'انقل الأوراق الـ52 إلى أكوام المؤسسة الأربع، كل كومة من نوع واحد من الآس حتى الملك. كل الأوراق مكشوفة، فخطّط مسبقاً.',
          focus: () => registry.union(SUIT_ORDER.map((_, f) => `found${f}`)),
          readMs: 4200,
        },
        ...moveSteps,
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'Keep free cells empty when you can: empty cells and columns let you move longer runs at once, shown as Max run. Good luck!',
          textAr: 'أبقِ الخلايا الحرة فارغة قدر الإمكان: الخلايا والأعمدة الفارغة تتيح نقل مجموعات أطول، كما يظهر في أقصى نقل. بالتوفيق!',
        },
      ],
    };
  }, [lastMoved, moveFrom, registry, result, selection]);

  return (
    <ArcadeShell
      game="freecell"
      demo={buildDemo}
      roundKey={roundKey}
      onNewGame={newGame}
      result={result}
      hud={
        <>
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
          <HudChip skin={skin} icon="footsteps-outline" label={L('Moves', 'الحركات')} value={game.moves} />
          <HudChip skin={skin} icon="home-outline" value={`${foundationCount(game)}/52`} />
          <HudChip
            skin={skin}
            icon="git-merge-outline"
            label={L('Max run', 'أقصى نقل')}
            value={maxMovable(game, false)}
          />
        </>
      }
    >
      {({ width, height, celebrate }) => (
        <FreeCellBoard
          key={roundKey}
          game={game}
          width={width}
          height={height}
          skin={skin}
          selection={selection}
          lastMoved={lastMoved}
          shakeIds={shakeIds}
          shake={shake}
          completeLabel={L('Suit home!', 'اكتمل النوع!')}
          celebrate={celebrate}
          onCardPress={onCardPress}
          onColumnPress={onColumnPress}
          onCellPress={onCellPress}
          onFoundationPress={onFoundationPress}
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
});
