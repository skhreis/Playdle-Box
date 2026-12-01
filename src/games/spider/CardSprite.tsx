import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { CardData, PlayingCard } from '../../components/PlayingCard';
import type { ArcadeSkin } from '../../data/extraSkins';
import { PRESS_NOW, type ViewHandle, type ViewRef } from '../../components/CardDrag';

/**
 * Absolutely positioned playing card that slides to its (x, y) whenever the
 * board layout changes, flips when turned face up, lifts when selected and
 * shakes when given the shared `shake` value. Used by Spider and FreeCell.
 */

const ZERO = new Animated.Value(0);

interface CardSpriteProps {
  card: CardData;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  /** Where the card starts when it first mounts (deal animation). */
  originX: number;
  originY: number;
  /** Delay before the first slide (deal stagger). */
  delay: number;
  selected: boolean;
  compact: boolean;
  shake?: Animated.Value;
  skin: ArcadeSkin;
  onPress: (id: string) => void;
  /** Touch down: lets the table pick this card up if the finger drags. */
  onPressIn?: (id: string, ref: ViewRef) => void;
  /** Being carried by a drag (drawn by the drag overlay instead). */
  hidden?: boolean;
  /** Just dropped here by a drag: jump to (x, y) instead of sliding. */
  snap?: boolean;
  /** Callback ref on the card view (demo spotlights find cards with it). */
  register?: (el: ViewHandle | null) => void;
}

export const CardSprite = React.memo(function CardSprite({
  card,
  x,
  y,
  z,
  width,
  height,
  originX,
  originY,
  delay,
  selected,
  compact,
  shake,
  skin,
  onPress,
  onPressIn,
  hidden = false,
  snap = false,
  register,
}: CardSpriteProps) {
  const [pos] = useState(() => new Animated.ValueXY({ x: originX, y: originY }));
  const [flip] = useState(() => new Animated.Value(1));
  const mountedRef = useRef(false);
  const touchRef = useRef<ViewHandle | null>(null);
  const faceUp = card.faceUp !== false;
  const prevFaceRef = useRef(faceUp);

  useEffect(() => {
    const first = !mountedRef.current;
    mountedRef.current = true;
    if (!first && snap) {
      pos.stopAnimation();
      pos.setValue({ x, y });
      return;
    }
    const anim = Animated.timing(pos, {
      toValue: { x, y },
      duration: first ? 320 : 230,
      delay: first ? delay : 0,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [pos, x, y, delay, snap]);

  useEffect(() => {
    if (faceUp && !prevFaceRef.current) {
      flip.setValue(0);
      Animated.spring(flip, { toValue: 1, friction: 7, tension: 140, useNativeDriver: true }).start();
    }
    prevFaceRef.current = faceUp;
  }, [faceUp, flip]);

  const translateX = useMemo(() => Animated.add(pos.x, shake ?? ZERO), [pos, shake]);
  const scaleX = useMemo(
    () => flip.interpolate({ inputRange: [0, 1], outputRange: [0.05, 1] }),
    [flip]
  );

  return (
    <Animated.View
      ref={register}
      style={[
        styles.sprite,
        { zIndex: z, transform: [{ translateX }, { translateY: pos.y }, { scaleX }] },
        hidden && styles.hidden,
      ]}
    >
      <Pressable
        ref={touchRef}
        onPress={() => onPress(card.id)}
        onPressIn={onPressIn ? () => onPressIn(card.id, touchRef) : undefined}
        hitSlop={2}
        {...PRESS_NOW}
      >
        <PlayingCard
          card={card}
          width={width}
          height={height}
          selected={selected}
          compact={compact}
          cardBackColors={skin.cardBack}
          cardBackArt={skin.cardBackArt}
        />
      </Pressable>
    </Animated.View>
  );
});

/** Empty pile outline (empty column, free cell, foundation). */
export const CardSlot = React.memo(function CardSlot({
  x,
  y,
  width,
  height,
  skin,
  label,
  onPress,
  highlight = false,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  skin: ArcadeSkin;
  label?: string;
  onPress?: () => void;
  highlight?: boolean;
}) {
  const radius = Math.max(6, Math.round(width * 0.14));
  const body = (
    <View
      style={[
        styles.slot,
        {
          width,
          height,
          borderRadius: radius,
          borderColor: highlight ? skin.accent : skin.border,
          backgroundColor: skin.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.45)',
        },
      ]}
    >
      {!!label && (
        <Text
          style={[styles.slotLabel, { color: skin.textMuted, fontSize: Math.max(12, Math.round(width * 0.38)) }]}
        >
          {label}
        </Text>
      )}
    </View>
  );
  return (
    <View style={[styles.sprite, { left: x, top: y, zIndex: 0 }]}>
      {onPress ? <Pressable onPress={onPress}>{body}</Pressable> : body}
    </View>
  );
});

export interface CardMetrics {
  width: number;
  height: number;
  compact: boolean;
  faceUpOffset: number;
  faceDownOffset: number;
}

/** Card size plus the tight overlap that still shows each card's rank row. */
export function cardMetrics(width: number): CardMetrics {
  const w = Math.max(20, Math.floor(width));
  const h = Math.round(w * 1.4);
  const compact = w < 44;
  const faceUpOffset = compact ? 19 : Math.max(16, Math.round(w * 0.33)) + 8;
  const faceDownOffset = Math.max(4, Math.round(h * 0.1));
  return { width: w, height: h, compact, faceUpOffset, faceDownOffset };
}

/**
 * Y positions for a column, compressed so the last card never goes below
 * `maxHeight` (measured from the column top).
 */
export function columnOffsets(cards: CardData[], m: CardMetrics, maxHeight: number): number[] {
  const raw: number[] = [];
  let total = 0;
  for (let i = 0; i < cards.length - 1; i++) {
    const off = cards[i].faceUp === false ? m.faceDownOffset : m.faceUpOffset;
    raw.push(off);
    total += off;
  }
  const avail = Math.max(0, maxHeight - m.height);
  const factor = total > avail && total > 0 ? avail / total : 1;
  const ys: number[] = [];
  let y = 0;
  for (let i = 0; i < cards.length; i++) {
    ys.push(Math.round(y));
    if (i < raw.length) y += raw[i] * factor;
  }
  return ys;
}

/** Plays a short horizontal shake on a shared value. */
export function runShake(value: Animated.Value) {
  value.stopAnimation();
  value.setValue(0);
  Animated.sequence([
    Animated.timing(value, { toValue: 7, duration: 45, useNativeDriver: true }),
    Animated.timing(value, { toValue: -7, duration: 70, useNativeDriver: true }),
    Animated.timing(value, { toValue: 5, duration: 60, useNativeDriver: true }),
    Animated.timing(value, { toValue: -3, duration: 50, useNativeDriver: true }),
    Animated.timing(value, { toValue: 0, duration: 40, useNativeDriver: true }),
  ]).start();
}

const styles = StyleSheet.create({
  sprite: { position: 'absolute', left: 0, top: 0 },
  hidden: { opacity: 0 },
  slot: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotLabel: { fontWeight: '800' },
});
