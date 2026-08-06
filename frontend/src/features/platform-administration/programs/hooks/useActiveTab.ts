import { useMemo, type SyntheticEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

interface TabDefinition {
  id: string;
}

export function useActiveTab(tabs: readonly TabDefinition[]) {
  const location = useLocation();
  const navigate = useNavigate();

  const activeTabId = useMemo(() => {
    const match = tabs.find((tab) => location.pathname.endsWith(tab.id));
    return match ? match.id : tabs[0].id;
  }, [tabs, location.pathname]);

  const handleTabChange = (_: SyntheticEvent, newValue: string) => {
    navigate(newValue, { relative: 'path' });
  };

  return { activeTabId, handleTabChange };
}