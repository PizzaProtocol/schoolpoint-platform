import { useCallback, useEffect, useState } from 'react';
import type { LocalPreference } from '../model/localPreference';

/**
 * Generic display-preference state (Phase 3).
 *
 * Owns the in-memory value (initialized once from storage) and re-syncs from
 * storage on `storage` / preference events. Setting writes through to
 * storage and broadcasts, so sibling instances converge without direct
 * coupling. Listeners only read — they never write back, so no event cycles.
 */
export function useLocalPreference<T>(preference: LocalPreference<T>): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => preference.read());

  useEffect(() => {
    const sync = (): void => {
      setValue(preference.read());
    };
    window.addEventListener('storage', sync);
    window.addEventListener(preference.eventName, sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener(preference.eventName, sync);
    };
  }, [preference]);

  const set = useCallback(
    (next: T) => {
      setValue(next);
      preference.write(next);
    },
    [preference],
  );

  return [value, set];
}
