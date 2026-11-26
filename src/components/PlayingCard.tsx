import React, { useEffect, useState } from 'react';
import { Animated, Image, Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { ART_ASSETS, CardBackArtKey } from '../data/artAssets';
import { COLORS, SHADOWS } from '../theme';

export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;

export interface CardData {
  id: string;
  suit: Suit;
  rank: Rank;
  faceUp?: boolean;
}

export const SUIT_SYMBOLS: Record<Suit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

export function isRedSuit(suit: Suit): boolean {
  return suit === 'hearts' || suit === 'diamonds';
}

export function rankLabel(rank: Rank): string {
  if (rank === 1) return 'A';
  if (rank === 11) return 'J';
  if (rank === 12) return 'Q';
  if (rank === 13) return 'K';
  return String(rank);
}

interface PlayingCardProps {
  card: CardData;
  width?: number;
  height?: number;
  selected?: boolean;
  highlighted?: boolean;
  disabled?: boolean;
  compact?: boolean;
  animateEntrance?: boolean;
  cardBackColors?: { bg: string; inner: string; border: string };
  cardBackArt?: CardBackArtKey;
  onPress?: () => void;
  style?: ViewStyle;
}

export const PlayingCard = React.memo(function PlayingCard({
  card,
  width = 48,
  height = 68,
  selected = false,
  highlighted = false,
  disabled = false,
  compact = false,
  animateEntrance = false,
  cardBackColors,
  cardBackArt = 'emerald',
  onPress,
  style,
}: PlayingCardProps) {
  const red = isRedSuit(card.suit);
  const symbol = SUIT_SYMBOLS[card.suit];
  const label = rankLabel(card.rank);
  const faceUp = card.faceUp !== false;

  const [liftAnim] = useState(() => new Animated.Value(selected ? 1 : 0));
  const [pressAnim] = useState(() => new Animated.Value(1));
  const [entranceAnim] = useState(() => new Animated.Value(animateEntrance ? 0 : 1));
  const [pulseAnim] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!animateEntrance) return;
    Animated.spring(entranceAnim, {
      toValue: 1,
      friction: 6,
      tension: 150,
      useNativeDriver: true,
    }).start();
  }, [animateEntrance, entranceAnim]);

  useEffect(() => {
    Animated.spring(liftAnim, {
      toValue: selected ? 1 : 0,
      friction: 7,
      tension: 160,
      useNativeDriver: true,
    }).start();
  }, [liftAnim, selected]);

  useEffect(() => {
    if (!highlighted) {
      pulseAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.06,
          duration: 420,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 420,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [highlighted, pulseAnim]);

  const translateY = liftAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -7],
  });

  const entranceScale = entranceAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.68, 1],
  });

  const animatedStyle = {
    opacity: animateEntrance ? entranceAnim : 1,
    transform: [
      { translateY },
      { scale: Animated.multiply(Animated.multiply(pressAnim, entranceScale), pulseAnim) },
    ],
  };

  const handlePressIn = () => {
    if (disabled) return;
    Animated.spring(pressAnim, {
      toValue: 0.94,
      friction: 8,
      tension: 200,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(pressAnim, {
      toValue: 1,
      friction: 6,
      tension: 180,
      useNativeDriver: true,
    }).start();
  };

  const courtImage =
    card.rank === 1
      ? ART_ASSETS.court.ace
      : card.rank === 11
        ? ART_ASSETS.court.jack
        : card.rank === 12
          ? ART_ASSETS.court.queen
          : card.rank === 13
            ? ART_ASSETS.court.king
            : null;
  const isCourt = courtImage !== null;
  const cardRadius = Math.max(6, Math.round(width * 0.14));

  const cardInner = faceUp ? (
    <Animated.View
      style={[
        styles.card,
        isCourt && styles.courtCard,
        { width, height, borderRadius: cardRadius },
        selected && styles.selected,
        highlighted && styles.highlighted,
        disabled && styles.disabled,
        animatedStyle,
        style,
      ]}
    >
      <View style={styles.topRow}>
        <Text
          style={[
            styles.rank,
            {
              color: red ? '#E11D48' : '#0F172A',
              fontSize: compact ? 12 : Math.max(14, Math.round(width * 0.31)),
              lineHeight: compact ? 14 : Math.max(16, Math.round(width * 0.33)),
            },
          ]}
        >
          {label}
        </Text>
        <Text
          style={[
            styles.miniSuit,
            {
              color: red ? '#E11D48' : '#0F172A',
              fontSize: compact ? 11 : Math.max(13, Math.round(width * 0.27)),
              lineHeight: compact ? 13 : Math.max(15, Math.round(width * 0.29)),
            },
          ]}
        >
          {symbol}
        </Text>
      </View>

      {!compact && (
        <View style={styles.centerWrap}>
          {isCourt ? (
            <Image
              source={courtImage}
              style={{
                width: Math.round(width * 0.78),
                height: Math.round(width * 0.78),
                borderRadius: Math.round(width * 0.39),
              }}
              resizeMode="cover"
            />
          ) : (
            <Text
              style={[
                styles.centerSuit,
                {
                  color: red ? '#E11D48' : '#0F172A',
                  fontSize: Math.max(22, Math.round(width * 0.5)),
                },
              ]}
            >
              {symbol}
            </Text>
          )}
        </View>
      )}
    </Animated.View>
  ) : (
    <Animated.View
      style={[
        styles.card,
        styles.cardBack,
        cardBackColors && {
          backgroundColor: cardBackColors.bg,
          borderColor: cardBackColors.border,
        },
        { width, height, borderRadius: cardRadius },
        highlighted && styles.highlighted,
        animatedStyle,
        style,
      ]}
    >
      <Image
        source={ART_ASSETS.cardBacks[cardBackArt]}
        style={[styles.cardBackImg, { borderRadius: Math.max(4, cardRadius - 2) }]}
        resizeMode="cover"
      />
    </Animated.View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled}
      >
        {cardInner}
      </Pressable>
    );
  }
  return cardInner;
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 3,
    justifyContent: 'space-between',
    ...SHADOWS.playingCard,
  },
  courtCard: {
    borderColor: '#F59E0B',
    borderWidth: 1.5,
    backgroundColor: '#FFFDF7',
  },
  selected: {
    borderWidth: 2.5,
    borderColor: COLORS.primary,
  },
  highlighted: {
    borderWidth: 2.5,
    borderColor: COLORS.gold,
  },
  disabled: {
    opacity: 0.45,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 1,
  },
  rank: {
    fontWeight: '800',
    lineHeight: 15,
  },
  miniSuit: {
    lineHeight: 14,
  },
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerSuit: {
    textAlign: 'center',
  },
  cardBack: {
    backgroundColor: '#0F172A',
    borderColor: '#FFFFFF',
    borderWidth: 2,
    padding: 2,
    overflow: 'hidden',
  },
  cardBackImg: {
    width: '100%',
    height: '100%',
  },
});
