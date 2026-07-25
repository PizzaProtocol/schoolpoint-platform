import { useMemo } from 'react';
import { useNavigationStore } from '../store/navigationStore';
import { resolveNavigationTarget } from '../../../shared/navigation/NavigationRouteResolver';
import type { NavigationTarget } from '../../../shared/navigation/NavigationTarget';

export function useNodeRoute(code: string): string | null {
  const target = useNavigationStore((s) => s.targetByCode[code] ?? null);
  const workspaceId = useNavigationStore((s) => s.workspaceId);

  console.log('[NODE_ROUTE]', {
    code,
    target,
    workspaceId,
  });

  return useMemo(() => {
    const route =
      target && workspaceId
        ? resolveNavigationTarget(target as NavigationTarget, workspaceId)
        : null;

    console.log('[NODE_ROUTE_RESULT]', {
      code,
      target,
      workspaceId,
      route,
    });

    return route;
  }, [target, workspaceId]);
}
