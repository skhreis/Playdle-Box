import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX = 'playbox_setting_v1:';

/**
 * A small remembered choice for one game (difficulty, board size...).
 * Starts at `initial`, then switches to the saved value once it has loaded.
 * `allowed` guards against stale saved values from older versions.
 *
 *   const [difficulty, setDifficulty] = useGameSetting('spades.difficulty', 'medium', DIFFS);
 */
export function useGameSetting<T extends string>(
  key: string,
  initial: T,
  allowed: readonly T[]
): [T, (value: T) => void, boolean] {
  const [value, setValue] = useState<T>(initial);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(PREFIX + key)
      .then((saved) => {
        if (cancelled) return;
        if (saved !== null && (allowed as readonly string[]).includes(saved)) setValue(saved as T);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
    // The key and allowed values are fixed per call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const update = useCallback(
    (next: T) => {
      setValue(next);
      AsyncStorage.setItem(PREFIX + key, next).catch(() => {});
    },
    [key]
  );

  return [value, update, loaded];
}
