import { useEffect, type ReactNode } from 'react';
import { useAuthState } from '../../app/providers/AuthProvider';
import { useContextStore } from './context.store';
import { contextApi } from './context.api';
import { authStorageService } from '../services/auth';

interface ContextProviderProps {
  children: ReactNode;
}

export const ContextProvider = ({ children }: ContextProviderProps) => {
  const { user } = useAuthState();
  const initialized = useContextStore((s) => s.initialized);
  const initialize = useContextStore((s) => s.initialize);
  const markInitialized = useContextStore((s) => s.markInitialized);

  useEffect(() => {
    if (!user || !authStorageService.getAccessToken()) {
      useContextStore.getState().clear();
      return;
    }

    if (initialized) return;

    let cancelled = false;

    contextApi.getContext()
      .then((ctx) => {
        if (!cancelled) {
          initialize(ctx);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          if (import.meta.env.DEV) {
            console.error('Failed to initialize context', error);
          }
          useContextStore.getState().clear();
          markInitialized();
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user, initialized, initialize, markInitialized]);

  return children;
};
