import { useMemo } from 'react';
import { useNavigationStore } from '../store/navigationStore';
import { resolveNavigationTarget } from '../../../shared/navigation/NavigationRouteResolver';

export function useNodeRoute(code: string): string | null {
  const target = useNavigationStore((s) => s.targetByCode[code] ?? null);
  const workspaceId = useNavigationStore((s) => s.workspaceId);

  return useMemo(() => {
    if (!target || !workspaceId) return null;
    return resolveNavigationTarget(target as any, workspaceId);
  }, [target, workspaceId]);
}
