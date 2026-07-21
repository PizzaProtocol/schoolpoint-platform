import { useDeveloperState, useDeveloperActions } from '../context/DeveloperContext';
import type { DeveloperSessionStatus } from '../types/developer';

interface UseDeveloperSessionReturn {
  session: DeveloperSessionStatus;
  enabled: boolean;
  remainingSeconds: number;
  loading: boolean;
  error: string | null;
  enable: () => Promise<void>;
  disable: () => Promise<void>;
}

export const useDeveloperSession = (): UseDeveloperSessionReturn => {
  const { session, loading, error } = useDeveloperState();
  const { enable, disable } = useDeveloperActions();

  return {
    session,
    enabled: session.enabled,
    remainingSeconds: session.remainingSeconds,
    loading,
    error,
    enable,
    disable,
  };
};
