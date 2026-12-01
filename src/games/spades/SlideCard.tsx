import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text } from 'react-native';
import { CardData, isRedSuit, PlayingCard, SUIT_SYMBOLS } from '../../components/PlayingCard';
import { PRESS_NOW, type ViewHandle, type ViewRef } from '../../components/CardDrag';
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
  /** Gold pulsing border (hints, wild cards). */
  highlighted?: boolean;
  /** Pop in when first mounted (ignored if the card mounts already `snap`ped). */
  animateEntrance?: boolean;
  /** Shows a small suit under the rank so overlapped cards stay readable. */
  showIndexSuit?: boolean;
  ringColor: string;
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

const useNative = Platform.OS !== 'web';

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
  highlighted = false,
  animateEntrance = false,
  showIndexSuit = false,
  ringColor,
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
  const [scale] = useState(() => new Animated.Value(1));
  // Entrance is decided once, at mount: a card dropped into place must not pop in.
  const [entrance] = useState(() => animateEntrance && !snap);
  const touchRef = useRef<ViewHandle | null>(null);
  const widthRef = useRef(w);

  useEffect(() => {
    const prevW = widthRef.current;
    widthRef.current = w;
    if (snap) {
      // Dropped by a drag: sit exactly where the carried card was released.
      pos.stopAnimation();
      pos.setValue({ x, y });
      if (prevW !== w && w > 0) {
        // The carried card was a different size: shrink/grow into place.
        scale.setValue(prevW / w);
        Animated.timing(scale, {
          toValue: 1,
          duration: 140,
          easing: Easing.out(Easing.quad),
          useNativeDriver: useNative,
        }).start();
      }
      return;
    }
    const anim = Animated.spring(pos, {
      toValue: { x, y },
      friction: 9,
      tension: 80,
      useNativeDriver: useNative,
    });
    anim.start();
    return () => anim.stop();
  }, [pos, scale, x, y, w, snap]);

  const handlePress = useCallback(() => onPress?.(card.id), [card.id, onPress]);
  const handlePressIn = useCallback(
    () => onPressIn?.(card.id, touchRef),
    [card.id, onPressIn]
  );
  const faceCard = faceDown ? { ...card, faceUp: false } : card;
  const rankSize = Math.max(14, Math.round(w * 0.31));

  return (
    <Animated.View
      ref={register}
      style={[
        styles.wrap,
        {
          zIndex: z,
          elevation: z,
          transform: [...pos.getTranslateTransform(), { scale }],
        },
        hidden && styles.hidden,
      ]}
    >
      <Pressable
        ref={touchRef}
        onPress={onPress ? handlePress : undefined}
        onPressIn={onPressIn ? handlePressIn : undefined}
        disabled={disabled || !onPress}
        {...PRESS_NOW}
      >
        <PlayingCard
          card={faceCard}
          width={w}
          height={h}
          disabled={disabled}
          highlighted={highlighted}
          animateEntrance={entrance}
          cardBackColors={cardBack}
          cardBackArt={cardBackArt}
        />
      </Pressable>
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
  ring: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    borderWidth: 3,
  },
});
