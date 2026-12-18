import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { User } from '../../shared/types';
import { Role } from '../../shared/types/rbac';
import { createSessionManager } from '../../shared/auth/createSessionManager';
import type { SessionState } from '../../shared/auth/sessionMachine';
import { authEventBus } from '../../shared/services/auth';

// ─── Split contexts ──────────────────────────────────────────────
// State context re-renders on every auth change.
// Actions context is stable — no re-render from state changes alone.

interface AuthState {
  user: User | null;
  accessToken: string | null;
  isLoading: boolean;
  isSystemAdmin: boolean;
  isAuthenticated: boolean;
  isPasswordChangeRequired: boolean;
}

interface AuthActions {
  login: (accessToken: string, user: User) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: (updatedUser: User) => void;
  reloadIdentity: () => Promise<User | null>;
}

type AuthContextType = AuthState & AuthActions;

const AuthStateContext = createContext<AuthState | undefined>(undefined);
const AuthActionsContext = createContext<AuthActions | undefined>(undefined);

// ─── Provider ────────────────────────────────────────────────────

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const queryClient = useQueryClient();

  // SessionManager created synchronously — exists from first commit.
  const [manager] = useState(() => createSessionManager(queryClient));

  // React mirrors SessionManager state atomically.
  const [state, setState] = useState<SessionState>(() => manager.getState());

  // Wire lifecycle: subscribe → boot.
  // NOTE: We intentionally do NOT call manager.dispose() in the cleanup.
  // React 18+ StrictMode mounts → unmounts → remounts, which would dispose
  // the singleton SessionManager before the second mount can subscribe.
  // The manager is garbage-collected when the component tree unmounts for real.
  useEffect(() => {
    const unsub = manager.subscribe((s) => {
      setState(s);
    });
    void manager.boot();
    return unsub;
  }, [manager]);

  // Derived from user (session-phase-independent).
  const isSystemAdmin = state.user?.roles?.includes(Role.SYSTEM_ADMIN) ?? false;
  const isPasswordChangeRequired = state.user?.mustChangePassword ?? false;

  // ─── Actions (thin React wrappers) ─────────────────────────────
  // Manager is synchronous — no ref, no optional chaining.

  const login = useCallback(async (token: string, userData: User): Promise<void> => {
    await manager.login(token, userData);
  }, [manager]);

  const logout = useCallback(async (): Promise<void> => {
    await manager.logout();
  }, [manager]);

  const refreshUser = useCallback((updatedUser: User): void => {
    manager.refreshUser(updatedUser);
  }, [manager]);

  const reloadIdentity = useCallback(async (): Promise<User | null> => {
    return manager.reloadIdentity();
  }, [manager]);

  // ─── Cross-tab session sync ────────────────────────────────────

  useEffect(() => {
    const unsub = authEventBus.subscribe(() => {
      void logout();
    });
    return unsub;
  }, [logout]);

  // ─── Context values ────────────────────────────────────────────

  const stateValue = useMemo<AuthState>(
    () => ({
      user: state.user,
      accessToken: state.accessToken,
      isLoading: state.isLoading,
      isSystemAdmin,
      isAuthenticated: state.isAuthenticated,
      isPasswordChangeRequired,
    }),
    [state, isSystemAdmin, isPasswordChangeRequired],
  );

  const actionsValue = useMemo<AuthActions>(
    () => ({ login, logout, refreshUser, reloadIdentity }),
    [login, logout, refreshUser, reloadIdentity],
  );

  return (
    <AuthStateContext.Provider value={stateValue}>
      <AuthActionsContext.Provider value={actionsValue}>
        {children}
      </AuthActionsContext.Provider>
    </AuthStateContext.Provider>
  );
};

// ─── Hooks ───────────────────────────────────────────────────────

export const useAuthState = (): AuthState => {
  const context = useContext(AuthStateContext);
  if (context === undefined) {
    throw new Error('useAuthState must be used within an AuthProvider');
  }
  return context;
};

/**
 * Tolerant auth state for presentational components that may be mounted
 * outside the app providers (unit tests, standalone previews). Returns null
 * when no AuthProvider is present instead of throwing.
 */
export const useOptionalAuthState = (): AuthState | null =>
  useContext(AuthStateContext) ?? null;

export const useAuthActions = (): AuthActions => {
  const context = useContext(AuthActionsContext);
  if (context === undefined) {
    throw new Error('useAuthActions must be used within an AuthProvider');
  }
  return context;
};

export const useAuth = (): AuthContextType => {
  const state = useAuthState();
  const actions = useAuthActions();
  return { ...state, ...actions };
};
