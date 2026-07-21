import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { navigationHistory } from './NavigationHistoryStore';

export const NavigationTracker: React.FC = () => {
  const location = useLocation();

  useEffect(() => {
    navigationHistory.push(location.pathname);
  }, [location.pathname]);

  return null;
};
