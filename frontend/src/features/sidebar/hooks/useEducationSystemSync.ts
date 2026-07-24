import { useEffect, useRef } from 'react';
import { useEducationSystemState } from '../../../features/education-system/context/EducationSystemContext';
import { useNavigationStore } from '../store/navigationStore';

/**
 * Reactively refreshes the navigation tree whenever the active
 * education system (workspace) changes.
 *
 * The first render is always skipped so the initial navigation
 * load is not duplicated.
 */
export function useEducationSystemSync(): void {
  const { current, isSet } = useEducationSystemState();
  const refreshNavigation = useNavigationStore((s) => s.refreshNavigation);

  const prevCode = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (!isSet || !current?.code) return;

    // Skip the very first run — the navigation is already being loaded
    // by Sidebar's own mount effect.
    if (prevCode.current === undefined) {
      prevCode.current = current.code;
      return;
    }

    if (current.code !== prevCode.current) {
      prevCode.current = current.code;
      refreshNavigation();
    }
  }, [current?.code, isSet, refreshNavigation]);
}
