import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLanguage } from '../context/LanguageContext';
import { usePlayer } from '../context/PlayerContext';
import { measureNode, Rect, ViewHandle } from './CardDrag';
import { RADIUS, SHADOWS } from '../theme';

/**
 * "Watch a demo": an optional, self-playing walkthrough of a game's opening.
 *
 * A game provides a DemoScript built from a fixed, known deal (see
 * `withSeed` in lib/random). The player then:
 *   1. calls `setup` (save the player's own game, show the demo deal),
 *   2. for each step: waits until `waitFor()` is true (e.g. it's our turn
 *      again), spotlights `focus()` and shows the caption, then performs
 *      `run()` on the real board, which animates as if the player had moved,
 *   3. calls `teardown` (restore the player's own game).
 * Touches on the board are blocked meanwhile; Pause, Next and Exit stay live.
 * Stats, rewards and ads are suppressed by the shell while a demo runs.
 */

export interface DemoStep {
  titleEn?: string;
  titleAr?: string;
  textEn: string;
  textAr: string;
  /** Screen rectangle (window coordinates) to spotlight, if any. */
  focus?: () => Rect | null | Promise<Rect | null>;
  /** Hold the step until this is true (polled), e.g. waiting for the AI. */
  waitFor?: () => boolean;
  /** The move to perform on the real board (read latest state via refs). */
  run?: () => void;
  /** Reading time before `run` (ms). Defaults to a pace based on text length. */
  readMs?: number;
  /** Time to watch the result before the next step (ms). Default 1100. */
  afterMs?: number;
}

export interface DemoScript {
  setup?: () => void;
  steps: DemoStep[];
  teardown?: () => void;
}

/** Window rectangle of a mounted view (for `focus`). */
export function rectOf(node: ViewHandle | null): Promise<Rect | null> {
  return measureNode(node);
}

/** Window rectangle of an area given in a container's own coordinates. */
export async function rectIn(
  container: ViewHandle | null,
  x: number,
  y: number,
  width: number,
  height: number
): Promise<Rect | null> {
  const c = await measureNode(container);
  return c ? { x: c.x + x, y: c.y + y, width, height } : null;
}

type Phase = 'wait' | 'read' | 'after';

export interface GameDemoController {
  running: boolean;
  start: () => void;
  stop: () => void;
  overlay: React.ReactNode;
}

const WAIT_TIMEOUT = 9000;
const readTime = (s: DemoStep, ar: boolean) =>
  s.readMs ?? Math.min(4200, 1400 + (ar ? s.textAr : s.textEn).length * 28);

/**
 * Runs a game's demo. `build` is called when the demo starts and returns the
 * script (or null if the game has no demo right now).
 */
export function useGameDemo(build: (() => DemoScript | null) | undefined, accent: string): GameDemoController {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const [script, setScript] = useState<DemoScript | null>(null);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('wait');
  const [paused, setPaused] = useState(false);
  const [tick, setTick] = useState(0);
  const [focus, setFocus] = useState<Rect | null>(null);
  const [origin, setOrigin] = useState<Rect | null>(null);
  const rootRef = useRef<ViewHandle | null>(null);
  const scriptRef = useRef<DemoScript | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const waitedSince = useRef(0);

  const later = (fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  };
  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  const stop = useCallback(() => {
    clearTimers();
    const s = scriptRef.current;
    scriptRef.current = null;
    s?.teardown?.();
    setScript(null);
    setFocus(null);
    setPaused(false);
  }, []);

  const start = useCallback(() => {
    if (!build || scriptRef.current) return;
    const s = build();
    if (!s || s.steps.length === 0) return;
    clearTimers();
    s.setup?.();
    scriptRef.current = s;
    waitedSince.current = Date.now();
    setIndex(0);
    setPhase('wait');
    setPaused(false);
    setFocus(null);
    setScript(s);
  }, [build]);

  const step = script?.steps[index];

  const showFocus = (st: DemoStep) => {
    Promise.resolve(st.focus?.() ?? null).then((r) => setFocus(r));
    rectOf(rootRef.current).then((r) => setOrigin(r));
  };

  const advance = (from: number) => {
    const s = scriptRef.current;
    if (!s) return;
    if (from + 1 >= s.steps.length) {
      stop();
      return;
    }
    waitedSince.current = Date.now();
    setFocus(null);
    setIndex(from + 1);
    setPhase('wait');
  };

  // Drive the current step: wait -> read (spotlight + caption) -> run -> after -> next.
  useEffect(() => {
    if (!script || !step || paused) return;
    if (phase === 'wait') {
      const ready = !step.waitFor || step.waitFor() || Date.now() - waitedSince.current > WAIT_TIMEOUT;
      if (ready) {
        later(() => {
          showFocus(step);
          setPhase('read');
        }, 60);
      } else {
        later(() => setTick((t) => t + 1), 150);
      }
    } else if (phase === 'read') {
      later(() => {
        step.run?.();
        // The focused piece may have moved: follow it.
        if (step.run) later(() => showFocus(step), 320);
        setPhase('after');
      }, readTime(step, ar));
    } else {
      later(() => advance(index), step.run ? (step.afterMs ?? 1100) : 200);
    }
    return clearTimers;
    // `tick` re-polls waitFor; the step/phase drive the rest.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [script, index, phase, paused, tick]);

  // Restore the player's game if the screen closes mid-demo.
  useEffect(
    () => () => {
      clearTimers();
      scriptRef.current?.teardown?.();
      scriptRef.current = null;
    },
    []
  );

  const next = () => {
    if (!script || !step) return;
    clearTimers();
    if (phase !== 'after') step.run?.();
    advance(index);
  };

  const overlay =
    script && step ? (
      <DemoOverlay
        rootRef={rootRef}
        origin={origin}
        focus={phase === 'wait' ? null : focus}
        step={step}
        index={index}
        total={script.steps.length}
        paused={paused}
        accent={accent}
        onPause={() => setPaused((p) => !p)}
        onNext={next}
        onExit={stop}
      />
    ) : null;

  return { running: !!script, start, stop, overlay };
}

function DemoOverlay({
  rootRef,
  origin,
  focus,
  step,
  index,
  total,
  paused,
  accent,
  onPause,
  onNext,
  onExit,
}: {
  rootRef: React.RefObject<ViewHandle | null>;
  origin: Rect | null;
  focus: Rect | null;
  step: DemoStep;
  index: number;
  total: number;
  paused: boolean;
  accent: string;
  onPause: () => void;
  onNext: () => void;
  onExit: () => void;
}) {
  const { language, isRTL } = useLanguage();
  const { activeTheme: theme } = usePlayer();
  const ar = language === 'ar';
  const [pulse] = useState(() => new Animated.Value(0));
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 700, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  // Spotlight in overlay coordinates.
  const pad = 6;
  const f =
    focus && origin
      ? {
          x: focus.x - origin.x - pad,
          y: focus.y - origin.y - pad,
          w: focus.width + pad * 2,
          h: focus.height + pad * 2,
        }
      : null;
  // Caption goes on whichever side of the spotlight has more room.
  const below = !f || f.y + f.h / 2 < size.h / 2;
  const bubbleTop = f ? (below ? Math.min(size.h - 210, f.y + f.h + 12) : undefined) : size.h * 0.32;
  const bubbleBottom = f && !below ? Math.max(84, size.h - f.y + 12) : undefined;
  const dim = 'rgba(8, 12, 24, 0.55)';

  return (
    <View
      ref={rootRef}
      collapsable={false}
      style={StyleSheet.absoluteFill}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      onStartShouldSetResponder={() => true}
    >
      {f ? (
        <>
          <View pointerEvents="none" style={[styles.dim, { backgroundColor: dim, top: 0, left: 0, right: 0, height: Math.max(0, f.y) }]} />
          <View pointerEvents="none" style={[styles.dim, { backgroundColor: dim, top: f.y + f.h, left: 0, right: 0, bottom: 0 }]} />
          <View pointerEvents="none" style={[styles.dim, { backgroundColor: dim, top: f.y, left: 0, width: Math.max(0, f.x), height: f.h }]} />
          <View pointerEvents="none" style={[styles.dim, { backgroundColor: dim, top: f.y, left: f.x + f.w, right: 0, height: f.h }]} />
          <Animated.View
            pointerEvents="none"
            style={[
              styles.ring,
              {
                left: f.x,
                top: f.y,
                width: f.w,
                height: f.h,
                borderColor: accent,
                opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.45] }),
                transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }) }],
              },
            ]}
          />
        </>
      ) : (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: dim }]} />
      )}

      <View
        style={[
          styles.bubble,
          { backgroundColor: theme.surface, borderColor: accent },
          bubbleTop !== undefined ? { top: bubbleTop } : { bottom: bubbleBottom },
        ]}
      >
        <View style={[styles.bubbleHead, isRTL && styles.rowReverse]}>
          <View style={[styles.badge, { backgroundColor: accent }]}>
            <Ionicons name="play" size={11} color="#FFFFFF" />
            <Text style={styles.badgeText}>{ar ? 'عرض توضيحي' : 'Demo'}</Text>
          </View>
          <Text style={[styles.count, { color: theme.textMuted }]}>
            {index + 1}/{total}
          </Text>
        </View>
        {!!(ar ? step.titleAr : step.titleEn) && (
          <Text style={[styles.title, { color: theme.text }, isRTL && styles.textRight]}>
            {ar ? step.titleAr : step.titleEn}
          </Text>
        )}
        <Text style={[styles.text, { color: theme.textSecondary }, isRTL && styles.textRight]}>
          {ar ? step.textAr : step.textEn}
        </Text>
        <View style={[styles.controls, isRTL && styles.rowReverse]}>
          <Pressable onPress={onExit} hitSlop={6} style={styles.textBtn} accessibilityRole="button">
            <Text style={[styles.textBtnLabel, { color: theme.textMuted }]}>{ar ? 'إنهاء' : 'Exit'}</Text>
          </Pressable>
          <View style={[styles.rightBtns, isRTL && styles.rowReverse]}>
            <Pressable
              onPress={onPause}
              accessibilityRole="button"
              accessibilityLabel={paused ? (ar ? 'متابعة' : 'Resume') : ar ? 'إيقاف مؤقت' : 'Pause'}
              style={({ pressed }) => [styles.iconBtn, { borderColor: theme.border }, pressed && { opacity: 0.7 }]}
            >
              <Ionicons name={paused ? 'play' : 'pause'} size={18} color={theme.text} />
            </Pressable>
            <Pressable
              onPress={onNext}
              accessibilityRole="button"
              style={({ pressed }) => [styles.nextBtn, { backgroundColor: accent }, pressed && { opacity: 0.85 }]}
            >
              <Text style={styles.nextText}>
                {index + 1 >= total ? (ar ? 'العب الآن' : 'Play now') : ar ? 'التالي' : 'Next'}
              </Text>
              <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dim: { position: 'absolute' },
  ring: { position: 'absolute', borderWidth: 3, borderRadius: 12 },
  bubble: {
    position: 'absolute',
    left: 14,
    right: 14,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    ...SHADOWS.card,
  },
  rowReverse: { flexDirection: 'row-reverse' },
  textRight: { textAlign: 'right' },
  bubbleHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  count: { fontSize: 12, fontWeight: '700' },
  title: { fontSize: 17, fontWeight: '900', marginBottom: 2 },
  text: { fontSize: 14.5, fontWeight: '600', lineHeight: 20 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  rightBtns: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  textBtn: { paddingVertical: 6, paddingHorizontal: 4 },
  textBtnLabel: { fontSize: 14, fontWeight: '800' },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
  },
  nextText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
});

/**
 * Finds on-screen pieces (cards, tiles, piles) by id for demo spotlights.
 * Give a piece `ref={registry.tag(id)}`; later `registry.rect(id)` measures it.
 */
export class ViewRegistry {
  private nodes = new Map<string, ViewHandle>();
  private tags = new Map<string, (el: ViewHandle | null) => void>();

  tag(id: string): (el: ViewHandle | null) => void {
    let fn = this.tags.get(id);
    if (!fn) {
      fn = (el) => {
        if (el) this.nodes.set(id, el);
        else this.nodes.delete(id);
      };
      this.tags.set(id, fn);
    }
    return fn;
  }

  rect(id: string): Promise<Rect | null> {
    return measureNode(this.nodes.get(id) ?? null);
  }

  /** Bounding box around several pieces (missing ones are ignored). */
  async union(ids: string[]): Promise<Rect | null> {
    const rects = (await Promise.all(ids.map((id) => this.rect(id)))).filter((r): r is Rect => !!r);
    if (rects.length === 0) return null;
    const x = Math.min(...rects.map((r) => r.x));
    const y = Math.min(...rects.map((r) => r.y));
    const right = Math.max(...rects.map((r) => r.x + r.width));
    const bottom = Math.max(...rects.map((r) => r.y + r.height));
    return { x, y, width: right - x, height: bottom - y };
  }
}

export function useViewRegistry(): ViewRegistry {
  const [registry] = useState(() => new ViewRegistry());
  return registry;
}
