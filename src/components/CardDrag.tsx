import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  GestureResponderHandlers,
  PanResponder,
  PanResponderInstance,
  Platform,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import type { CardData } from './PlayingCard';
import { usePlayer } from '../context/PlayerContext';
import { SHADOWS } from '../theme';

/**
 * Solitaire-style card dragging, shared by every card game.
 *
 * It behaves exactly like the Solitaire table:
 * - A card (or a run of cards) is picked up once the finger moves 6px, lifts
 *   to 1.07x and follows the finger anywhere on screen. Nothing is checked
 *   while it moves.
 * - The legal pile it would land on is highlighted (`hoverKey`).
 * - Releasing over a legal pile glides the card into place (110ms) and then
 *   commits the move; anywhere else, it glides back to where it came from
 *   (220ms). Drop zones are forgiving, like Solitaire's.
 * - Taps are untouched: cards keep their own Pressables, so tap-to-select and
 *   tap-to-move keep working alongside dragging.
 *
 * Usage:
 *   const drag = useCardDrag({ enabled, canDrop, onDrop, renderCard });
 *   <DragArena drag={drag} style={tableStyle}>
 *     <Pressable ref={r} onPressIn={() => drag.arm({ source, cards }, r)} ... />
 *     <DropZone drag={drag} id="col3" target={...} style={...} land={{ x: 0, y: 40 }} />
 *   </DragArena>
 * Hide cards in `drag.draggingIds` (they are drawn by the overlay), and snap
 * cards in `drag.landedIds` straight to their new spot instead of sliding.
 */

/** A mounted native view (what a View ref points at). */
export type ViewHandle = React.ComponentRef<typeof View>;
export type ViewRef = React.RefObject<ViewHandle | null>;

export interface DragPayload<S> {
  source: S;
  /** The card under the finger first, then any cards carried on top of it. */
  cards: CardData[];
  /** Vertical spacing of carried cards (px). Defaults to a quarter card. */
  stackOffset?: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ZoneEntry<T> {
  ref: ViewRef;
  target: T;
  land: { x: number; y: number };
  rect: Rect | null;
}

interface Armed<S> {
  payload: DragPayload<S>;
  rect: Rect | null;
  ref: ViewRef;
}

interface ActiveDrag<S> {
  payload: DragPayload<S>;
  ids: Set<string>;
  /** Card origin relative to the arena. */
  originX: number;
  originY: number;
  width: number;
  height: number;
  stackOffset: number;
}

interface Options<S, T> {
  /** False while the table should not accept drags (AI turn, round over...). */
  enabled: boolean;
  canDrop: (payload: DragPayload<S>, target: T) => boolean;
  onDrop: (payload: DragPayload<S>, target: T) => void;
  /** Called when a card is picked up (clear selections and hints here). */
  onPickUp?: (payload: DragPayload<S>) => void;
  /** Draws one carried card at the given size. */
  renderCard: (card: CardData, width: number, height: number) => React.ReactNode;
}

export interface CardDrag<S, T> {
  /** Callback ref for the table's root View. */
  bindArena: (el: ViewHandle | null) => void;
  /** Spread on the table's root View, and add `arenaStyle` to its style. */
  arenaProps: GestureResponderHandlers & { collapsable: false };
  arenaStyle: ViewStyle;
  /** Call from a card's onPressIn so it can be picked up if the finger moves. */
  arm: (payload: DragPayload<S>, ref: ViewRef) => void;
  registerZone: (id: string, entry: Omit<ZoneEntry<T>, 'rect'>) => () => void;
  draggingIds: Set<string>;
  landedIds: Set<string>;
  hoverKey: string | null;
  isDragging: boolean;
  /** Size of the carried card while dragging. */
  activeSize: { width: number; height: number } | null;
  overlay: React.ReactNode;
}

/**
 * Spread on a draggable card's Pressable. react-native-web waits 50ms before
 * onPressIn; cards must arm at once so a quick flick is still picked up
 * (native already fires onPressIn immediately).
 */
export const PRESS_NOW = (Platform.OS === 'web' ? { delayPressIn: 0 } : {}) as object;

/**
 * On web the browser fires a `click` when the mouse is released after a drag,
 * which would tap whatever card sits under the drop point. Eat that one click.
 */
function swallowNextClick() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const eat = (e: Event) => {
    e.stopPropagation();
    e.preventDefault();
  };
  document.addEventListener('click', eat, { capture: true, once: true });
  setTimeout(() => document.removeEventListener('click', eat, { capture: true }), 300);
}

const EMPTY = new Set<string>();
const DRAG_THRESHOLD = 6;
const useNative = Platform.OS !== 'web';
const WEB_ARENA: ViewStyle =
  Platform.OS === 'web' ? ({ touchAction: 'none', userSelect: 'none' } as ViewStyle) : {};

export function measureNode(node: ViewHandle | null): Promise<Rect | null> {
  const el = node as (ViewHandle & { getBoundingClientRect?: () => DOMRect }) | null;
  if (!el) return Promise.resolve(null);
  if (Platform.OS === 'web' && typeof el.getBoundingClientRect === 'function') {
    const r = el.getBoundingClientRect();
    return Promise.resolve({ x: r.left, y: r.top, width: r.width, height: r.height });
  }
  return new Promise((resolve) => {
    el.measureInWindow((x, y, width, height) => resolve({ x, y, width, height }));
  });
}

interface Setters<S> {
  setActive: (a: ActiveDrag<S> | null) => void;
  setHoverKey: (k: string | null) => void;
  setLandedIds: (ids: Set<string>) => void;
}

/**
 * All mutable drag state and the gesture handlers. One instance per table,
 * living outside React's render cycle.
 */
class DragController<S, T> {
  opts: Options<S, T> | null = null;
  haptic: (kind: 'light') => void = () => {};
  arenaNode: ViewHandle | null = null;
  arenaRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  zones = new Map<string, ZoneEntry<T>>();
  armed: Armed<S> | null = null;
  pending: Armed<S> | null = null;
  active: ActiveDrag<S> | null = null;
  busy = false;
  hover: string | null = null;
  lastDx = 0;
  lastDy = 0;
  readonly xy = new Animated.ValueXY({ x: 0, y: 0 });
  readonly scale = new Animated.Value(1);
  readonly responder: PanResponderInstance;
  private readonly set: Setters<S>;

  constructor(set: Setters<S>) {
    this.set = set;
    this.responder = PanResponder.create({
      // Let cards receive the touch first (taps stay with their Pressables)...
      onStartShouldSetPanResponderCapture: () => false,
      onStartShouldSetPanResponder: () => false,
      // ...and take it over once an armed card is actually dragged.
      onMoveShouldSetPanResponderCapture: (_, gs) => {
        if (this.busy || !this.armed || !this.opts?.enabled) return false;
        if (Math.abs(gs.dx) <= DRAG_THRESHOLD && Math.abs(gs.dy) <= DRAG_THRESHOLD) return false;
        this.pending = this.armed;
        this.lastDx = gs.dx;
        this.lastDy = gs.dy;
        return true;
      },
      onMoveShouldSetPanResponder: () => false,
      // Never let anything (scroll, browser, parent) steal the gesture mid-drag
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => {
        this.begin();
      },
      onPanResponderMove: (_, gs) => this.move(gs.dx, gs.dy),
      onPanResponderRelease: (_, gs) => this.finish(gs.dx, gs.dy, false),
      onPanResponderTerminate: (_, gs) => this.finish(gs.dx, gs.dy, true),
    });
  }

  update(opts: Options<S, T>, haptic: (kind: 'light') => void) {
    this.opts = opts;
    this.haptic = haptic;
  }

  setArena(node: ViewHandle | null) {
    this.arenaNode = node;
  }

  refreshGeometry() {
    measureNode(this.arenaNode).then((r) => {
      if (r) this.arenaRect = r;
    });
    this.zones.forEach((z) => {
      measureNode(z.ref.current).then((r) => {
        z.rect = r;
      });
    });
  }

  arm(payload: DragPayload<S>, ref: ViewRef) {
    if (this.busy || !this.opts?.enabled || payload.cards.length === 0) {
      this.armed = null;
      return;
    }
    const entry: Armed<S> = { payload, rect: null, ref };
    this.armed = entry;
    measureNode(ref.current).then((r) => {
      entry.rect = r;
    });
    this.refreshGeometry();
  }

  registerZone(id: string, entry: Omit<ZoneEntry<T>, 'rect'>) {
    this.zones.set(id, { ...entry, rect: this.zones.get(id)?.rect ?? null });
    measureNode(entry.ref.current).then((r) => {
      const z = this.zones.get(id);
      if (z && z.ref === entry.ref) z.rect = r;
    });
    return () => {
      if (this.zones.get(id)?.ref === entry.ref) this.zones.delete(id);
    };
  }

  /** Solitaire's forgiving drop test: nearest legal pile around the card centre. */
  findZone(cx: number, cy: number, drag: ActiveDrag<S>) {
    const padX = Math.max(32, Math.round(drag.width * 0.65));
    const padY = 44;
    let best: { id: string; zone: ZoneEntry<T> } | null = null;
    let bestDist = Infinity;
    this.zones.forEach((zone, id) => {
      const r = zone.rect;
      if (!r || !this.opts) return;
      const x = r.x - this.arenaRect.x;
      const y = r.y - this.arenaRect.y;
      if (cx < x - padX || cx > x + r.width + padX || cy < y - padY || cy > y + r.height + padY) {
        return;
      }
      if (!this.opts.canDrop(drag.payload, zone.target)) return;
      const dist = Math.hypot(cx - (x + r.width / 2), cy - (y + r.height / 2));
      if (dist < bestDist) {
        bestDist = dist;
        best = { id, zone };
      }
    });
    return best as { id: string; zone: ZoneEntry<T> } | null;
  }

  private setHover(key: string | null) {
    if (key !== this.hover) {
      this.hover = key;
      this.set.setHoverKey(key);
    }
  }

  private begin(): boolean {
    const p = this.pending;
    if (!p || !p.rect) return false;
    const a = this.arenaRect;
    const drag: ActiveDrag<S> = {
      payload: p.payload,
      ids: new Set(p.payload.cards.map((c) => c.id)),
      originX: p.rect.x - a.x,
      originY: p.rect.y - a.y,
      width: p.rect.width,
      height: p.rect.height,
      stackOffset: p.payload.stackOffset ?? Math.round(p.rect.height * 0.25),
    };
    this.active = drag;
    this.xy.setValue({ x: drag.originX + this.lastDx, y: drag.originY + this.lastDy });
    this.scale.setValue(1);
    Animated.spring(this.scale, {
      toValue: 1.07,
      friction: 7,
      tension: 180,
      useNativeDriver: useNative,
    }).start();
    this.set.setActive(drag);
    this.set.setLandedIds(EMPTY);
    this.opts?.onPickUp?.(drag.payload);
    this.haptic('light');
    return true;
  }

  private move(dx: number, dy: number) {
    this.lastDx = dx;
    this.lastDy = dy;
    // The card may still be being measured; start as soon as it is.
    if (!this.active && !this.begin()) return;
    const d = this.active;
    if (!d) return;
    // Pure free movement: the card follows the finger anywhere on screen.
    this.xy.setValue({ x: d.originX + dx, y: d.originY + dy });
    const hit = this.findZone(d.originX + dx + d.width / 2, d.originY + dy + d.height / 2, d);
    this.setHover(hit ? hit.id : null);
  }

  private finish(dx: number, dy: number, cancelled: boolean) {
    const drag = this.active;
    this.pending = null;
    this.armed = null;
    this.setHover(null);
    if (!drag) return;
    this.busy = true;
    swallowNextClick();
    const hit = cancelled
      ? null
      : this.findZone(drag.originX + dx + drag.width / 2, drag.originY + dy + drag.height / 2, drag);

    const done = () => {
      this.active = null;
      this.set.setActive(null);
      this.busy = false;
    };

    if (hit && hit.zone.rect) {
      // Legal drop: glide into the pile, then commit the move.
      const a = this.arenaRect;
      Animated.parallel([
        Animated.timing(this.xy, {
          toValue: {
            x: hit.zone.rect.x - a.x + hit.zone.land.x,
            y: hit.zone.rect.y - a.y + hit.zone.land.y,
          },
          duration: 110,
          easing: Easing.out(Easing.quad),
          useNativeDriver: useNative,
        }),
        Animated.timing(this.scale, { toValue: 1, duration: 110, useNativeDriver: useNative }),
      ]).start(() => {
        this.opts?.onDrop(drag.payload, hit.zone.target);
        this.set.setLandedIds(drag.ids);
        // Only the landing itself snaps; later moves animate normally again.
        setTimeout(() => this.set.setLandedIds(EMPTY), 60);
        done();
      });
      return;
    }

    // Anywhere else: glide back to where the card came from.
    this.haptic('light');
    Animated.parallel([
      Animated.timing(this.xy, {
        toValue: { x: drag.originX, y: drag.originY },
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: useNative,
      }),
      Animated.timing(this.scale, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: useNative,
      }),
    ]).start(done);
  }
}

export function useCardDrag<S, T>(opts: Options<S, T>): CardDrag<S, T> {
  const { triggerHaptic } = usePlayer();
  const [active, setActive] = useState<ActiveDrag<S> | null>(null);
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  const [landedIds, setLandedIds] = useState<Set<string>>(EMPTY);
  const [ctl] = useState(
    () => new DragController<S, T>({ setActive, setHoverKey, setLandedIds })
  );

  // Handlers always see the latest rules and game state.
  useEffect(() => {
    ctl.update(opts, triggerHaptic);
  });

  // Re-measure piles whenever the table settles somewhere new.
  useEffect(() => {
    const id = setTimeout(() => ctl.refreshGeometry(), 80);
    return () => clearTimeout(id);
  });

  const bindArena = useCallback(
    (el: ViewHandle | null) => ctl.setArena(el),
    [ctl]
  );
  const arm = useCallback((payload: DragPayload<S>, ref: ViewRef) => ctl.arm(payload, ref), [ctl]);
  const registerZone = useCallback(
    (id: string, entry: Omit<ZoneEntry<T>, 'rect'>) => ctl.registerZone(id, entry),
    [ctl]
  );
  const arenaProps = useMemo(
    () => ({ ...ctl.responder.panHandlers, collapsable: false as const }),
    [ctl]
  );

  const renderCard = opts.renderCard;
  const overlay = useMemo(() => {
    if (!active) return null;
    return (
      <Animated.View
        pointerEvents="none"
        style={[
          styles.overlay,
          { transform: [{ translateX: ctl.xy.x }, { translateY: ctl.xy.y }, { scale: ctl.scale }] },
        ]}
      >
        {active.payload.cards.map((card, i) => (
          <View
            key={card.id}
            style={[styles.carried, { top: i * active.stackOffset }, i === 0 && SHADOWS.card]}
          >
            {renderCard(card, active.width, active.height)}
          </View>
        ))}
      </Animated.View>
    );
  }, [active, ctl, renderCard]);

  return {
    bindArena,
    arenaProps,
    arenaStyle: WEB_ARENA,
    arm,
    registerZone,
    draggingIds: active?.ids ?? EMPTY,
    landedIds,
    hoverKey,
    isDragging: !!active,
    activeSize: active ? { width: active.width, height: active.height } : null,
    overlay,
  };
}

/**
 * The table root: wraps every card and pile of a game and draws the carried
 * card above them. Taps still reach the cards inside.
 */
export function DragArena<S, T>({
  drag,
  style,
  children,
}: {
  drag: CardDrag<S, T>;
  style?: ViewStyle | (ViewStyle | false | null | undefined)[];
  children?: React.ReactNode;
}) {
  const { bindArena, arenaProps, arenaStyle, overlay } = drag;
  return (
    <View ref={bindArena} {...arenaProps} style={[style, arenaStyle]}>
      {children}
      {overlay}
    </View>
  );
}

/**
 * A pile a card can be dropped on. `land` is where the dropped card's top-left
 * corner goes, relative to this zone (e.g. below the last card of a column).
 */
export function DropZone<S, T>({
  drag,
  id,
  target,
  land,
  highlightColor,
  style,
  children,
}: {
  drag: CardDrag<S, T>;
  id: string;
  target: T;
  land?: { x: number; y: number };
  /** Outline drawn where the card will land while it hovers over this pile. */
  highlightColor?: string;
  style?: ViewStyle | (ViewStyle | false | null | undefined)[];
  children?: React.ReactNode;
}) {
  const ref = useRef<ViewHandle | null>(null);
  const lx = land?.x ?? 0;
  const ly = land?.y ?? 0;
  const { registerZone, hoverKey, activeSize } = drag;
  useEffect(
    () => registerZone(id, { ref, target, land: { x: lx, y: ly } }),
    [registerZone, id, target, lx, ly]
  );
  const hovered = hoverKey === id && activeSize && highlightColor;
  return (
    <View ref={ref} collapsable={false} pointerEvents="box-none" style={style}>
      {children}
      {hovered ? (
        <View
          pointerEvents="none"
          style={[
            styles.landing,
            {
              left: lx - 3,
              top: ly - 3,
              width: activeSize.width + 6,
              height: activeSize.height + 6,
              borderRadius: Math.max(8, Math.round(activeSize.width * 0.16)),
              borderColor: highlightColor,
              backgroundColor: `${highlightColor}22`,
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', left: 0, top: 0, zIndex: 9999, elevation: 30 },
  carried: { position: 'absolute', left: 0 },
  landing: { position: 'absolute', borderWidth: 2.5, zIndex: 900 },
});
