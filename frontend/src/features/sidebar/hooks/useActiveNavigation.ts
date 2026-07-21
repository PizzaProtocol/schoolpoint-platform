import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { getNavigationIndex } from '../../../shared/navigation/services/NavigationIndexService';

export function useActiveNavigation() {
  const location = useLocation();

  return useMemo(() => {
    const index = getNavigationIndex();
    if (!index.isBuilt()) return { activeNode: undefined, activeCode: null };
    const active = index.getByRoute(location.pathname);
    return {
      activeNode: active ?? undefined,
      activeCode: active?.code ?? null,
    };
  }, [location.pathname]);
}
