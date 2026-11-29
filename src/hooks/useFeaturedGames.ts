import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ALL_GAME_IDS, AnyGameId } from '../games/registry';

const STORAGE_KEY = 'playbox_featured_v1';
export const FEATURED_COUNT = 4;

interface Rotation {
  order: AnyGameId[];
  next: number;
}

function shuffled(avoidFirst: AnyGameId[] = []): AnyGameId[] {
  const ids = [...ALL_GAME_IDS];
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  // Don't open a fresh cycle with a game that was just featured.
  const fresh = ids.filter((id) => !avoidFirst.includes(id));
  const recent = ids.filter((id) => avoidFirst.includes(id));
  return [...fresh.slice(0, FEATURED_COUNT), ...recent, ...fresh.slice(FEATURED_COUNT)];
}

function isValid(r: Partial<Rotation> | null): r is Rotation {
  return (
    !!r &&
    Array.isArray(r.order) &&
    r.order.length === ALL_GAME_IDS.length &&
    ALL_GAME_IDS.every((id) => r.order!.includes(id)) &&
    typeof r.next === 'number'
  );
}

/**
 * Picks this launch's featured games: the next 4 of a shuffled rotation of
 * every game, saved between launches, so each app open shows a new set and
 * every game gets its turn before the order reshuffles.
 */
async function pickForThisLaunch(): Promise<AnyGameId[]> {
  let rotation: Rotation | null = null;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<Rotation>) : null;
    if (isValid(parsed)) rotation = parsed;
  } catch {
    // Fall through to a fresh rotation.
  }

  let { order, next } = rotation ?? { order: shuffled(), next: 0 };
  if (next + FEATURED_COUNT > order.length) {
    const last = order.slice(Math.max(0, next - FEATURED_COUNT), next);
    order = shuffled(last);
    next = 0;
  }
  const picked = order.slice(next, next + FEATURED_COUNT);
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ order, next: next + FEATURED_COUNT })).catch(
    () => {}
  );
  return picked;
}

// One pick per app launch, shared by every screen that asks.
let launchPick: Promise<AnyGameId[]> | null = null;

export function useFeaturedGames(): AnyGameId[] | null {
  const [games, setGames] = useState<AnyGameId[] | null>(null);
  useEffect(() => {
    let alive = true;
    if (!launchPick) launchPick = pickForThisLaunch();
    launchPick.then((ids) => {
      if (alive) setGames(ids);
    });
    return () => {
      alive = false;
    };
  }, []);
  return games;
}
