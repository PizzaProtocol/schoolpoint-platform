import { useEffect, useRef } from 'react';
import { useEducationSystemsList } from '../../reference/education-systems/hooks/useEducationSystems';
import { useEducationSystemState, useEducationSystemActions } from '../context/EducationSystemContext';

/**
 * Determines the initial education system on first load:
 *
 * 1. If a system is already selected (from localStorage) and exists
 *    in the server-provided list — do nothing.
 * 2. If the stored system no longer exists — clear it and
 *    auto-select the first available system.
 * 3. If nothing is stored — auto-select the first available system.
 *
 * Must be used inside EducationSystemProvider.
 */
export function useEducationSystemBootstrap(): void {
  const { data: systems } = useEducationSystemsList();
  const { current, isSet } = useEducationSystemState();
  const { setCurrent, clear } = useEducationSystemActions();

  const bootstrapped = useRef(false);

  useEffect(() => {
    if (bootstrapped.current) return;
    if (!systems || systems.length === 0) return;

    if (isSet && current) {
      const stillExists = systems.some((s) => s.id === current.id);
      if (stillExists) {
        bootstrapped.current = true;
        return;
      }
      // Stored system was deleted — clear it and fall through to auto-select
      clear();
    }

    const first = systems[0];
    setCurrent({ id: first.id, code: first.code, name: first.name });
    bootstrapped.current = true;
  }, [systems, current, isSet, setCurrent, clear]);
}
