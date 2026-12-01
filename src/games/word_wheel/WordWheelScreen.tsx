import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  Animated,
  GestureResponderEvent,
  PanResponder,
  PanResponderGestureState,
  PanResponderInstance,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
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
import { useLatest, useStableCallback } from '../words/useLatest';
import { DemoScript, useViewRegistry, ViewRegistry } from '../../components/GameDemo';
import type { ViewHandle } from '../../components/CardDrag';
import { BaseLength, createWheelRound, shuffleLetters, WheelRound } from './engine';
import { planWordWheelDemo, wordWheelDemoDeal } from './demo';

type SubmitOutcome = 'found' | 'duplicate' | 'short' | 'unknown';
type SubmitFn = (word: string, celebrate: (label: string) => void) => SubmitOutcome;

/* ------------------------------- Slot layout ------------------------------- */

interface SlotPos {
  word: string;
  x: number;
  y: number;
}

interface SlotLayout {
  box: number;
  gap: number;
  slots: SlotPos[];
}

function wordWidth(len: number, box: number, gap: number) {
  return len * box + (len - 1) * gap;
}

/** Flow the target words (already sorted by length) into rows that fit the area. */
function layoutSlots(targets: string[], w: number, h: number): SlotLayout {
  for (let box = 30; box >= 7; box--) {
    const gap = Math.max(1, Math.round(box * 0.12));
    const wordGap = Math.round(box * 0.55);
    const rowGap = Math.round(box * 0.32);
    const rows: string[][] = [];
    let row: string[] = [];
    let rowW = 0;
    let ok = true;
    for (const t of targets) {
      const ww = wordWidth(t.length, box, gap);
      if (ww > w) {
        ok = false;
        break;
      }
      const lastLen = row.length ? row[row.length - 1].length : t.length;
      const needed = row.length ? rowW + wordGap + ww : ww;
      // A new length starts a new row when the row is already well used.
      const breakForLength = row.length > 0 && t.length !== lastLen && rowW > w * 0.6;
      if (needed > w || breakForLength) {
        rows.push(row);
        row = [t];
        rowW = ww;
      } else {
        row.push(t);
        rowW = needed;
      }
    }
    if (!ok) continue;
    if (row.length) rows.push(row);
    const totalH = rows.length * box + (rows.length - 1) * rowGap;
    if (totalH > h) continue;
    const slots: SlotPos[] = [];
    let y = Math.floor((h - totalH) / 2);
    for (const r of rows) {
      const rw = r.reduce((s, t, i) => s + wordWidth(t.length, box, gap) + (i ? wordGap : 0), 0);
      let x = Math.floor((w - rw) / 2);
      for (const t of r) {
        slots.push({ word: t, x, y });
        x += wordWidth(t.length, box, gap) + wordGap;
      }
      y += box + rowGap;
    }
    return { box, gap, slots };
  }
  return { box: 6, gap: 1, slots: targets.map((t, i) => ({ word: t, x: 0, y: i * 8 })) };
}

/* ------------------------------ Wheel gesture ------------------------------ */

interface WheelGeom {
  size: number;
  letterSize: number;
  hubRadius: number;
  centers: { x: number; y: number }[];
}

function wheelGeometry(diameter: number, count: number): WheelGeom {
  const letterSize = Math.max(30, Math.min(62, Math.floor(diameter * 0.24)));
  const radius = diameter / 2 - letterSize / 2 - 6;
  const c = diameter / 2;
  const centers = Array.from({ length: count }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / count;
    return { x: c + radius * Math.cos(a), y: c + radius * Math.sin(a) };
  });
  return { size: diameter, letterSize, hubRadius: Math.max(18, radius - letterSize * 0.75), centers };
}

/**
 * Drag over letters to spell a word (release submits), or tap letters one by
 * one and tap the hub (or Enter) to submit. Tapping the last letter removes it;
 * dragging back onto the previous letter backtracks.
 */
class WheelDrag {
  geom: WheelGeom = { size: 1, letterSize: 1, hubRadius: 0, centers: [] };
  locked = false;
  path: number[] = [];
  onPath: (path: number[]) => void = () => {};
  onPointer: (p: { x: number; y: number } | null) => void = () => {};
  onSubmit: (path: number[]) => void = () => {};
  private startX = 0;
  private startY = 0;
  private dragged = false;
  private pendingPop = false;
  private pendingSubmit = false;
  readonly responder: PanResponderInstance;

  constructor() {
    this.responder = PanResponder.create({
      onStartShouldSetPanResponder: () => !this.locked,
      onMoveShouldSetPanResponder: () => !this.locked,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => this.grant(e),
      onPanResponderMove: (_e, g) => this.move(g),
      onPanResponderRelease: () => this.release(),
      onPanResponderTerminate: () => this.onPointer(null),
    });
  }

  configure(cfg: {
    geom: WheelGeom;
    locked: boolean;
    path: number[];
    onPath: (path: number[]) => void;
    onPointer: (p: { x: number; y: number } | null) => void;
    onSubmit: (path: number[]) => void;
  }) {
    Object.assign(this, cfg);
  }

  /** Submit the current selection (Enter button or hub tap). */
  submitNow() {
    const p = this.path;
    if (!p.length) return;
    this.setPath([]);
    this.onSubmit(p);
  }

  clear() {
    this.setPath([]);
  }

  /** Demo: tap one wheel letter, as a player's tap would. */
  demoTap(i: number) {
    if (!this.path.includes(i)) this.setPath([...this.path, i]);
  }

  private hit(x: number, y: number): number | 'hub' | null {
    const { centers, letterSize, size, hubRadius } = this.geom;
    for (let i = 0; i < centers.length; i++) {
      if (Math.hypot(centers[i].x - x, centers[i].y - y) < letterSize * 0.56) return i;
    }
    if (Math.hypot(size / 2 - x, size / 2 - y) < hubRadius) return 'hub';
    return null;
  }

  private setPath(next: number[]) {
    this.path = next;
    this.onPath(next);
  }

  private grant(e: GestureResponderEvent) {
    this.startX = e.nativeEvent.locationX;
    this.startY = e.nativeEvent.locationY;
    this.dragged = false;
    this.pendingPop = false;
    this.pendingSubmit = false;
    const h = this.hit(this.startX, this.startY);
    if (h === 'hub') {
      this.pendingSubmit = true;
    } else if (h !== null) {
      const last = this.path[this.path.length - 1];
      if (h === last) this.pendingPop = true;
      else if (!this.path.includes(h)) this.setPath([...this.path, h]);
    }
    this.onPointer({ x: this.startX, y: this.startY });
  }

  private move(g: PanResponderGestureState) {
    const x = this.startX + g.dx;
    const y = this.startY + g.dy;
    this.onPointer({ x, y });
    const h = this.hit(x, y);
    if (h === null || h === 'hub') return;
    const p = this.path;
    if (!p.includes(h)) {
      this.dragged = true;
      this.pendingPop = false;
      this.setPath([...p, h]);
    } else if (p.length >= 2 && h === p[p.length - 2]) {
      this.dragged = true;
      this.pendingPop = false;
      this.setPath(p.slice(0, -1));
    }
  }

  private release() {
    this.onPointer(null);
    if (this.dragged) {
      this.submitNow();
    } else if (this.pendingPop) {
      this.setPath(this.path.slice(0, -1));
    } else if (this.pendingSubmit) {
      this.submitNow();
    }
  }
}

/* --------------------------------- Pieces --------------------------------- */

const WheelLetter = memo(function WheelLetter({
  letter,
  x,
  y,
  size,
  selected,
  skin,
  register,
}: {
  letter: string;
  x: number;
  y: number;
  size: number;
  selected: boolean;
  skin: ArcadeSkin;
  register: (el: ViewHandle | null) => void;
}) {
  const [pop] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!selected) return;
    pop.setValue(1.3);
    Animated.spring(pop, { toValue: 1.08, friction: 4, tension: 160, useNativeDriver: true }).start();
  }, [pop, selected]);
  useEffect(() => {
    if (selected) return;
    Animated.spring(pop, { toValue: 1, friction: 6, useNativeDriver: true }).start();
  }, [pop, selected]);
  return (
    <Animated.View
      ref={register}
      collapsable={false}
      pointerEvents="none"
      style={[
        styles.wheelLetter,
        {
          left: x - size / 2,
          top: y - size / 2,
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: selected ? skin.accent : skin.surfaceAlt,
          borderColor: selected ? skin.accentDark : skin.border,
          transform: [{ scale: pop }],
        },
      ]}
    >
      <Text
        style={[
          styles.wheelLetterText,
          { fontSize: Math.floor(size * 0.46), color: selected ? '#FFFFFF' : skin.text },
        ]}
      >
        {letter}
      </Text>
    </Animated.View>
  );
});

const PreviewTile = memo(function PreviewTile({
  letter,
  size,
  skin,
}: {
  letter: string;
  size: number;
  skin: ArcadeSkin;
}) {
  const [pop] = useState(() => new Animated.Value(0.4));
  useEffect(() => {
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 180, useNativeDriver: true }).start();
  }, [pop]);
  return (
    <Animated.View
      style={[
        styles.previewTile,
        {
          width: size,
          height: size,
          backgroundColor: skin.accent,
          transform: [{ scale: pop }],
        },
      ]}
    >
      <Text style={[styles.previewText, { fontSize: Math.floor(size * 0.55) }]}>{letter}</Text>
    </Animated.View>
  );
});

const Slot = memo(function Slot({
  word,
  x,
  y,
  box,
  gap,
  found,
  skin,
  register,
}: {
  word: string;
  x: number;
  y: number;
  box: number;
  gap: number;
  found: boolean;
  skin: ArcadeSkin;
  register: (el: ViewHandle | null) => void;
}) {
  const [reveal] = useState(() => new Animated.Value(found ? 1 : 0));
  useEffect(() => {
    if (!found) return;
    Animated.sequence([
      Animated.delay(330),
      Animated.spring(reveal, { toValue: 1, friction: 5, tension: 140, useNativeDriver: true }),
    ]).start();
  }, [found, reveal]);
  const fontSize = Math.max(7, Math.floor(box * 0.6));
  return (
    <View
      ref={register}
      collapsable={false}
      pointerEvents="none"
      style={[styles.slotWord, { left: x, top: y, gap }]}
    >
      {word.split('').map((ch, i) => (
        <View
          key={i}
          style={[
            styles.slotBox,
            {
              width: box,
              height: box,
              borderRadius: Math.max(3, box * 0.22),
              backgroundColor: found ? skin.accent : skin.surface,
              borderColor: found ? skin.accentDark : skin.border,
            },
          ]}
        >
          {found && (
            <Animated.Text
              style={[
                styles.slotText,
                { fontSize, opacity: reveal, transform: [{ scale: reveal }] },
              ]}
            >
              {ch}
            </Animated.Text>
          )}
        </View>
      ))}
    </View>
  );
});

/** The found word flying from the preview into its slot. */
function Flyer({
  word,
  slot,
  box,
  gap,
  from,
  fromBox,
  skin,
}: {
  word: string;
  slot: SlotPos;
  box: number;
  gap: number;
  from: { x: number; y: number };
  fromBox: number;
  skin: ArcadeSkin;
}) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 340, useNativeDriver: true }).start();
  }, [t]);
  const ww = wordWidth(word.length, box, gap);
  const cx = slot.x + ww / 2;
  const cy = slot.y + box / 2;
  const s0 = fromBox / box;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.slotWord,
        {
          left: slot.x,
          top: slot.y,
          gap,
          opacity: t.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0] }),
          transform: [
            { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [from.x - cx, 0] }) },
            { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [from.y - cy, 0] }) },
            { scale: t.interpolate({ inputRange: [0, 1], outputRange: [s0, 1] }) },
          ],
        },
      ]}
    >
      {word.split('').map((ch, i) => (
        <View
          key={i}
          style={[
            styles.slotBox,
            {
              width: box,
              height: box,
              borderRadius: Math.max(3, box * 0.22),
              backgroundColor: skin.accent,
              borderColor: skin.accentDark,
            },
          ]}
        >
          <Text style={[styles.slotText, { fontSize: Math.max(7, Math.floor(box * 0.6)) }]}>{ch}</Text>
        </View>
      ))}
    </Animated.View>
  );
}

/* --------------------------------- Board --------------------------------- */

interface BoardProps {
  round: WheelRound;
  letters: string[];
  shuffleKey: number;
  found: string[];
  width: number;
  height: number;
  skin: ArcadeSkin;
  locked: boolean;
  celebrate: (label: string) => void;
  onSubmit: SubmitFn;
  drag: WheelDrag;
  messages: Record<Exclude<SubmitOutcome, 'found'>, string>;
  registry: ViewRegistry;
}

const WheelBoard = memo(function WheelBoard({
  round,
  letters,
  shuffleKey,
  found,
  width,
  height,
  skin,
  locked,
  celebrate,
  onSubmit,
  drag,
  messages,
  registry,
}: BoardProps) {
  const side = width > height * 1.15;
  const previewH = 44;
  const slotsW = side ? Math.floor(width * 0.56) : width;
  const slotsH = side ? height : Math.floor(height * 0.4);
  const wheelColW = side ? width - slotsW - 8 : width;
  const wheelColH = side ? height : height - slotsH - 6;
  const diameter = Math.max(120, Math.floor(Math.min(wheelColW, wheelColH - previewH) - 6));
  const geom = useMemo(() => wheelGeometry(diameter, letters.length), [diameter, letters.length]);
  const layout = useMemo(
    () => layoutSlots(round.targets, slotsW - 8, slotsH - 8),
    [round.targets, slotsW, slotsH]
  );

  const [path, setPath] = useState<number[]>([]);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const [flyer, setFlyer] = useState<{ id: number; word: string; from: { x: number; y: number }; fromBox: number } | null>(null);
  const [message, setMessage] = useState<{ id: number; text: string } | null>(null);
  const [shake] = useState(() => new Animated.Value(0));
  const [spin] = useState(() => new Animated.Value(1));

  const word = path.map((i) => letters[i]).join('');
  const previewBox = Math.min(34, Math.floor((wheelColW - 16) / Math.max(1, letters.length)) - 4);

  // Position of the preview row centre in board coordinates (for the flyer).
  const wheelColX = side ? slotsW + 8 : 0;
  const wheelColY = side ? Math.floor((height - (previewH + diameter)) / 2) : slotsH + 6;
  const previewCenter = { x: wheelColX + wheelColW / 2, y: wheelColY + previewH / 2 };
  const slotsOrigin = { x: 4, y: 4 };

  const submit = useStableCallback((picked: number[]) => {
    const w = picked.map((i) => letters[i]).join('');
    if (!w) return;
    const outcome = onSubmit(w, celebrate);
    if (outcome === 'found') {
      setMessage(null);
      setFlyer((f) => ({
        id: (f?.id ?? 0) + 1,
        word: w,
        from: { x: previewCenter.x - slotsOrigin.x, y: previewCenter.y - slotsOrigin.y },
        fromBox: previewBox + 4,
      }));
    } else {
      setMessage((m) => ({ id: (m?.id ?? 0) + 1, text: messages[outcome] }));
      shake.setValue(0);
      Animated.sequence([
        Animated.timing(shake, { toValue: 1, duration: 50, useNativeDriver: true }),
        Animated.timing(shake, { toValue: -1, duration: 80, useNativeDriver: true }),
        Animated.timing(shake, { toValue: 0.6, duration: 60, useNativeDriver: true }),
        Animated.timing(shake, { toValue: 0, duration: 50, useNativeDriver: true }),
      ]).start();
    }
  });

  useLayoutEffect(() => {
    drag.configure({ geom, locked, path, onPath: setPath, onPointer: setPointer, onSubmit: submit });
  }, [drag, geom, locked, path, submit]);


  // Letters bounce in after a shuffle.
  useEffect(() => {
    if (shuffleKey === 0) return;
    spin.setValue(0.5);
    Animated.spring(spin, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }).start();
  }, [shuffleKey, spin]);

  // Messages fade after a moment.
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(() => setMessage(null), 1100);
    return () => clearTimeout(id);
  }, [message]);

  const foundSet = useMemo(() => new Set(found), [found]);
  const flyerSlot = flyer ? layout.slots.find((s) => s.word === flyer.word) : undefined;
  const c = diameter / 2;

  return (
    <View style={{ width, height }}>
      {/* Target slots */}
      <View
        ref={registry.tag('slots')}
        collapsable={false}
        style={[
          styles.slotsPanel,
          {
            width: slotsW,
            height: slotsH,
            backgroundColor: skin.surfaceAlt,
            borderColor: skin.border,
          },
        ]}
      >
        <View style={{ position: 'absolute', left: slotsOrigin.x, top: slotsOrigin.y, right: 0, bottom: 0 }}>
          {layout.slots.map((s) => (
            <Slot
              key={s.word}
              word={s.word}
              x={s.x}
              y={s.y}
              box={layout.box}
              gap={layout.gap}
              found={foundSet.has(s.word)}
              skin={skin}
              register={registry.tag(`slot:${s.word}`)}
            />
          ))}
        </View>
      </View>

      {/* Preview + wheel */}
      <View
        style={{
          position: 'absolute',
          left: wheelColX,
          top: wheelColY,
          width: wheelColW,
          alignItems: 'center',
        }}
      >
        <Animated.View
          style={[
            styles.previewRow,
            {
              height: previewH,
              transform: [
                { translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-8, 8] }) },
              ],
            },
          ]}
        >
          {word.length > 0 ? (
            word
              .split('')
              .map((ch, i) => <PreviewTile key={`${i}-${ch}`} letter={ch} size={previewBox} skin={skin} />)
          ) : message ? (
            <Text style={[styles.message, { color: skin.danger }]}>{message.text}</Text>
          ) : null}
        </Animated.View>

        <View ref={registry.tag('wheel')} collapsable={false} style={{ width: diameter, height: diameter }}>
          <Svg width={diameter} height={diameter} style={StyleSheet.absoluteFill}>
            <Circle cx={c} cy={c} r={c - 2} fill={skin.surface} stroke={skin.border} strokeWidth={2} />
            {path.slice(1).map((idx, k) => {
              const a = geom.centers[path[k]];
              const b = geom.centers[idx];
              return (
                <Line
                  key={k}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={skin.accent}
                  strokeWidth={Math.max(5, geom.letterSize * 0.16)}
                  strokeLinecap="round"
                  strokeOpacity={0.75}
                />
              );
            })}
            {pointer && path.length > 0 && (
              <Line
                x1={geom.centers[path[path.length - 1]].x}
                y1={geom.centers[path[path.length - 1]].y}
                x2={pointer.x}
                y2={pointer.y}
                stroke={skin.accent}
                strokeWidth={Math.max(5, geom.letterSize * 0.16)}
                strokeLinecap="round"
                strokeOpacity={0.45}
              />
            )}
          </Svg>
          <LinearGradient
            colors={skin.gradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.hub,
              {
                left: c - geom.hubRadius * 0.62,
                top: c - geom.hubRadius * 0.62,
                width: geom.hubRadius * 1.24,
                height: geom.hubRadius * 1.24,
                borderRadius: geom.hubRadius,
                opacity: word.length >= 3 ? 1 : 0.45,
              },
            ]}
          >
            <Ionicons name="checkmark" size={Math.floor(geom.hubRadius * 0.7)} color="#FFFFFF" />
          </LinearGradient>
          <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: spin }] }]}>
            {letters.map((ch, i) => (
              <WheelLetter
                key={i}
                letter={ch}
                x={geom.centers[i].x}
                y={geom.centers[i].y}
                size={geom.letterSize}
                selected={path.includes(i)}
                skin={skin}
                register={registry.tag(`letter:${i}`)}
              />
            ))}
          </Animated.View>
          <View style={StyleSheet.absoluteFill} {...drag.responder.panHandlers} />
        </View>
      </View>

      {flyer && flyerSlot && (
        <View pointerEvents="none" style={{ position: 'absolute', left: slotsOrigin.x, top: slotsOrigin.y }}>
          <Flyer
            key={flyer.id}
            word={flyer.word}
            slot={flyerSlot}
            box={layout.box}
            gap={layout.gap}
            from={flyer.from}
            fromBox={flyer.fromBox}
            skin={skin}
          />
        </View>
      )}
    </View>
  );
});

/* --------------------------------- Screen --------------------------------- */

export default function WordWheelScreen() {
  const skin = useArcadeSkin('word_wheel');
  const L = useLocalText();
  const { triggerHaptic } = usePlayer();

  const [length, setLength] = useState<BaseLength>(6);
  const [round, setRound] = useState<WheelRound>(() => createWheelRound(6));
  const [letters, setLetters] = useState<string[]>(round.letters);
  const [shuffleKey, setShuffleKey] = useState(0);
  const [drag] = useState(() => new WheelDrag());
  const [found, setFound] = useState<string[]>([]);
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [demoActive, setDemoActive] = useState(false);
  const seconds = useGameTimer(result === null && !demoActive, roundKey);
  const roundRef = useLatest(roundKey);
  const latestRound = useLatest(round);
  const registry = useViewRegistry();

  const startRound = (len: BaseLength) => {
    drag.clear();
    const r = createWheelRound(len, round.base);
    setRound(r);
    setLetters(r.letters);
    setFound([]);
    setResult(null);
    setRoundKey((k) => k + 1);
  };
  const newGame = () => startRound(length);

  const messages = useMemo(
    () => ({
      duplicate: L('Already found', 'وجدتها من قبل'),
      short: L('3 letters or more', '3 أحرف أو أكثر'),
      unknown: L('Not in this wheel', 'ليست في هذه العجلة'),
    }),
    [L]
  );

  const onSubmit = useStableCallback((w: string, celebrate: (label: string) => void): SubmitOutcome => {
    if (result) return 'unknown';
    if (w.length < 3) {
      triggerHaptic('light');
      return 'short';
    }
    if (found.includes(w)) {
      triggerHaptic('light');
      return 'duplicate';
    }
    if (!round.targets.includes(w)) {
      triggerHaptic('error');
      return 'unknown';
    }
    const next = [...found, w];
    setFound(next);
    triggerHaptic('medium');
    if (next.length === round.targets.length) {
      const token = roundKey;
      setTimeout(() => {
        if (roundRef.current !== token) return;
        setResult({
          outcome: 'win',
          timeSec: seconds,
          score: next.reduce((s, x) => s + x.length * 10, 0),
          subtitle: L(`The wheel word was ${round.base}`, `كلمة العجلة: ${round.base}`),
          stats: [
            { label: L('Words', 'الكلمات'), value: String(next.length) },
            { label: L('Time', 'الوقت'), value: formatTime(seconds) },
            { label: L('Letters', 'الأحرف'), value: String(round.base.length) },
          ],
        });
      }, 450);
    } else if (w.length === round.base.length) {
      celebrate(L('Full wheel!', 'العجلة كاملة!'));
    } else if (w.length >= 5) {
      celebrate(L('Great word!', 'كلمة رائعة!'));
    }
    return 'found';
  });

  // "Watch a demo": a fixed wheel whose first words are spelled by themselves.
  const buildDemo = useCallback((): DemoScript | null => {
    const deal = wordWheelDemoDeal();
    const plan = planWordWheelDemo(deal);
    if (plan.length === 0) return null;
    const saved = { round, letters, found, result };
    const TAP_MS = 300;
    const onDeal = () => latestRound.current === deal;

    const moveSteps = plan.map((m, i) => {
      const spelled = m.word.split('').join(', ');
      const spelledAr = m.word.split('').join('، ');
      const full = m.word.length === deal.base.length;
      return {
        titleEn: full ? 'Use every letter' : 'Spell a word',
        titleAr: full ? 'استخدم كل الأحرف' : 'كوّن كلمة',
        textEn: full
          ? `${m.word} uses all ${m.word.length} letters. Find the wheel word early: many shorter words hide inside it.`
          : `Tap ${spelled}, then Enter. ${m.word} drops into its slot. Any word of 3 letters or more counts.`,
        textAr: full
          ? `${m.word} تستخدم الأحرف الـ${m.word.length} كلها. اعثر على كلمة العجلة مبكراً، ففيها كلمات أقصر كثيرة.`
          : `المس ${spelledAr} ثم إدخال. تنزل ${m.word} في خانتها. كل كلمة من 3 أحرف أو أكثر تُحتسب.`,
        focus: () =>
          i === 0
            ? registry.union([...m.path.map((k) => `letter:${k}`), 'enter'])
            : registry.union([...m.path.map((k) => `letter:${k}`), `slot:${m.word}`]),
        run: () => {
          if (!onDeal()) return;
          drag.clear();
          m.path.forEach((k, n) => {
            setTimeout(() => {
              if (onDeal()) drag.demoTap(k);
            }, n * TAP_MS);
          });
          setTimeout(() => {
            if (onDeal()) drag.submitNow();
          }, m.path.length * TAP_MS + 250);
        },
        afterMs: m.path.length * TAP_MS + 1500,
      };
    });

    return {
      setup: () => {
        setDemoActive(true);
        drag.clear();
        setRound(deal);
        setLetters(deal.letters);
        setFound([]);
        setResult(null);
      },
      teardown: () => {
        drag.clear();
        setRound(saved.round);
        setLetters(saved.letters);
        setFound(saved.found);
        setResult(saved.result);
        setDemoActive(false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: 'Each row of boxes is a hidden word made from the wheel. Fill every box to win.',
          textAr: 'كل صف من المربعات كلمة مخفية من أحرف العجلة. املأ كل المربعات لتفوز.',
          focus: () => registry.rect('slots'),
        },
        ...moveSteps,
        {
          titleEn: 'Stuck? Shuffle',
          titleAr: 'علقت؟ اخلط',
          textEn: 'Shuffle moves the letters around the wheel, so new words jump out at you.',
          textAr: 'زر خلط يحرّك الأحرف حول العجلة، فتظهر لك كلمات جديدة.',
          focus: () => registry.rect('shuffle'),
        },
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'Start with 3-letter words, then grow them one letter at a time. Swiping across letters works too.',
          textAr: 'ابدأ بكلمات من 3 أحرف، ثم كبّرها حرفاً بعد حرف. ويمكنك أيضاً السحب فوق الأحرف.',
        },
      ],
    };
  }, [drag, found, latestRound, letters, registry, result, round]);

  return (
    <ArcadeShell
      game="word_wheel"
      demo={buildDemo}
      roundKey={roundKey}
      onNewGame={newGame}
      result={result}
      hud={
        <>
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
          <HudChip
            skin={skin}
            icon="checkmark-done-outline"
            value={`${found.length}/${round.targets.length}`}
            highlight={found.length === round.targets.length}
          />
        </>
      }
      controls={
        <>
          <View style={styles.buttonRow}>
            <View ref={registry.tag('shuffle')} collapsable={false} style={styles.buttonCell}>
              <ArcadeButton
                skin={skin}
                icon="shuffle"
                label={L('Shuffle', 'خلط')}
                variant="secondary"
                disabled={result !== null}
                onPress={() => {
                  setLetters((ls) => shuffleLetters(ls));
                  drag.clear();
                  setShuffleKey((k) => k + 1);
                  triggerHaptic('light');
                }}
              />
            </View>
            <ArcadeButton
              skin={skin}
              icon="backspace-outline"
              label={L('Clear', 'مسح')}
              variant="secondary"
              disabled={result !== null}
              onPress={() => drag.clear()}
            />
            <View ref={registry.tag('enter')} collapsable={false} style={styles.buttonCell}>
              <ArcadeButton
                skin={skin}
                icon="return-down-forward"
                label={L('Enter', 'إدخال')}
                disabled={result !== null}
                onPress={() => drag.submitNow()}
              />
            </View>
          </View>
          <View style={styles.buttonRow}>
            {([6, 7] as BaseLength[]).map((n) => (
              <ArcadeButton
                key={n}
                skin={skin}
                variant="secondary"
                active={length === n}
                label={L(`${n} letters`, `${n} أحرف`)}
                onPress={() => {
                  setLength(n);
                  startRound(n);
                }}
              />
            ))}
          </View>
        </>
      }
    >
      {({ width, height, celebrate }) => (
        <WheelBoard
          key={roundKey}
          round={round}
          letters={letters}
          shuffleKey={shuffleKey}
          found={found}
          width={width}
          height={height}
          skin={skin}
          locked={result !== null}
          celebrate={celebrate}
          onSubmit={onSubmit}
          drag={drag}
          messages={messages}
          registry={registry}
        />
      )}
    </ArcadeShell>
  );
}

const styles = StyleSheet.create({
  buttonRow: { flexDirection: 'row', gap: 6 },
  buttonCell: { flexGrow: 1 },
  slotsPanel: { borderRadius: RADIUS.md, borderWidth: 1, overflow: 'hidden' },
  slotWord: { position: 'absolute', flexDirection: 'row' },
  slotBox: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  slotText: { color: '#FFFFFF', fontWeight: '900' },
  previewRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  previewTile: {
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.soft,
  },
  previewText: { color: '#FFFFFF', fontWeight: '900' },
  message: { fontSize: 15, fontWeight: '800' },
  hub: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  wheelLetter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    ...SHADOWS.soft,
  },
  wheelLetterText: { fontWeight: '900' },
});
