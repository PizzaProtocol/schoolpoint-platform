import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { developerSessionApi, DeveloperSessionUnavailableError } from '../api';
import { DEVELOPER_REFRESH_INTERVAL_MS } from '../constants/developer';
import { useDeveloperModeStore } from '../store/developerModeStore';
import type { DeveloperSessionStatus } from '../types/developer';

function computeRemaining(expiresAt?: string): number {
  if (!expiresAt) return 0;
  const diff = new Date(expiresAt).getTime() - Date.now();
  return Math.max(0, Math.floor(diff / 1000));
}

const DEFAULT_SESSION: DeveloperSessionStatus = {
  enabled: false,
  remainingSeconds: 0,
};

interface DeveloperState {
  session: DeveloperSessionStatus;
  loading: boolean;
  error: string | null;
}

interface DeveloperActions {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
}

const DeveloperStateContext = createContext<DeveloperState | undefined>(undefined);
const DeveloperActionsContext = createContext<DeveloperActions | undefined>(undefined);

export const DeveloperProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState<DeveloperSessionStatus>(DEFAULT_SESSION);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const refreshingRef = useRef(false);
  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  });

  const setSessionAndClear = useCallback((status: DeveloperSessionStatus) => {
    setSession(status);
    if (!status.enabled) {
      refreshingRef.current = false;
    }
  }, []);

  const handleApiError = useCallback((err: unknown): boolean => {
    if (err instanceof DeveloperSessionUnavailableError) {
      setSession(DEFAULT_SESSION);
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    setLoading(true);
    developerSessionApi
      .getSession()
      .then(setSessionAndClear)
      .catch((err) => {
        if (!handleApiError(err)) {
          setError(err instanceof Error ? err.message : 'Failed to load session');
        }
      })
      .finally(() => setLoading(false));
  }, [setSessionAndClear, handleApiError]);

  const refreshInternal = useCallback(async () => {
    try {
      const result = await developerSessionApi.getSession();
      setSessionAndClear(result);
    } catch (err) {
      handleApiError(err);
    }
  }, [setSessionAndClear, handleApiError]);

  useEffect(() => {
    if (!session.enabled || !session.expiresAt) return;

    const interval = setInterval(() => {
      const current = sessionRef.current;
      if (!current.enabled || !current.expiresAt) return;

      const remaining = computeRemaining(current.expiresAt);

      if (remaining <= 0) {
        if (!refreshingRef.current) {
          refreshingRef.current = true;
          developerSessionApi
            .getSession()
            .then((result) => setSession(result))
            .catch(() => setSession(DEFAULT_SESSION))
            .finally(() => {
              refreshingRef.current = false;
            });
        }
      } else {
        setSession((prev) => ({ ...prev, remainingSeconds: remaining }));
      }
    }, DEVELOPER_REFRESH_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [session.enabled, session.expiresAt]);

  const enable = useCallback(async () => {
    setError(null);
    try {
      await developerSessionApi.enableSession();
      await refreshInternal();
    } catch (err) {
      if (!handleApiError(err)) {
        setError(err instanceof Error ? err.message : 'Failed to enable session');
      }
      throw err;
    }
  }, [refreshInternal, handleApiError]);

  const disable = useCallback(async () => {
    setError(null);
    try {
      await developerSessionApi.disableSession();
      setSession(DEFAULT_SESSION);
    } catch (err) {
      if (!handleApiError(err)) {
        setError(err instanceof Error ? err.message : 'Failed to disable session');
      }
      throw err;
    }
  }, [handleApiError]);

  const stateValue = useMemo<DeveloperState>(
    () => ({ session, loading, error }),
    [session, loading, error],
  );

  const setDevMode = useDeveloperModeStore((s) => s.setActive);

  useEffect(() => {
    setDevMode(session.enabled);
  }, [session.enabled, setDevMode]);

  const actionsValue = useMemo<DeveloperActions>(
    () => ({ enable, disable }),
    [enable, disable],
  );

  return (
    <DeveloperStateContext.Provider value={stateValue}>
      <DeveloperActionsContext.Provider value={actionsValue}>
        {children}
      </DeveloperActionsContext.Provider>
    </DeveloperStateContext.Provider>
  );
};

export const useDeveloperState = (): DeveloperState => {
  const context = useContext(DeveloperStateContext);
  if (context === undefined) {
    throw new Error('useDeveloperState must be used within a DeveloperProvider');
  }
  return context;
};

export const useDeveloperActions = (): DeveloperActions => {
  const context = useContext(DeveloperActionsContext);
  if (context === undefined) {
    throw new Error('useDeveloperActions must be used within a DeveloperProvider');
  }
  return context;
};

export const useOptionalDeveloperState = (): DeveloperState | null => {
  const context = useContext(DeveloperStateContext);
  return context ?? null;
};
