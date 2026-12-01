import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text } from 'react-native';
import { PRESS_NOW, type ViewHandle, type ViewRef } from '../../components/CardDrag';
import { CardData, isRedSuit, PlayingCard, SUIT_SYMBOLS } from '../../components/PlayingCard';
import type { CardBackArtKey } from '../../data/artAssets';

interface SlideCardProps {
  card: CardData;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Where the card appears from when it first mounts (deal / play from a seat). */
  fromX?: number;
  fromY?: number;
  z: number;
  faceDown?: boolean;
  selected?: boolean;
  disabled?: boolean;
  /** Shows a small suit under the rank so overlapped cards stay readable. */
  showIndexSuit?: boolean;
  ringColor: string;
  /** Optional dot in the corner, e.g. for the card just drawn. */
  marker?: string;
  cardBack: { bg: string; inner: string; border: string };
  cardBackArt: CardBackArtKey;
  onPress?: (id: string) => void;
  /** Touch down: lets the table pick this card up if the finger drags. */
  onPressIn?: (id: string, view: ViewRef) => void;
  /** Being carried by a drag (drawn by the drag overlay instead). */
  hidden?: boolean;
  /** Just dropped here by a drag: jump to (x, y) instead of sliding. */
  snap?: boolean;
  /** Callback ref on the card view (demo spotlights find cards with it). */
  register?: (el: ViewHandle | null) => void;
}

/** A playing card that springs to its (x, y) target whenever it changes. */
export const SlideCard = React.memo(function SlideCard({
  card,
  x,
  y,
  w,
  h,
  fromX,
  fromY,
  z,
  faceDown = false,
  selected = false,
  disabled = false,
  showIndexSuit = false,
  ringColor,
  marker,
  cardBack,
  cardBackArt,
  onPress,
  onPressIn,
  hidden = false,
  snap = false,
  register,
}: SlideCardProps) {
  const [pos] = useState(
    () => new Animated.ValueXY(snap ? { x, y } : { x: fromX ?? x, y: fromY ?? y })
  );
  const touchRef = useRef<ViewHandle | null>(null);

  useEffect(() => {
    if (snap) {
      // Dropped here by a drag: the overlay already glided it in.
      pos.stopAnimation();
      pos.setValue({ x, y });
      return;
    }
    Animated.spring(pos, {
      toValue: { x, y },
      friction: 9,
      tension: 80,
      useNativeDriver: true,
    }).start();
  }, [pos, x, y, snap]);

  const handlePress = useCallback(() => onPress?.(card.id), [card.id, onPress]);
  const handlePressIn = useCallback(() => onPressIn?.(card.id, touchRef), [card.id, onPressIn]);
  const faceCard = faceDown ? { ...card, faceUp: false } : card;
  const rankSize = Math.max(14, Math.round(w * 0.31));

  const face = (
    <PlayingCard
      card={faceCard}
      width={w}
      height={h}
      disabled={disabled}
      cardBackColors={cardBack}
      cardBackArt={cardBackArt}
    />
  );

  return (
    <Animated.View
      ref={register}
      style={[
        styles.wrap,
        { zIndex: z, elevation: z, transform: pos.getTranslateTransform() },
        hidden && styles.hidden,
      ]}
    >
      {onPress || onPressIn ? (
        <Pressable
          ref={touchRef}
          onPress={onPress ? handlePress : undefined}
          onPressIn={onPressIn ? handlePressIn : undefined}
          {...PRESS_NOW}
        >
          {face}
        </Pressable>
      ) : (
        face
      )}
      {showIndexSuit && !faceDown && (
        <Text
          pointerEvents="none"
          style={[
            styles.indexSuit,
            {
              top: rankSize + 4,
              fontSize: Math.round(rankSize * 0.78),
              lineHeight: Math.round(rankSize * 0.9),
              color: isRedSuit(card.suit) ? '#E11D48' : '#0F172A',
              opacity: disabled ? 0.45 : 1,
            },
          ]}
        >
          {SUIT_SYMBOLS[card.suit]}
        </Text>
      )}
      {marker && !faceDown && (
        <Animated.View pointerEvents="none" style={[styles.marker, { backgroundColor: marker }]} />
      )}
      {selected && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.ring,
            { borderColor: ringColor, borderRadius: Math.max(6, Math.round(w * 0.14)) },
          ]}
        />
      )}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, top: 0 },
  hidden: { opacity: 0 },
  indexSuit: { position: 'absolute', left: 5 },
  marker: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  ring: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    borderWidth: 3,
  },
});
