import { useMemo } from 'react';
import { useNavigationStore } from '../store/navigationStore';
import { resolveNavigationTarget } from '../../../shared/navigation/NavigationRouteResolver';
import type { NavigationTarget } from '../../../shared/navigation/NavigationTarget';

export function useNodeRoute(code: string): string | null {
  const target = useNavigationStore((s) => s.targetByCode[code] ?? null);
  const workspaceId = useNavigationStore((s) => s.workspaceId);

  return useMemo(() => {
    return target && workspaceId
      ? resolveNavigationTarget(target as NavigationTarget, workspaceId)
      : null;
  }, [target, workspaceId]);
}
