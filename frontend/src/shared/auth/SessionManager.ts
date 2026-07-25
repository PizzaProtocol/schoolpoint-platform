import type { User } from '../types';
import type { AuthStorage } from '../services/auth/authStorageService';
import type { IdentityMeDto } from '../api/auth-dto.types';
import { mapIdentity } from './AuthMapper';
import { validateUser } from './validateUser';
import { IdentityDiscardedError } from './AuthErrors';
import { SessionPhase, assertTransition, type SessionListener, type SessionState } from './sessionMachine';

interface IdentityApi {
  getMe: (signal?: AbortSignal) => Promise<IdentityMeDto>;
}

export interface SessionManagerDeps {
  identityApi: IdentityApi;
  storage: AuthStorage;
  clearClientState: () => Promise<void>;
  onClearQueryCache: () => void;
}

/**
 * SessionManager — single source of truth for authentication state.
 *
 * Public API:
 *   getState()         — immutable snapshot of current session
 *   subscribe(fn)      — register listener, returns unsubscribe
 *   dispose()          — release all resources (terminal)
 *   boot()             — idempotent; initialize from storage + verify identity
 *   login(token, user) — atomic; all-or-nothing
 *   logout()           — idempotent; singleton promise
 *   refreshUser(user)  — sync; validates + persists + updates state
 *   reloadIdentity()   — async; re-fetches /identity/me via internal token
 *
 * Design invariants:
 * - State lives ONLY inside SessionManager. Consumers read via getState().
 * - Every async operation uses a generation counter (seq) to discard stale responses.
 * - logout() is serialised via a singleton promise — concurrent calls share it.
 * - All phase transitions are validated against a state machine.
 * - After dispose(), every method throws AuthError.
 */
export class SessionManager {
  // ─── Lifecycle ──────────────────────────────────────────────────

  private _disposed = false;

  // ─── Generation counter (stale-response protection) ─────────────

  private seq = 0;
  private inflightController: AbortController | null = null;

  // ─── Singleton logout guard ─────────────────────────────────────

  private logoutPromise: Promise<void> | null = null;

  // ─── Boot idempotency ───────────────────────────────────────────

  private _bootPromise: Promise<void> | null = null;

  // ─── State (single source of truth) ─────────────────────────────

  private _phase: SessionPhase = SessionPhase.BOOTING;
  private _user: User | null = null;
  private _accessToken: string | null = null;

  // ─── Cached snapshot (avoids duplicate object identity) ────────

  private _lastSnapshot: SessionState | null = null;

  // ─── Multi-subscriber support ───────────────────────────────────

  private listeners = new Set<SessionListener>();

  // ─── Dependencies ───────────────────────────────────────────────

  private deps: SessionManagerDeps;

  constructor(deps: SessionManagerDeps) {
    this.deps = deps;
  }

  // ─── Public API ─────────────────────────────────────────────────

  /** Returns a frozen snapshot of the current session. */
  getState(): SessionState {
    this.assertNotDisposed();
    return this.getStateSnapshot();
  }

  /**
   * Subscribe to state changes. Immediately emits the current state.
   * Returns an unsubscribe function — safe to call multiple times.
   */
  subscribe(listener: SessionListener): () => void {
    this.assertNotDisposed();
    this.listeners.add(listener);
    listener(this.getStateSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Release all resources. After dispose(), the manager is terminal:
   * - aborts all inflight requests
   * - removes all subscribers
   * - transitions to UNAUTHENTICATED
   * - every subsequent public method call throws AuthError
   */
  dispose(): void {
    if (this._disposed) return;
    this._disposed = true;

    this.cancelInflight();
    this.listeners.clear();
    this._bootPromise = null;
    this.logoutPromise = null;
    this._lastSnapshot = null;

    this._phase = SessionPhase.UNAUTHENTICATED;
    this._user = null;
    this._accessToken = null;
  }

  // ─── Core operations ────────────────────────────────────────────

  /**
   * Initialize from storage and verify with the identity endpoint.
   * Idempotent: subsequent calls while booting share the same promise;
   * calls after boot completed return immediately.
   */
  async boot(): Promise<void> {
    this.assertNotDisposed();
    if (this._phase !== SessionPhase.BOOTING) return;
    if (this._bootPromise) return this._bootPromise;

    const promise = this.doBoot();
    this._bootPromise = promise;

    try {
      await promise;
    } finally {
      this._bootPromise = null;
    }
  }

  /**
   * Log in with a validated access token and user.
   * Atomic: if persist fails, the token is rolled back
   * and the original error propagates.
   */
  async login(token: string, userData: User): Promise<void> {
    this.assertNotDisposed();
    const validated = validateUser(userData);

    this.cancelInflight();

    this.deps.storage.saveAccessToken(token);

    try {
      this.deps.storage.saveUser(validated);
    } catch (error) {
      this.deps.storage.clearToken();
      throw error;
    }

    this.applySession(SessionPhase.AUTHENTICATED, validated, token);
  }

  /**
   * Log out. Idempotent — concurrent calls share a singleton promise.
   * Order: cancel inflight → cleanup registry → clear query cache →
   * clear storage → UNAUTHENTICATED.
   */
  async logout(): Promise<void> {
    this.assertNotDisposed();
    if (this.logoutPromise) return this.logoutPromise;

    const promise = (async () => {
      this.cancelInflight();

      if (this._phase !== SessionPhase.LOGGING_OUT) {
        this.applySession(SessionPhase.LOGGING_OUT, this._user, this._accessToken);
      }

      try {
        await this.deps.clearClientState();
      } catch (error) {
        console.error('SessionManager: cleanup registry task failed', error);
      }

      this.deps.onClearQueryCache();
      this.deps.storage.clear();
      this.applySession(SessionPhase.UNAUTHENTICATED, null, null);
    })();

    this.logoutPromise = promise;

    try {
      await promise;
    } finally {
      this.logoutPromise = null;
    }
  }

  /**
   * Synchronously update the in-memory user and storage.
   * Validation failure → throw. Persistence failure → throw.
   * Success → persists + updates state (phase unchanged).
   */
  refreshUser(updatedUser: User): void {
    this.assertNotDisposed();
    const validated = validateUser(updatedUser);
    this.deps.storage.saveUser(validated);
    this.applyUser(validated);
  }

  /**
   * Re-fetch the canonical identity from /api/v1/identity/me.
   * Uses the internally-stored access token.
   * Expected errors (abort, stale response) are silently caught.
   *
   * Returns the reloaded User on success, or null if:
   * - no access token is stored (also triggers logout)
   * - the identity fetch is aborted or discarded
   * - the network request fails
   */
  async reloadIdentity(): Promise<User | null> {
    this.assertNotDisposed();
    if (!this._accessToken) {
      void this.logout();
      return null;
    }

    this.applySession(SessionPhase.REFRESHING, this._user, this._accessToken);

    try {
      const user = await this.fetchIdentity(this._accessToken);
      this.applySession(SessionPhase.AUTHENTICATED, user, this._accessToken);
      return user;
    } catch {
      // Transient error — restore previous phase unless a concurrent
      // operation (login/logout) already changed it.
      if (this._phase === SessionPhase.REFRESHING) {
        this.applySession(SessionPhase.AUTHENTICATED, this._user, this._accessToken);
      }
      return null;
    }
  }

  // ─── Private helpers ────────────────────────────────────────────

  private assertNotDisposed(): void {
    if (this._disposed) {
      throw new Error('SessionManager: operation on disposed instance');
    }
  }

  private cancelInflight(): void {
    ++this.seq;
    this.inflightController?.abort();
    this.inflightController = null;
  }

  /** Build a frozen state snapshot with derived selectors. */
  private getStateSnapshot(): SessionState {
    if (this._lastSnapshot) return this._lastSnapshot;
    return this.buildSnapshot();
  }

  /** Build a fresh frozen snapshot (called when state changes). */
  private buildSnapshot(): SessionState {
    const phase = this._phase;
    const snapshot: SessionState = Object.freeze({
      phase,
      user: this._user
        ? {
            ...this._user,
            permissions: [...this._user.permissions],
            roles: [...this._user.roles],
          }
        : null,
      accessToken: this._accessToken,
      isAuthenticated: phase === SessionPhase.AUTHENTICATED,
      isLoading: phase === SessionPhase.BOOTING,
      isAnonymous: phase === SessionPhase.UNAUTHENTICATED,
    });
    this._lastSnapshot = snapshot;
    return snapshot;
  }

  /** Notify all subscribers with current state. */
  private emit(): void {
    const snapshot = this.getStateSnapshot();
    for (const listener of this.listeners) {
      try {
        listener(snapshot);
      } catch {
        // A misbehaving subscriber must not break the manager.
      }
    }
  }

  /** Apply a phase change atomically and notify subscribers. */
  private applySession(
    phase: SessionPhase,
    user: User | null,
    token: string | null,
  ): void {
    assertTransition(this._phase, phase);
    this._phase = phase;
    this._user = user;
    this._accessToken = token;
    this._lastSnapshot = null;
    this.emit();
  }

  /** Update user without changing the phase. */
  private applyUser(user: User | null): void {
    this._user = user;
    this._lastSnapshot = null;
    this.emit();
  }

  // ─── Boot implementation ────────────────────────────────────────

  private async doBoot(): Promise<void> {
    console.log('[SESSION_DEBUG] boot started');
    this.applySession(SessionPhase.BOOTING, null, null);

    const storedToken = this.deps.storage.getAccessToken();
    const storedUserJson = this.deps.storage.getUser();

    console.log('[SESSION_DEBUG] boot storage result', {
      hasToken: !!storedToken,
      length: storedToken?.length,
      hasUser: !!storedUserJson,
    });

    if (storedToken && storedUserJson) {
      try {
        const parsedUser = JSON.parse(storedUserJson) as Record<string, unknown>;
        const validatedUser = validateUser(parsedUser);
        this.applySession(SessionPhase.BOOTING, validatedUser, storedToken);
      } catch {
        this.deps.storage.clear();
      }
    }

    if (storedToken) {
      try {
        const fetchedUser = await this.fetchIdentity(storedToken);
        console.log('[SESSION_DEBUG] identity restored', {
          username: fetchedUser.username,
          roles: fetchedUser.roles,
          workspaces: fetchedUser.availableWorkspaces,
        });
        this.applySession(SessionPhase.AUTHENTICATED, fetchedUser, storedToken);
        return;
      } catch (err) {
        const errName = (err as { name?: string })?.name;
        if (err instanceof IdentityDiscardedError
            || errName === 'CanceledError'
            || errName === 'AbortError') {
          // Only transition if boot still owns the phase. If a concurrent
          // login/logout already changed the phase, respect that change.
          if (this._phase === SessionPhase.BOOTING) {
            this.applySession(SessionPhase.UNAUTHENTICATED, null, null);
          }
          return;
        }
        console.error('SessionManager: failed to refresh identity on boot', err);
      }
    }

    this.applySession(SessionPhase.UNAUTHENTICATED, null, null);
  }

  // ─── Identity fetch (atomic, generation-counter protected) ──────

  private async fetchIdentity(token: string): Promise<User> {
    const gen = ++this.seq;
    this.inflightController?.abort();
    const controller = new AbortController();
    this.inflightController = controller;

    try {
      const dto = await this.deps.identityApi.getMe(controller.signal);
      const validatedUser = validateUser(mapIdentity(dto));

      if (this.seq !== gen) throw new IdentityDiscardedError();
      if (this.deps.storage.getAccessToken() !== token) throw new IdentityDiscardedError();

      this.deps.storage.saveUser(validatedUser);
      if (this.seq !== gen) throw new IdentityDiscardedError();

      return validatedUser;
    } finally {
      if (this.inflightController === controller) {
        this.inflightController = null;
      }
    }
  }
}
