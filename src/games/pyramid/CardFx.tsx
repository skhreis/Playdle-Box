import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { PRESS_NOW, type ViewHandle, type ViewRef } from '../../components/CardDrag';
import { CardData, PlayingCard } from '../../components/PlayingCard';
import type { ArcadeSkin } from '../../data/extraSkins';

/**
 * A face card that can be tapped and picked up by the shared card drag
 * (`onPressIn` hands the touched view to `drag.arm`). `hidden` keeps its place
 * while the drag overlay draws it.
 */
export const TouchCard = React.memo(function TouchCard({
  card,
  width,
  height,
  skin,
  selected = false,
  hidden = false,
  onPress,
  onPressIn,
}: {
  card: CardData;
  width: number;
  height: number;
  skin: ArcadeSkin;
  selected?: boolean;
  hidden?: boolean;
  onPress?: () => void;
  onPressIn?: (view: ViewRef) => void;
}) {
  const touchRef = useRef<ViewHandle | null>(null);
  const face = (
    <PlayingCard
      card={card}
      width={width}
      height={height}
      selected={selected}
      cardBackColors={skin.cardBack}
      cardBackArt={skin.cardBackArt}
    />
  );
  if (!onPress && !onPressIn) {
    return <View style={hidden ? styles.hidden : undefined}>{face}</View>;
  }
  return (
    <Pressable
      ref={touchRef}
      onPress={onPress}
      onPressIn={onPressIn ? () => onPressIn(touchRef) : undefined}
      hitSlop={2}
      style={hidden ? styles.hidden : undefined}
      {...PRESS_NOW}
    >
      {face}
    </Pressable>
  );
});

/**
 * Transient card effects shared by the card games in this folder set
 * (pyramid, tripeaks, crazy_eights): a card that flies between two points, or
 * pops and fades in place. Rendered absolutely over the board, no touches.
 */

export interface Point {
  x: number;
  y: number;
}

export interface Flight {
  key: string;
  card: CardData;
  /** Centre of the card at the start. */
  from: Point;
  /** Centre at the end (fly mode). Omit for pop mode. */
  to?: Point;
  mode: 'fly' | 'pop';
  duration?: number;
  delay?: number;
}

let flightSeq = 0;
export function nextFlightKey(prefix: string): string {
  flightSeq += 1;
  return `${prefix}-${flightSeq}`;
}

/** State helper: list of active flights plus add / finish callbacks. */
export function useFlights() {
  const [flights, setFlights] = useState<Flight[]>([]);
  const add = useCallback((f: Flight | Flight[]) => {
    setFlights((prev) => prev.concat(f));
  }, []);
  const finish = useCallback((key: string) => {
    setFlights((prev) => prev.filter((f) => f.key !== key));
  }, []);
  const clear = useCallback(() => setFlights([]), []);
  return { flights, add, finish, clear };
}

const FlyingCard = React.memo(function FlyingCard({
  flight,
  width,
  height,
  skin,
  onDone,
}: {
  flight: Flight;
  width: number;
  height: number;
  skin: ArcadeSkin;
  onDone: (key: string) => void;
}) {
  const [t] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const anim = Animated.timing(t, {
      toValue: 1,
      duration: flight.duration ?? (flight.mode === 'pop' ? 360 : 340),
      delay: flight.delay ?? 0,
      easing: flight.mode === 'pop' ? Easing.out(Easing.quad) : Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start(({ finished }) => {
      if (finished) onDone(flight.key);
    });
    return () => anim.stop();
  }, [flight, onDone, t]);

  const dx = flight.to ? flight.to.x - flight.from.x : 0;
  const dy = flight.to ? flight.to.y - flight.from.y : 0;
  const style =
    flight.mode === 'pop'
      ? {
          opacity: t.interpolate({ inputRange: [0, 0.35, 1], outputRange: [1, 1, 0] }),
          transform: [{ scale: t.interpolate({ inputRange: [0, 0.3, 1], outputRange: [1, 1.18, 0.4] }) }],
        }
      : {
          transform: [
            { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) },
            { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, dy] }) },
            { scale: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.1, 1] }) },
          ],
        };

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.fly,
        { left: flight.from.x - width / 2, top: flight.from.y - height / 2, width, height },
        style,
      ]}
    >
      <PlayingCard
        card={flight.card}
        width={width}
        height={height}
        cardBackColors={skin.cardBack}
        cardBackArt={skin.cardBackArt}
      />
    </Animated.View>
  );
});

export function FlightLayer({
  flights,
  width,
  height,
  skin,
  onDone,
}: {
  flights: Flight[];
  width: number;
  height: number;
  skin: ArcadeSkin;
  onDone: (key: string) => void;
}) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {flights.map((f) => (
        <FlyingCard key={f.key} flight={f} width={width} height={height} skin={skin} onDone={onDone} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fly: { position: 'absolute', zIndex: 50, elevation: 50 },
  hidden: { opacity: 0 },
});
