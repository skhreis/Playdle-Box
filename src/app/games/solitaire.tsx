import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GameBackground } from '../../components/GameBackground';
import * as ScreenOrientation from 'expo-screen-orientation';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useLanguage } from '../../context/LanguageContext';
import { usePlayer } from '../../context/PlayerContext';
import { useAds } from '../../context/AdContext';
import { formatTime } from '../../components/GameHeader';
import { CardData, PlayingCard, SUIT_SYMBOLS } from '../../components/PlayingCard';
import { VictoryModal } from '../../components/VictoryModal';
import { TutorialModal, useTutorial } from '../../components/TutorialModal';
import { NeedHintsModal } from '../../components/NeedHintsModal';
import { DopamineBurst, DopamineEvent } from '../../components/DopamineBurst';
import { DemoScript, DemoStep, rectIn, useGameDemo } from '../../components/GameDemo';
import { rankLabel } from '../../components/cards';
import {
  applySolitaireDemoMove,
  planSolitaireDemo,
  solitaireDemoDeal,
} from '../../games/solitaire/demo';
import {
  canAutoComplete,
  canPlaceOnFoundation,
  canPlaceOnTableau,
  createSolitaireGame,
  drawFromStock,
  findSolitaireHint,
  isSolitaireWon,
  moveFoundationToTableau,
  moveTableauToFoundation,
  moveTableauToTableau,
  moveWasteToFoundation,
  moveWasteToTableau,
  SolitaireHint,
  SolitaireState,
  stepAutoComplete,
  tryAutoMoveTableau,
  tryAutoMoveWaste,
} from '../../games/solitaire/engine';
import { COLORS, RADIUS, SHADOWS } from '../../theme';

type Selection =
  | { type: 'waste' }
  | { type: 'foundation'; index: number }
  | { type: 'tableau'; col: number; cardIndex: number }
  | null;

type DropTarget =
  | { type: 'foundation'; index: number }
  | { type: 'tableau'; index: number };

interface ActiveDrag {
  source: { type: 'waste' } | { type: 'tableau'; col: number; cardIndex: number };
  cards: CardData[];
  originX: number;
  originY: number;
  stackOffset: number;
}

type HitResult =
  | { kind: 'stock' }
  | { kind: 'waste'; originX: number; originY: number }
  | { kind: 'foundation'; index: number }
  | { kind: 'empty_tableau'; col: number }
  | {
      kind: 'tableau_card';
      col: number;
      cardIndex: number;
      originX: number;
      originY: number;
      stackOffset: number;
      cards: CardData[];
    }
  | null;

interface ArenaHandlers {
  hitTest: (pageX: number, pageY: number) => HitResult;
  onTapHit: (hit: HitResult) => void;
  onStartDrag: (hit: HitResult) => boolean;
  onMoveDrag: (dx: number, dy: number) => void;
  onEndDrag: (dx: number, dy: number) => void;
}

let activeArenaHandlers: ArenaHandlers | null = null;

function createArenaPanResponder() {
  let downHit: HitResult = null;
  let isDragging = false;
  let lastDx = 0;
  let lastDy = 0;

  const finish = () => {
    if (isDragging) {
      isDragging = false;
      // Legality is checked ONLY here — after the player lets go.
      activeArenaHandlers?.onEndDrag(lastDx, lastDy);
    }
    downHit = null;
  };

  return PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponderCapture: () => true,
    // Never let anything (scroll, browser, parent) steal the gesture mid-drag
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: (evt) => {
      isDragging = false;
      lastDx = 0;
      lastDy = 0;
      downHit = activeArenaHandlers?.hitTest(evt.nativeEvent.pageX, evt.nativeEvent.pageY) ?? null;
    },
    onPanResponderMove: (_, gs) => {
      if (!downHit) return;
      lastDx = gs.dx;
      lastDy = gs.dy;
      if (!isDragging && (Math.abs(gs.dx) > 6 || Math.abs(gs.dy) > 6)) {
        const started = activeArenaHandlers?.onStartDrag(downHit) ?? false;
        if (started) {
          isDragging = true;
        }
      }
      if (isDragging) {
        // Free movement anywhere on screen — no legality checks while dragging
        activeArenaHandlers?.onMoveDrag(gs.dx, gs.dy);
      }
    },
    onPanResponderRelease: (_, gs) => {
      if (isDragging) {
        lastDx = gs.dx;
        lastDy = gs.dy;
        finish();
      } else {
        activeArenaHandlers?.onTapHit(downHit);
        downHit = null;
      }
    },
    onPanResponderTerminate: () => {
      finish();
    },
  });
}

export default function SolitaireScreen() {
  const tutorial = useTutorial('solitaire');
  const router = useRouter();
  const { width: winW, height: winH } = useWindowDimensions();
  const { t, isRTL } = useLanguage();
  const {
    state: playerState,
    solitaireSkin,
    recordGameStart,
    recordGameWin,
    consumeHint,
    claimHintAdReward,
    triggerHaptic,
  } = usePlayer();
  const { recordGameCompleted, maybeShowInterstitial, showRewardedAd } = useAds();

  const [drawCount, setDrawCount] = useState<1 | 3>(1);
  const [game, setGame] = useState<SolitaireState>(() => createSolitaireGame(1));
  const [history, setHistory] = useState<SolitaireState[]>([]);
  const [selection, setSelection] = useState<Selection>(null);
  const [hint, setHint] = useState<SolitaireHint | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [won, setWon] = useState(false);
  const [autoCompleting, setAutoCompleting] = useState(false);
  const [needHintsOpen, setNeedHintsOpen] = useState(false);
  const [dopamine, setDopamine] = useState<DopamineEvent | null>(null);
  // True while "watch a demo" plays its fixed deal (no timer, stats or rewards).
  const [demoActive, setDemoActive] = useState(false);

  // Live arena dimensions & screen origin
  const [arena, setArena] = useState(() => ({ w: winW, h: Math.max(260, winH - 52) }));
  const arenaViewRef = useRef<any>(null);
  const arenaOriginRef = useRef({ x: 0, y: 52 });

  // 60fps Free-Drag & Spring-Return state
  const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null);
  const [hoveredTarget, setHoveredTarget] = useState<DropTarget | null>(null);
  const hoveredKeyRef = useRef<string | null>(null);
  const [dragXY] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));
  const [dragScale] = useState(() => new Animated.Value(1));
  const [arenaResponder] = useState(() => createArenaPanResponder());

  const activeDragRef = useRef<ActiveDrag | null>(null);
  const returningRef = useRef(false);
  const gameRef = useRef(game);
  const foundationStreakRef = useRef(0);
  const dopamineIdRef = useRef(0);

  // Unlock orientation so Solitaire works smoothly in BOTH portrait & landscape
  useEffect(() => {
    if (Platform.OS === 'web') return;
    ScreenOrientation.unlockAsync().catch(() => {});
  }, []);

  useEffect(() => {
    gameRef.current = game;
  }, [game]);

  const startedRef = useRef(false);
  useEffect(() => {
    if (!startedRef.current) {
      startedRef.current = true;
      recordGameStart('solitaire');
    }
  }, [recordGameStart]);

  useEffect(() => {
    if (won || demoActive) return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [won, demoActive]);

  const triggerDopamine = useCallback((label: string, color?: string) => {
    dopamineIdRef.current += 1;
    setDopamine({ id: dopamineIdRef.current, label, color });
  }, []);

  const checkWin = useCallback(
    (next: SolitaireState, prev: SolitaireState) => {
      const prevFCount = prev.foundations.reduce((s, f) => s + f.length, 0);
      const nextFCount = next.foundations.reduce((s, f) => s + f.length, 0);
      if (nextFCount > prevFCount) {
        foundationStreakRef.current += 1;
        const completedSuitIdx = next.foundations.findIndex(
          (f, i) => f.length === 13 && prev.foundations[i].length < 13
        );
        if (completedSuitIdx !== -1) {
          const suit = next.foundations[completedSuitIdx][0].suit;
          triggerHaptic('success');
          triggerDopamine(`${t('solitaireSuitComplete')} ${SUIT_SYMBOLS[suit]}!`, solitaireSkin.accent);
        } else if (foundationStreakRef.current === 3) {
          triggerHaptic('medium');
          triggerDopamine(t('solitaireNiceStreak'), COLORS.gold);
        }
      } else {
        foundationStreakRef.current = 0;
      }

      if (isSolitaireWon(next) && !demoActive) {
        setWon(true);
        setAutoCompleting(false);
        triggerHaptic('success');
        recordGameWin('solitaire', {
          timeSec: seconds,
          score: next.score + 200,
          coins: 50,
          xp: 45,
        });
        recordGameCompleted();
      }
    },
    [
      t,
      demoActive,
      recordGameCompleted,
      recordGameWin,
      seconds,
      solitaireSkin.accent,
      triggerDopamine,
      triggerHaptic,
    ]
  );

  useEffect(() => {
    if (!autoCompleting || won) return;
    const id = setTimeout(() => {
      const next = stepAutoComplete(game);
      if (next) {
        setGame(next);
        triggerHaptic('light');
        checkWin(next, game);
      } else {
        setAutoCompleting(false);
      }
    }, 75);
    return () => clearTimeout(id);
  }, [autoCompleting, checkWin, game, triggerHaptic, won]);

  const startNew = (newDraw: 1 | 3 = drawCount) => {
    setDrawCount(newDraw);
    setGame(createSolitaireGame(newDraw));
    setHistory([]);
    setSelection(null);
    setHint(null);
    setSeconds(0);
    setWon(false);
    setAutoCompleting(false);
    setActiveDrag(null);
    activeDragRef.current = null;
    returningRef.current = false;
    foundationStreakRef.current = 0;
    if (!demoActive) recordGameStart('solitaire');
  };

  const applyMove = useCallback(
    (next: SolitaireState | null) => {
      if (!next) return false;
      const prev = gameRef.current;
      setHistory((h) => [...h.slice(-24), prev]);
      setGame(next);
      setSelection(null);
      setHint(null);
      triggerHaptic('light');
      checkWin(next, prev);
      return true;
    },
    [checkWin, triggerHaptic]
  );

  /**
   * Dual-Mode Responsive Solitaire Geometry (Zero scrollbars, maximum card size in BOTH orientations):
   * - PORTRAIT: Edge-to-edge 7 big Tableau columns below Stock/Waste + 4 Foundations.
   * - LANDSCAPE: Full-screen 3-Zone Widescreen (Left Stock/Waste | Center 7 big Tableau | Right 4 Foundations).
   */
  const isLandscape = arena.w > arena.h;

  const layout = useMemo(() => {
    const isWide = arena.w > arena.h;

    if (!isWide) {
      const padX = 5;
      const padY = 6;
      const colGap = 3;
      const availW = Math.max(260, arena.w - padX * 2);

      const cardW = Math.min(104, Math.floor((availW - colGap * 6) / 7));
      const cardH = Math.round(cardW * 1.46);
      const foundW = cardW;
      const foundH = cardH;

      const totalW = 7 * cardW + 6 * colGap;
      const startX = Math.max(padX, Math.floor((arena.w - totalW) / 2));

      const stockPos = { x: startX, y: padY };
      const wastePos = { x: startX + cardW + colGap, y: padY };

      const foundationSlots = Array.from({ length: 4 }, (_, i) => ({
        x: startX + (3 + i) * (cardW + colGap),
        y: padY,
      }));

      const tableauY = padY + cardH + 12;
      const tableauAvailH = Math.max(160, arena.h - tableauY - 6);
      const tableauCols = Array.from({ length: 7 }, (_, i) => ({
        x: startX + i * (cardW + colGap),
        y: tableauY,
      }));

      return {
        cardW,
        cardH,
        foundW,
        foundH,
        tableauAvailH,
        stockPos,
        wastePos,
        tableauCols,
        foundationSlots,
      };
    }

    const padX = 8;
    const padY = 4;
    const colGap = Math.max(4, Math.min(8, Math.floor(arena.w * 0.007)));
    const railGap = Math.max(8, Math.min(14, Math.floor(arena.w * 0.013)));

    const availW = Math.max(360, arena.w - padX * 2);
    const availH = Math.max(220, arena.h - padY * 2);

    const foundGap = 5;
    const maxFoundHByHeight = Math.floor((availH - foundGap * 3) / 4);
    const foundH = Math.min(96, Math.max(46, maxFoundHByHeight));
    const foundW = Math.min(Math.round(foundH / 1.28), Math.floor(availW * 0.115));

    const mainW = availW - foundW - railGap * 2 - colGap * 6;
    const cardWByWidth = Math.floor(mainW / 8);
    const cardHByLeftRail = Math.floor((availH - 8) / 2);
    const cardWByHeight = Math.floor(cardHByLeftRail / 1.38);

    const cardW = Math.min(114, Math.max(44, Math.min(cardWByWidth, cardWByHeight)));
    const cardH = Math.round(cardW * 1.38);

    const totalUsedW = cardW + railGap + (7 * cardW + 6 * colGap) + railGap + foundW;
    const startX = Math.max(padX, Math.floor((arena.w - totalUsedW) / 2));

    const leftX = startX;
    const stockPos = { x: leftX, y: padY };
    const wastePos = { x: leftX, y: padY + cardH + 8 };

    const tableauStartX = leftX + cardW + railGap;
    const tableauCols = Array.from({ length: 7 }, (_, i) => ({
      x: tableauStartX + i * (cardW + colGap),
      y: padY,
    }));

    const rightX = tableauStartX + 7 * cardW + 6 * colGap + railGap;
    const totalFoundH = 4 * foundH + 3 * foundGap;
    const foundStartY = padY + Math.max(0, Math.floor((availH - totalFoundH) / 2));
    const foundationSlots = Array.from({ length: 4 }, (_, i) => ({
      x: rightX,
      y: foundStartY + i * (foundH + foundGap),
    }));

    return {
      cardW,
      cardH,
      foundW,
      foundH,
      tableauAvailH: availH,
      stockPos,
      wastePos,
      tableauCols,
      foundationSlots,
    };
  }, [arena.h, arena.w]);

  const getColumnOffsets = useCallback(
    (col: CardData[]) => {
      if (col.length <= 1) return { offsets: [0], faceUpStep: Math.round(layout.cardH * 0.3) };
      const faceDownCount = col.slice(0, -1).filter((c) => !c.faceUp).length;
      const faceUpCount = col.length - 1 - faceDownCount;

      const idealDown = Math.max(8, Math.round(layout.cardH * 0.14));
      const idealUp = Math.max(22, Math.round(layout.cardH * 0.3));
      const maxStackSpan = Math.max(80, layout.tableauAvailH - layout.cardH - 4);

      let downStep = idealDown;
      let upStep = idealUp;
      const needed = faceDownCount * downStep + faceUpCount * upStep;

      if (needed > maxStackSpan) {
        const ratio = maxStackSpan / needed;
        downStep = Math.max(5, Math.floor(downStep * ratio));
        upStep = Math.max(15, Math.floor(upStep * ratio));
      }

      const offsets: number[] = [];
      let y = 0;
      for (let i = 0; i < col.length; i++) {
        offsets.push(y);
        if (i < col.length - 1) {
          y += col[i].faceUp ? upStep : downStep;
        }
      }
      return { offsets, faceUpStep: upStep };
    },
    [layout.cardH, layout.tableauAvailH]
  );

  const measureArenaOrigin = useCallback(() => {
    const el = arenaViewRef.current;
    if (!el) return;
    if (Platform.OS === 'web' && typeof el.getBoundingClientRect === 'function') {
      const r = el.getBoundingClientRect();
      arenaOriginRef.current = { x: r.left, y: r.top };
      return;
    }
    el.measureInWindow?.((x: number, y: number) => {
      arenaOriginRef.current = { x, y };
    });
  }, []);

  useEffect(() => {
    const id = setTimeout(measureArenaOrigin, 60);
    return () => clearTimeout(id);
  }, [arena.w, arena.h, measureArenaOrigin]);

  /**
   * Forgiving hit-testing for legal drop zones (+34px horizontal, +42px vertical)
   */
  const findBestDropTarget = useCallback(
    (cardCenterX: number, cardCenterY: number, drag: ActiveDrag): DropTarget | null => {
      const cur = gameRef.current;
      const leadCard = drag.cards[0];
      const padX = Math.max(32, Math.round(layout.cardW * 0.65));
      const padY = 44;

      let bestTarget: DropTarget | null = null;
      let bestDist = Infinity;

      if (drag.cards.length === 1) {
        layout.foundationSlots.forEach((slot, fIdx) => {
          if (!canPlaceOnFoundation(leadCard, cur.foundations[fIdx])) return;
          const inBox =
            cardCenterX >= slot.x - padX &&
            cardCenterX <= slot.x + layout.foundW + padX &&
            cardCenterY >= slot.y - padY &&
            cardCenterY <= slot.y + layout.foundH + padY;
          if (!inBox) return;
          const cx = slot.x + layout.foundW / 2;
          const cy = slot.y + layout.foundH / 2;
          const dist = Math.hypot(cardCenterX - cx, cardCenterY - cy);
          if (dist < bestDist) {
            bestDist = dist;
            bestTarget = { type: 'foundation', index: fIdx };
          }
        });
      }

      layout.tableauCols.forEach((slot, colIdx) => {
        if (drag.source.type === 'tableau' && drag.source.col === colIdx) return;
        if (!canPlaceOnTableau(leadCard, cur.tableau[colIdx])) return;
        const inBox =
          cardCenterX >= slot.x - padX &&
          cardCenterX <= slot.x + layout.cardW + padX &&
          cardCenterY >= slot.y - padY &&
          cardCenterY <= slot.y + layout.tableauAvailH + padY;
        if (!inBox) return;
        const cx = slot.x + layout.cardW / 2;
        const dist = Math.abs(cardCenterX - cx);
        if (dist < bestDist) {
          bestDist = dist;
          bestTarget = { type: 'tableau', index: colIdx };
        }
      });

      return bestTarget;
    },
    [layout]
  );

  // Register live arena gesture handlers (single permanent PanResponder — NEVER fidgets or resets!)
  useEffect(() => {
    activeArenaHandlers = {
      hitTest: (pageX: number, pageY: number): HitResult => {
        if (autoCompleting || won || returningRef.current) return null;
        measureArenaOrigin();
        const lx = pageX - arenaOriginRef.current.x;
        const ly = pageY - arenaOriginRef.current.y;
        const cur = gameRef.current;

        // 1. Stock
        if (
          lx >= layout.stockPos.x - 6 &&
          lx <= layout.stockPos.x + layout.cardW + 6 &&
          ly >= layout.stockPos.y - 6 &&
          ly <= layout.stockPos.y + layout.cardH + 6
        ) {
          return { kind: 'stock' };
        }

        // 2. Waste
        if (
          cur.waste.length > 0 &&
          lx >= layout.wastePos.x - 6 &&
          lx <= layout.wastePos.x + layout.cardW + 6 &&
          ly >= layout.wastePos.y - 6 &&
          ly <= layout.wastePos.y + layout.cardH + 6
        ) {
          return { kind: 'waste', originX: layout.wastePos.x, originY: layout.wastePos.y };
        }

        // 3. 4 Foundations
        for (let f = 0; f < 4; f++) {
          const slot = layout.foundationSlots[f];
          if (
            lx >= slot.x - 6 &&
            lx <= slot.x + layout.foundW + 6 &&
            ly >= slot.y - 6 &&
            ly <= slot.y + layout.foundH + 6
          ) {
            return { kind: 'foundation', index: f };
          }
        }

        // 4. 7 Tableau Columns (check top-most card down to bottom-most)
        for (let c = 0; c < 7; c++) {
          const slot = layout.tableauCols[c];
          if (lx < slot.x - 4 || lx > slot.x + layout.cardW + 4) continue;
          const col = cur.tableau[c];
          if (col.length === 0) {
            if (ly >= slot.y - 6 && ly <= slot.y + layout.cardH + 12) {
              return { kind: 'empty_tableau', col: c };
            }
            continue;
          }

          const { offsets, faceUpStep } = getColumnOffsets(col);
          for (let ci = col.length - 1; ci >= 0; ci--) {
            const topY = slot.y + offsets[ci];
            const bottomY =
              ci === col.length - 1 ? topY + layout.cardH : slot.y + offsets[ci + 1];
            if (ly >= topY - 2 && ly <= bottomY + 4) {
              if (!col[ci].faceUp) return null;
              return {
                kind: 'tableau_card',
                col: c,
                cardIndex: ci,
                originX: slot.x,
                originY: topY,
                stackOffset: faceUpStep,
                cards: col.slice(ci),
              };
            }
          }
        }

        return null;
      },

      onTapHit: (hit: HitResult) => {
        if (!hit || autoCompleting || won) {
          setSelection(null);
          return;
        }
        const cur = gameRef.current;

        if (hit.kind === 'stock') {
          const next = drawFromStock(cur);
          if (next !== cur) applyMove(next);
          return;
        }

        if (hit.kind === 'waste') {
          if (selection?.type === 'waste') {
            if (!applyMove(tryAutoMoveWaste(cur))) setSelection(null);
            return;
          }
          setSelection({ type: 'waste' });
          setHint(null);
          triggerHaptic('light');
          return;
        }

        if (hit.kind === 'foundation') {
          if (selection?.type === 'waste') {
            if (applyMove(moveWasteToFoundation(cur, hit.index))) return;
          } else if (selection?.type === 'tableau') {
            if (selection.cardIndex === cur.tableau[selection.col].length - 1) {
              if (applyMove(moveTableauToFoundation(cur, selection.col, hit.index))) return;
            }
          }
          if (cur.foundations[hit.index].length > 0) {
            setSelection({ type: 'foundation', index: hit.index });
            triggerHaptic('light');
          } else {
            setSelection(null);
          }
          return;
        }

        if (hit.kind === 'empty_tableau') {
          if (selection?.type === 'waste') {
            applyMove(moveWasteToTableau(cur, hit.col));
          } else if (selection?.type === 'foundation') {
            applyMove(moveFoundationToTableau(cur, selection.index, hit.col));
          } else if (selection?.type === 'tableau') {
            applyMove(moveTableauToTableau(cur, selection.col, selection.cardIndex, hit.col));
          }
          setSelection(null);
          return;
        }

        if (hit.kind === 'tableau_card') {
          if (selection) {
            if (selection.type === 'waste') {
              if (applyMove(moveWasteToTableau(cur, hit.col))) return;
            } else if (selection.type === 'foundation') {
              if (applyMove(moveFoundationToTableau(cur, selection.index, hit.col))) return;
            } else if (selection.type === 'tableau') {
              if (selection.col === hit.col && selection.cardIndex === hit.cardIndex) {
                if (!applyMove(tryAutoMoveTableau(cur, hit.col, hit.cardIndex))) {
                  setSelection(null);
                }
                return;
              }
              if (applyMove(moveTableauToTableau(cur, selection.col, selection.cardIndex, hit.col))) {
                return;
              }
            }
          }
          setSelection({ type: 'tableau', col: hit.col, cardIndex: hit.cardIndex });
          setHint(null);
          triggerHaptic('light');
        }
      },

      onStartDrag: (hit: HitResult): boolean => {
        if (!hit || autoCompleting || won || returningRef.current) return false;
        const cur = gameRef.current;

        if (hit.kind === 'waste' && cur.waste.length > 0) {
          const drag: ActiveDrag = {
            source: { type: 'waste' },
            cards: [cur.waste[cur.waste.length - 1]],
            originX: hit.originX,
            originY: hit.originY,
            stackOffset: Math.round(layout.cardH * 0.25),
          };
          activeDragRef.current = drag;
          dragXY.setValue({ x: drag.originX, y: drag.originY });
          Animated.spring(dragScale, {
            toValue: 1.07,
            friction: 7,
            tension: 180,
            useNativeDriver: Platform.OS !== 'web',
          }).start();
          setActiveDrag(drag);
          setSelection(null);
          setHint(null);
          triggerHaptic('light');
          return true;
        }

        if (hit.kind === 'tableau_card') {
          const drag: ActiveDrag = {
            source: { type: 'tableau', col: hit.col, cardIndex: hit.cardIndex },
            cards: hit.cards,
            originX: hit.originX,
            originY: hit.originY,
            stackOffset: hit.stackOffset,
          };
          activeDragRef.current = drag;
          dragXY.setValue({ x: drag.originX, y: drag.originY });
          Animated.spring(dragScale, {
            toValue: 1.07,
            friction: 7,
            tension: 180,
            useNativeDriver: Platform.OS !== 'web',
          }).start();
          setActiveDrag(drag);
          setSelection(null);
          setHint(null);
          triggerHaptic('light');
          return true;
        }

        return false;
      },

      onMoveDrag: (dx: number, dy: number) => {
        const drag = activeDragRef.current;
        if (!drag || returningRef.current) return;
        // Pure free movement: the card follows the finger ANYWHERE on screen.
        // No legality checks, no snapping, no returning until the player lets go.
        dragXY.setValue({ x: drag.originX + dx, y: drag.originY + dy });

        // Highlight the legal slot the card would land in if released here
        const target = findBestDropTarget(
          drag.originX + dx + layout.cardW / 2,
          drag.originY + dy + layout.cardH / 2,
          drag
        );
        const key = target ? `${target.type}:${target.index}` : null;
        if (key !== hoveredKeyRef.current) {
          hoveredKeyRef.current = key;
          setHoveredTarget(target);
        }
      },

      onEndDrag: (dx: number, dy: number) => {
        const drag = activeDragRef.current;
        if (!drag || returningRef.current) return;
        hoveredKeyRef.current = null;
        setHoveredTarget(null);

        const dropCenterX = drag.originX + dx + layout.cardW / 2;
        const dropCenterY = drag.originY + dy + layout.cardH / 2;
        const target = findBestDropTarget(dropCenterX, dropCenterY, drag);
        const useNative = Platform.OS !== 'web';

        if (target) {
          // Valid drop -> smoothly glide into the target slot, then commit move
          returningRef.current = true;
          const cur = gameRef.current;
          let destX = drag.originX;
          let destY = drag.originY;
          if (target.type === 'foundation') {
            destX = layout.foundationSlots[target.index].x;
            destY = layout.foundationSlots[target.index].y;
          } else {
            const colSlot = layout.tableauCols[target.index];
            const col = cur.tableau[target.index];
            const { offsets, faceUpStep } = getColumnOffsets(col);
            destX = colSlot.x;
            destY = col.length === 0 ? colSlot.y : colSlot.y + offsets[col.length - 1] + faceUpStep;
          }

          Animated.parallel([
            Animated.timing(dragXY, {
              toValue: { x: destX, y: destY },
              duration: 110,
              easing: Easing.out(Easing.quad),
              useNativeDriver: useNative,
            }),
            Animated.timing(dragScale, {
              toValue: 1,
              duration: 110,
              useNativeDriver: useNative,
            }),
          ]).start(() => {
            returningRef.current = false;
            activeDragRef.current = null;
            setActiveDrag(null);
            dragScale.setValue(1);

            const latest = gameRef.current;
            if (drag.source.type === 'waste') {
              if (target.type === 'foundation') {
                applyMove(moveWasteToFoundation(latest, target.index));
              } else {
                applyMove(moveWasteToTableau(latest, target.index));
              }
            } else {
              if (target.type === 'foundation') {
                applyMove(moveTableauToFoundation(latest, drag.source.col, target.index));
              } else {
                applyMove(
                  moveTableauToTableau(latest, drag.source.col, drag.source.cardIndex, target.index)
                );
              }
            }
          });
          return;
        }

        // Invalid drop -> visibly glide back to the card's original slot and restore it!
        returningRef.current = true;
        triggerHaptic('light');
        Animated.parallel([
          Animated.timing(dragXY, {
            toValue: { x: drag.originX, y: drag.originY },
            duration: 220,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: useNative,
          }),
          Animated.timing(dragScale, {
            toValue: 1,
            duration: 220,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: useNative,
          }),
        ]).start(() => {
          returningRef.current = false;
          activeDragRef.current = null;
          setActiveDrag(null);
          dragScale.setValue(1);
        });
      },
    };

    return () => {
      activeArenaHandlers = null;
    };
  }, [
    applyMove,
    autoCompleting,
    dragScale,
    dragXY,
    findBestDropTarget,
    getColumnOffsets,
    layout,
    measureArenaOrigin,
    selection,
    triggerHaptic,
    won,
  ]);

  /**
   * Window rectangle around demo targets: card ids (wherever they are now in
   * the latest game), 'stock', 'waste' or 'found:<index>'.
   */
  const demoRect = useCallback(
    (keys: string[]) => {
      const g = gameRef.current;
      const boxes: { x: number; y: number; w: number; h: number }[] = [];
      const card = (x: number, y: number) => boxes.push({ x, y, w: layout.cardW, h: layout.cardH });
      const found = (f: number) => {
        const s = layout.foundationSlots[f];
        boxes.push({ x: s.x, y: s.y, w: layout.foundW, h: layout.foundH });
      };
      for (const k of keys) {
        if (k === 'stock') card(layout.stockPos.x, layout.stockPos.y);
        else if (k === 'waste') card(layout.wastePos.x, layout.wastePos.y);
        else if (k.startsWith('found:')) found(Number(k.slice(6)));
        else if (g.waste[g.waste.length - 1]?.id === k) card(layout.wastePos.x, layout.wastePos.y);
        else {
          const f = g.foundations.findIndex((p) => p[p.length - 1]?.id === k);
          if (f >= 0) {
            found(f);
            continue;
          }
          g.tableau.forEach((col, c) => {
            const i = col.findIndex((cd) => cd.id === k);
            if (i < 0) return;
            const slot = layout.tableauCols[c];
            card(slot.x, slot.y + getColumnOffsets(col).offsets[i]);
          });
        }
      }
      if (boxes.length === 0) return Promise.resolve(null);
      const x = Math.min(...boxes.map((b) => b.x));
      const y = Math.min(...boxes.map((b) => b.y));
      const right = Math.max(...boxes.map((b) => b.x + b.w));
      const bottom = Math.max(...boxes.map((b) => b.y + b.h));
      return rectIn(arenaViewRef.current, x, y, right - x, bottom - y);
    },
    [getColumnOffsets, layout]
  );

  // "Watch a demo": a fixed Draw 1 deal whose first moves play by themselves.
  const buildDemo = useCallback((): DemoScript | null => {
    const deal = solitaireDemoDeal();
    const plan = planSolitaireDemo(deal);
    if (plan.length === 0) return null;
    const saved = {
      game: gameRef.current,
      history,
      selection,
      hint,
      autoCompleting,
      streak: foundationStreakRef.current,
    };
    const name = (c: CardData) => `${rankLabel(c.rank)}${SUIT_SYMBOLS[c.suit]}`;

    let s = deal;
    const moveSteps: DemoStep[] = [];
    for (const m of plan) {
      const before = s;
      const next = applySolitaireDemoMove(s, m);
      if (!next) break;
      s = next;
      const run = () => {
        const moved = applySolitaireDemoMove(gameRef.current, m);
        if (moved) applyMove(moved);
      };
      if (m.kind === 'column') {
        const moving = before.tableau[m.from].slice(m.index);
        const onto = before.tableau[m.to][before.tableau[m.to].length - 1];
        const reveals = m.index > 0;
        const ids = [...moving.map((c) => c.id), onto.id];
        moveSteps.push({
          titleEn: 'Build down',
          titleAr: 'رتّب تنازلياً',
          textEn:
            `Move the ${name(moving[0])} onto the ${name(onto)}: one rank lower and the other colour.` +
            (reveals ? ' This turns over a hidden card.' : ''),
          textAr:
            `انقل ${name(moving[0])} إلى ${name(onto)}: أقل منها برتبة ومن اللون الآخر.` +
            (reveals ? ' وهكذا تنكشف ورقة مخفية.' : ''),
          focus: () => demoRect(ids),
          run,
        });
      } else if (m.kind === 'draw') {
        moveSteps.push({
          titleEn: 'Draw from the stock',
          titleAr: 'اسحب من الكومة',
          textEn: 'No more good column moves? Tap the stock to turn over a card, then play it on a column or a foundation.',
          textAr: 'لا توجد حركات جيدة في الأعمدة؟ اضغط الكومة لقلب ورقة، ثم العبها على عمود أو على المؤسسة.',
          focus: () => demoRect(['stock', 'waste']),
          run,
        });
      } else {
        const ace =
          m.kind === 'wasteAce'
            ? before.waste[before.waste.length - 1]
            : before.tableau[m.col][before.tableau[m.col].length - 1];
        moveSteps.push({
          titleEn: 'Aces go up',
          titleAr: 'الآس إلى المؤسسة',
          textEn: `Send the ${name(ace)} to a foundation. Each one starts with an Ace, then 2, 3 and up in the same suit.`,
          textAr: `أرسل ${name(ace)} إلى المؤسسة. تبدأ كل كومة بالآس، ثم 2 و3 تصاعدياً من النوع نفسه.`,
          focus: () => demoRect([ace.id, `found:${m.f}`]),
          run,
        });
      }
    }

    return {
      setup: () => {
        setDemoActive(true);
        setGame(deal);
        setHistory([]);
        setSelection(null);
        setHint(null);
        setAutoCompleting(false);
        foundationStreakRef.current = 0;
      },
      teardown: () => {
        setGame(saved.game);
        setHistory(saved.history);
        setSelection(saved.selection);
        setHint(saved.hint);
        setAutoCompleting(saved.autoCompleting);
        foundationStreakRef.current = saved.streak;
        setDemoActive(false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: 'Build the four foundations, each one suit from Ace up to King. You win when all 52 cards are there.',
          textAr: 'رتّب أكوام المؤسسة الأربع، كل كومة من نوع واحد من الآس حتى الملك. تفوز حين تصل الأوراق الـ52 كلها إليها.',
          focus: () => demoRect(['found:0', 'found:1', 'found:2', 'found:3']),
          readMs: 4200,
        },
        ...moveSteps,
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'Turn over hidden cards early, and save empty columns for Kings. Stuck? Use Undo or a Hint. Good luck!',
          textAr: 'اكشف الأوراق المخفية مبكراً، واترك الأعمدة الفارغة للملوك. علقت؟ استخدم التراجع أو التلميح. بالتوفيق!',
        },
      ],
    };
  }, [applyMove, autoCompleting, demoRect, hint, history, selection]);

  const demo = useGameDemo(buildDemo, solitaireSkin.accent);

  const handleUndo = () => {
    if (history.length === 0 || autoCompleting || won) return;
    const prev = history[history.length - 1];
    setGame(prev);
    setHistory((h) => h.slice(0, -1));
    setSelection(null);
    setHint(null);
    triggerHaptic('light');
  };

  const handleHint = () => {
    if (autoCompleting || won) return;
    const found = findSolitaireHint(game);
    if (!found) {
      triggerHaptic('error');
      return;
    }
    if (!consumeHint()) {
      setNeedHintsOpen(true);
      return;
    }
    setHint(found);
    setSelection(null);
    triggerHaptic('medium');
  };

  const handleWatchHintsAd = async () => {
    setNeedHintsOpen(false);
    const ok = await showRewardedAd('Solitaire +2 Hints');
    if (ok) {
      claimHintAdReward();
      triggerHaptic('success');
    }
  };

  const handlePlayAgain = async () => {
    await maybeShowInterstitial('game_complete', 'Solitaire Next Deal');
    startNew(drawCount);
  };

  const handleBackToHub = async () => {
    await maybeShowInterstitial('game_switch', 'Return to Hub');
    router.back();
  };

  const handleArenaLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    if (w > 0 && h > 0 && (Math.abs(w - arena.w) > 2 || Math.abs(h - arena.h) > 2)) {
      setArena({ w, h });
    }
    measureArenaOrigin();
  };

  const showAutoCompleteBtn = canAutoComplete(game) && !autoCompleting;
  const isDarkSkin = solitaireSkin.id === 'sol_neon';

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: solitaireSkin.tableBg }]}
      edges={['left', 'right', 'top', 'bottom']}
    >
      <GameBackground game="solitaire" accent={solitaireSkin.accent} detail={solitaireSkin.slotBorder} baseColor={solitaireSkin.tableBg} />
      <TutorialModal
        game="solitaire"
        title={t('solitaire')}
        accent={solitaireSkin.accent}
        visible={tutorial.visible}
        firstRun={tutorial.firstRun}
        onClose={tutorial.close}
      />
      {/* Compact Responsive HUD (Never overflows in portrait or landscape) */}
      <View style={[styles.hud, isRTL && styles.rowReverse]}>
        <View style={[styles.hudGroup, isRTL && styles.rowReverse]}>
          <Pressable
            onPress={() => {
              triggerHaptic('light');
              router.back();
            }}
            style={styles.hudIconBtn}
            hitSlop={8}
          >
            <Ionicons
              name={isRTL ? 'chevron-forward' : 'chevron-back'}
              size={18}
              color={COLORS.text}
            />
          </Pressable>
          {isLandscape && (
            <Text style={[styles.hudTitle, isDarkSkin && { color: '#FFFFFF' }]}>
              {t('solitaire')}
            </Text>
          )}
          <View style={styles.hudStatPill}>
            <Text style={styles.hudStatText}>{formatTime(seconds)}</Text>
          </View>
          <View style={styles.hudStatPill}>
            <Text style={styles.hudStatText}>
              {isLandscape ? `${t('moves')}: ` : ''}
              {game.moves}
            </Text>
          </View>
          {isLandscape && (
            <View style={styles.hudStatPill}>
              <Text style={styles.hudStatText}>
                {t('score')}: {game.score}
              </Text>
            </View>
          )}
        </View>

        <View style={[styles.hudGroup, isRTL && styles.rowReverse]}>
          {showAutoCompleteBtn && (
            <Pressable
              onPress={() => setAutoCompleting(true)}
              style={[styles.hudAutoBtn, { backgroundColor: solitaireSkin.accentDark }]}
            >
              <Ionicons name="flash" size={14} color="#FFFFFF" />
              <Text style={styles.hudAutoText}>{t('autoComplete')}</Text>
            </Pressable>
          )}

          <Pressable
            onPress={() => startNew(drawCount === 1 ? 3 : 1)}
            style={[styles.hudModePill, { backgroundColor: solitaireSkin.accent }]}
          >
            <Text style={styles.hudModeText}>
              {drawCount === 1 ? t('draw1') : t('draw3')}
            </Text>
          </Pressable>

          <Pressable
            onPress={handleUndo}
            disabled={history.length === 0 || won}
            style={[styles.hudIconBtn, (history.length === 0 || won) && { opacity: 0.4 }]}
          >
            <Ionicons name="arrow-undo" size={16} color={COLORS.text} />
          </Pressable>

          <Pressable
            onPress={() => {
              triggerHaptic('light');
              tutorial.open();
            }}
            accessibilityRole="button"
            accessibilityLabel={isRTL ? 'طريقة اللعب' : 'How to play'}
            style={styles.hudIconBtn}
          >
            <Ionicons name="help" size={17} color={solitaireSkin.accentDark} />
          </Pressable>

          {!demo.running && (
            <Pressable
              onPress={() => {
                triggerHaptic('light');
                demo.start();
              }}
              accessibilityRole="button"
              accessibilityLabel={isRTL ? 'شاهد عرضاً توضيحياً' : 'Watch a demo'}
              style={styles.hudIconBtn}
            >
              <Ionicons name="play" size={16} color={solitaireSkin.accentDark} />
            </Pressable>
          )}

          <Pressable onPress={handleHint} style={styles.hudHintBtn}>
            <Ionicons name="bulb" size={14} color={COLORS.goldDark} />
            <Text style={styles.hudHintText}>{playerState.hints}</Text>
          </Pressable>

          <Pressable
            onPress={() => {
              triggerHaptic('light');
              startNew(drawCount);
            }}
            style={[styles.hudIconBtn, { backgroundColor: solitaireSkin.accent }]}
          >
            <Ionicons name="refresh" size={16} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>

      {/* Single-Responder Free-Drag Arena (60fps, Zero Fidget, Smooth Spring Return) */}
      <View
        ref={arenaViewRef}
        style={styles.arena}
        onLayout={handleArenaLayout}
        {...arenaResponder.panHandlers}
      >
        {/* STOCK */}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: layout.stockPos.x,
            top: layout.stockPos.y,
          }}
        >
          {game.stock.length > 0 ? (
            <PlayingCard
              card={game.stock[game.stock.length - 1]}
              width={layout.cardW}
              height={layout.cardH}
              cardBackColors={solitaireSkin.cardBack}
              cardBackArt={solitaireSkin.cardBackArt}
              highlighted={hint?.sourceType === 'stock'}
            />
          ) : (
            <View
              style={[
                styles.emptySlot,
                {
                  width: layout.cardW,
                  height: layout.cardH,
                  borderColor: solitaireSkin.slotBorder,
                },
                hint?.sourceType === 'stock' && styles.hintSlot,
              ]}
            >
              <Ionicons name="refresh" size={24} color={solitaireSkin.accent} />
            </View>
          )}
        </View>

        {/* WASTE */}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: layout.wastePos.x,
            top: layout.wastePos.y,
          }}
        >
          {game.waste.length > 0 ? (
            <View style={activeDrag?.source.type === 'waste' ? { opacity: 0.18 } : undefined}>
              <PlayingCard
                card={game.waste[game.waste.length - 1]}
                width={layout.cardW}
                height={layout.cardH}
                selected={selection?.type === 'waste'}
                highlighted={hint?.sourceType === 'waste'}
              />
            </View>
          ) : (
            <View
              style={[
                styles.emptySlot,
                {
                  width: layout.cardW,
                  height: layout.cardH,
                  borderColor: solitaireSkin.slotBorder,
                },
              ]}
            />
          )}
        </View>

        {/* 7 TABLEAU COLUMNS */}
        {game.tableau.map((col, colIdx) => {
          const slot = layout.tableauCols[colIdx];
          const isHintTarget =
            hint?.targetType === 'tableau' && hint?.targetIndex === colIdx;
          const isDropHovered =
            hoveredTarget?.type === 'tableau' && hoveredTarget.index === colIdx;
          const { offsets } = getColumnOffsets(col);

          if (col.length === 0) {
            return (
              <View
                key={`col-${colIdx}`}
                pointerEvents="none"
                style={{ position: 'absolute', left: slot.x, top: slot.y }}
              >
                <View
                  style={[
                    styles.emptySlot,
                    {
                      width: layout.cardW,
                      height: layout.cardH,
                      borderColor: solitaireSkin.slotBorder,
                    },
                    isHintTarget && styles.hintSlot,
                    isDropHovered && [
                      styles.dropHoverSlot,
                      { borderColor: solitaireSkin.accent },
                    ],
                  ]}
                >
                  <Text style={styles.kingSlot}>K</Text>
                </View>
              </View>
            );
          }

          return (
            <React.Fragment key={`col-${colIdx}`}>
              {col.map((card, cIdx) => {
                const cardX = slot.x;
                const cardY = slot.y + offsets[cIdx];
                const isSelected =
                  selection?.type === 'tableau' &&
                  selection.col === colIdx &&
                  cIdx >= selection.cardIndex;
                const isHintSource =
                  hint?.sourceType === 'tableau' &&
                  hint.sourceIndex === colIdx &&
                  hint.cardIndex === cIdx;
                const isHintDestTop =
                  (isHintTarget || isDropHovered) && cIdx === col.length - 1;
                const isBeingDragged =
                  activeDrag?.source.type === 'tableau' &&
                  activeDrag.source.col === colIdx &&
                  cIdx >= activeDrag.source.cardIndex;

                return (
                  <View
                    key={card.id}
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: cardX,
                      top: cardY,
                      zIndex: cIdx + 1,
                      opacity: isBeingDragged ? 0.16 : 1,
                    }}
                  >
                    <PlayingCard
                      card={card}
                      width={layout.cardW}
                      height={layout.cardH}
                      cardBackColors={solitaireSkin.cardBack}
                      cardBackArt={solitaireSkin.cardBackArt}
                      selected={isSelected}
                      highlighted={isHintSource || isHintDestTop}
                    />
                  </View>
                );
              })}
            </React.Fragment>
          );
        })}

        {/* 4 FOUNDATIONS */}
        {game.foundations.map((pile, fIdx) => {
          const slot = layout.foundationSlots[fIdx];
          const isHintTarget =
            hint?.targetType === 'foundation' && hint?.targetIndex === fIdx;
          const isDropHovered =
            hoveredTarget?.type === 'foundation' && hoveredTarget.index === fIdx;
          const isSelected = selection?.type === 'foundation' && selection.index === fIdx;

          return (
            <View
              key={`found-${fIdx}`}
              pointerEvents="none"
              style={{ position: 'absolute', left: slot.x, top: slot.y }}
            >
              {pile.length > 0 ? (
                <PlayingCard
                  card={pile[pile.length - 1]}
                  width={layout.foundW}
                  height={layout.foundH}
                  selected={isSelected}
                  highlighted={isHintTarget || isDropHovered}
                />
              ) : (
                <View
                  style={[
                    styles.emptySlot,
                    styles.foundationSlot,
                    {
                      width: layout.foundW,
                      height: layout.foundH,
                      borderColor: solitaireSkin.slotBorder,
                    },
                    isHintTarget && styles.hintSlot,
                    isDropHovered && [
                      styles.dropHoverSlot,
                      { borderColor: solitaireSkin.accent },
                    ],
                  ]}
                >
                  <Text style={styles.foundationPlaceholder}>A</Text>
                </View>
              )}
            </View>
          );
        })}

        {/* GPU-Cached 60fps Free-Moving Floating Drag Stack */}
        {activeDrag && (
          <Animated.View
            pointerEvents="none"
            renderToHardwareTextureAndroid
            shouldRasterizeIOS
            style={[
              styles.dragOverlay,
              {
                transform: [
                  { translateX: dragXY.x },
                  { translateY: dragXY.y },
                  { scale: dragScale },
                ],
              },
            ]}
          >
            {activeDrag.cards.map((card, idx) => (
              <View
                key={card.id}
                style={{
                  position: idx === 0 ? 'relative' : 'absolute',
                  top: idx === 0 ? 0 : idx * activeDrag.stackOffset,
                  left: 0,
                }}
              >
                <PlayingCard card={card} width={layout.cardW} height={layout.cardH} />
              </View>
            ))}
          </Animated.View>
        )}
      </View>

      <DopamineBurst event={dopamine} />

      <NeedHintsModal
        visible={needHintsOpen}
        onClose={() => setNeedHintsOpen(false)}
        onWatchAd={handleWatchHintsAd}
      />

      <VictoryModal
        visible={won && !demo.running}
        coinsEarned={50}
        accentColors={solitaireSkin.gradient}
        stats={[
          { label: t('time'), value: formatTime(seconds) },
          { label: t('moves'), value: String(game.moves) },
        ]}
        onPlayAgain={handlePlayAgain}
        onBackToHub={handleBackToHub}
      />

      {demo.overlay}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    width: '100%',
    height: '100%',
    overflow: 'hidden',
    backgroundColor: COLORS.games.solitaire.table,
  },
  rowReverse: { flexDirection: 'row-reverse' },

  hud: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 6,
  },
  hudGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  hudTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: COLORS.text,
    marginHorizontal: 2,
  },
  hudIconBtn: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.soft,
  },
  hudStatPill: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    ...SHADOWS.soft,
  },
  hudStatText: { fontSize: 11, fontWeight: '800', color: COLORS.text },
  hudModePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    ...SHADOWS.soft,
  },
  hudModeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  hudHintBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.goldLight,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    ...SHADOWS.soft,
  },
  hudHintText: { fontSize: 12, fontWeight: '900', color: COLORS.goldDark },
  hudAutoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    ...SHADOWS.soft,
  },
  hudAutoText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },

  arena: {
    flex: 1,
    position: 'relative',
    zIndex: 10,
    ...(Platform.OS === 'web'
      ? ({ touchAction: 'none', userSelect: 'none', cursor: 'grab' } as object)
      : null),
  },

  emptySlot: {
    borderRadius: 9,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(4, 120, 87, 0.35)',
    backgroundColor: 'rgba(255,255,255,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  foundationSlot: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
  },
  hintSlot: {
    borderColor: COLORS.gold,
    borderStyle: 'solid',
    borderWidth: 2.5,
  },
  dropHoverSlot: {
    borderStyle: 'solid',
    borderWidth: 3,
    backgroundColor: 'rgba(16, 185, 129, 0.28)',
  },
  foundationPlaceholder: {
    fontSize: 15,
    fontWeight: '800',
    color: 'rgba(4, 120, 87, 0.45)',
  },
  kingSlot: {
    fontSize: 15,
    fontWeight: '800',
    color: 'rgba(4, 120, 87, 0.3)',
  },

  dragOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 9999,
    elevation: 30,
  },
});
