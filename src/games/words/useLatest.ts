import { useCallback, useLayoutEffect, useRef } from 'react';

/**
 * A ref that always holds the latest committed `value`, for gesture handlers
 * and timers that must read current props/state without being recreated.
 */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}

/**
 * A callback with a stable identity that always runs the latest `fn`. Lets a
 * memoized board keep its props stable while the screen re-renders each second.
 * Only call it from event handlers, never during render.
 */
export function useStableCallback<A extends unknown[], R>(fn: (...args: A) => R) {
  const ref = useLatest(fn);
  return useCallback((...args: A) => ref.current(...args), [ref]);
}
