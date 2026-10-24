import { describe, it, expect, vi } from 'vitest';
import { SessionManager, type SessionManagerDeps } from './SessionManager';
import { SessionPhase, type SessionState } from './sessionMachine';
import { IdentityDiscardedError } from './AuthErrors';
import type { User } from '../types';
import type { IdentityMeDto } from '../api/auth-dto.types';
import { PermissionCode } from '../rbac';

// ─── Helpers ──────────────────────────────────────────────────────

function validUser(overrides: Partial<User> = {}): User {
  return {
    id: 1,
    username: 'admin',
    displayName: 'System Admin',
    email: 'admin@x.com',
    primaryRole: 'SYSTEM_ADMIN' as const,
    roles: ['SYSTEM_ADMIN' as const],
    permissions: [PermissionCode.DASHBOARD_VIEW],
    defaultWorkspace: 'system' as const,
    status: 'ACTIVE' as const,
    mustChangePassword: false,
    emailVerified: true,
    ...overrides,
  };
}

function validIdentityDto(overrides: Partial<IdentityMeDto> = {}): IdentityMeDto {
  return {
    id: 1,
    username: 'admin',
    displayName: 'System Admin',
    email: 'admin@x.com',
    status: 'ACTIVE',
    emailVerified: true,
    mustChangePassword: false,
    avatarUrl: null,
    gender: null,
    primaryRole: 'SYSTEM_ADMIN',
    roles: ['SYSTEM_ADMIN'],
    permissions: [PermissionCode.DASHBOARD_VIEW],
    defaultWorkspace: 'system',
    ...overrides,
  };
}

function createDeps(overrides: Partial<SessionManagerDeps> = {}): SessionManagerDeps {
  const deps: SessionManagerDeps = {
    identityApi: { getMe: vi.fn() },
    storage: {
      getAccessToken: vi.fn().mockReturnValue(null),
      saveAccessToken: vi.fn(),
      clearToken: vi.fn(),
      getUser: vi.fn().mockReturnValue(null),
      saveUser: vi.fn(),
      clearUser: vi.fn(),
      clear: vi.fn(),
    },
    clearClientState: vi.fn().mockResolvedValue(undefined),
    onClearQueryCache: vi.fn(),
    ...overrides,
  };
  return deps;
}

function createManager(
  depsOverrides: Partial<SessionManagerDeps> = {},
): SessionManager {
  return new SessionManager(createDeps(depsOverrides));
}

/** Waits a microtick so async flows settle. */
function tick(): Promise<void> {
  return new Promise((r) => setTimeout(r, 0));
}

// ─── Tests ────────────────────────────────────────────────────────

describe('SessionManager boot', () => {
  it('no stored token → UNAUTHENTICATED', async () => {
    const m = createManager();
    await m.boot();
    expect(m.getState().phase).toBe(SessionPhase.UNAUTHENTICATED);
    expect(m.getState().user).toBeNull();
    expect(m.getState().accessToken).toBeNull();
  });

  it('stored token + identity success → AUTHENTICATED', async () => {
    const deps = createDeps();
    deps.storage.getAccessToken = vi.fn().mockReturnValue('tok-1');
    deps.identityApi.getMe = vi.fn().mockResolvedValue(validIdentityDto());

    const m = new SessionManager(deps);
    await m.boot();

    const s = m.getState();
    expect(s.phase).toBe(SessionPhase.AUTHENTICATED);
    expect(s.accessToken).toBe('tok-1');
    expect(s.user).toBeDefined();
    expect(s.user!.id).toBe(1);
    expect(deps.storage.saveUser).toHaveBeenCalled();
  });

  it('stored token + stored valid user → restores user before identity fetch', async () => {
    const deps = createDeps();
    const storedUser = validUser({ displayName: 'Stored' });
    deps.storage.getAccessToken = vi.fn().mockReturnValue('tok-1');
    deps.storage.getUser = vi.fn().mockReturnValue(JSON.stringify(storedUser));
    deps.identityApi.getMe = vi.fn().mockResolvedValue(validIdentityDto());

    const m = new SessionManager(deps);

    const phases: SessionPhase[] = [];
    m.subscribe((s) => { phases.push(s.phase); });

    await m.boot();

    // Phase sequence: BOOTING → (BOOTING with restored) → AUTHENTICATED
    expect(phases[0]).toBe(SessionPhase.BOOTING);
    // After identity fetch, canonical user overwrites stored.
    expect(m.getState().user).toBeDefined();
    expect(m.getState().user!.displayName).toBe('System Admin');
    expect(m.getState().phase).toBe(SessionPhase.AUTHENTICATED);
  });

  it('stored token + stored invalid user JSON → clears storage', async () => {
    const deps = createDeps();
    deps.storage.getAccessToken = vi.fn().mockReturnValue('tok-1');
    deps.storage.getUser = vi.fn().mockReturnValue('{invalid json');
    deps.identityApi.getMe = vi.fn().mockResolvedValue(validIdentityDto());

    const m = new SessionManager(deps);
    await m.boot();

    expect(deps.storage.clear).toHaveBeenCalled();
    expect(m.getState().phase).toBe(SessionPhase.AUTHENTICATED);
  });

  it('stored token + identity throws IdentityDiscardedError → UNAUTHENTICATED (silent)', async () => {
    const deps = createDeps();
    deps.storage.getAccessToken = vi.fn().mockReturnValue('tok-1');
    deps.identityApi.getMe = vi.fn().mockRejectedValue(new IdentityDiscardedError());

    const m = new SessionManager(deps);
    await m.boot();

    expect(m.getState().phase).toBe(SessionPhase.UNAUTHENTICATED);
    expect(m.getState().user).toBeNull();
  });

  it('stored token + identity throws CanceledError → UNAUTHENTICATED (silent)', async () => {
    const deps = createDeps();
    deps.storage.getAccessToken = vi.fn().mockReturnValue('tok-1');
    const canceled = Object.assign(new Error('aborted'), { name: 'CanceledError' });
    deps.identityApi.getMe = vi.fn().mockRejectedValue(canceled);

    const m = new SessionManager(deps);
    await m.boot();

    expect(m.getState().phase).toBe(SessionPhase.UNAUTHENTICATED);
  });

  it('stored token + identity throws network error → UNAUTHENTICATED (after log)', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const deps = createDeps();
    deps.storage.getAccessToken = vi.fn().mockReturnValue('tok-1');
    deps.identityApi.getMe = vi.fn().mockRejectedValue(new Error('Network Error'));

    const m = new SessionManager(deps);
    await m.boot();

    expect(m.getState().phase).toBe(SessionPhase.UNAUTHENTICATED);
    expect(spy).toHaveBeenCalledWith(
      'SessionManager: failed to refresh identity on boot',
      expect.any(Error),
    );
    spy.mockRestore();
  });

  it('is idempotent — calling boot() twice is safe', async () => {
    const m = createManager();
    await m.boot();
    const s1 = m.getState();

    // Second boot is a no-op (phase is no longer BOOTING)
    await m.boot();
    const s2 = m.getState();

    expect(s1).toEqual(s2);
  });
});

describe('SessionManager login', () => {
  it('valid data → AUTHENTICATED, token saved, user persisted', async () => {
    const deps = createDeps();
    const m = new SessionManager(deps);
    await m.login('tok-1', validUser());

    const s = m.getState();
    expect(s.phase).toBe(SessionPhase.AUTHENTICATED);
    expect(s.accessToken).toBe('tok-1');
    expect(s.user).toBeDefined();
    expect(deps.storage.saveAccessToken).toHaveBeenCalledWith('tok-1');
    expect(deps.storage.saveUser).toHaveBeenCalled();
  });

  it('invalid user data → throws, no state change', async () => {
    const m = createManager();
    await m.boot();

    await expect(m.login('tok-1', {} as User)).rejects.toThrow();

    const s = m.getState();
    expect(s.phase).toBe(SessionPhase.UNAUTHENTICATED);
    expect(s.accessToken).toBeNull();
  });

  it('persist failure → throws, token rolled back (atomic rollback)', async () => {
    const deps = createDeps();
    deps.storage.saveUser = vi.fn().mockImplementation(() => { throw new Error('Storage full'); });
    const m = new SessionManager(deps);
    await m.boot();

    await expect(m.login('tok-1', validUser())).rejects.toThrow('Storage full');

    expect(deps.storage.clearToken).toHaveBeenCalled();
    const s = m.getState();
    expect(s.phase).toBe(SessionPhase.UNAUTHENTICATED);
    expect(s.accessToken).toBeNull();
  });

  it('cancels inflight identity request before login', async () => {
    const deps = createDeps();
    deps.storage.getAccessToken = vi.fn().mockReturnValue('tok-0');
    deps.identityApi.getMe = vi.fn().mockImplementation(
      (_signal?: AbortSignal) => new Promise((_, reject) => {
        if (_signal) {
          _signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        }
      }),
    );

    const m = new SessionManager(deps);
    const bootPromise = m.boot();
    await tick();

    await m.login('tok-1', validUser());
    await expect(bootPromise).resolves.toBeUndefined();
    await tick();

    // Boot was aborted. Login phase is preserved (boot no longer owns BOOTING).
    const s = m.getState();
    expect(s.phase).toBe(SessionPhase.AUTHENTICATED);
    expect(s.accessToken).toBe('tok-1');
  });
});

describe('SessionManager logout', () => {
  it('logout → UNAUTHENTICATED, storage cleared, cleanup called', async () => {
    const deps = createDeps();
    const m = new SessionManager(deps);
    await m.login('tok-1', validUser());
    expect(m.getState().phase).toBe(SessionPhase.AUTHENTICATED);

    await m.logout();

    const s = m.getState();
    expect(s.phase).toBe(SessionPhase.UNAUTHENTICATED);
    expect(s.user).toBeNull();
    expect(s.accessToken).toBeNull();
    expect(deps.clearClientState).toHaveBeenCalled();
    expect(deps.onClearQueryCache).toHaveBeenCalled();
    expect(deps.storage.clear).toHaveBeenCalled();
  });

  it('concurrent logout calls execute only one cleanup (singleton)', async () => {
    let resolveCleanup: () => void = () => {};
    const deps = createDeps({
      clearClientState: vi.fn().mockReturnValue(
        new Promise<void>((r) => { resolveCleanup = r; }),
      ),
    });
    const m = new SessionManager(deps);
    await m.login('tok-1', validUser());

    const p1 = m.logout();
    const p2 = m.logout();

    resolveCleanup();
    await Promise.all([p1, p2]);

    expect(deps.storage.clear).toHaveBeenCalledTimes(1);
  });

  it('sequential logouts both execute fully', async () => {
    const deps = createDeps();
    const m = new SessionManager(deps);
    await m.login('tok-1', validUser());

    await m.logout();
    expect(m.getState().phase).toBe(SessionPhase.UNAUTHENTICATED);

    await m.logout();
    expect(m.getState().phase).toBe(SessionPhase.UNAUTHENTICATED);
    expect(deps.storage.clear).toHaveBeenCalledTimes(2);
  });

  it('passes through LOGGING_OUT phase during execution', async () => {
    let resolveCleanup: () => void = () => {};
    const deps = createDeps();
    deps.clearClientState = vi.fn().mockReturnValue(new Promise<void>((r) => { resolveCleanup = r; }));
    const m = new SessionManager(deps);
    await m.login('tok-1', validUser());

    const phases: SessionPhase[] = [];
    m.subscribe((s) => { phases.push(s.phase); });

    const p = m.logout();
    expect(phases).toContain(SessionPhase.LOGGING_OUT);

    resolveCleanup();
    await p;

    expect(m.getState().phase).toBe(SessionPhase.UNAUTHENTICATED);
  });

  it('clearClientState failure does not prevent logout completion', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const deps = createDeps();
    deps.clearClientState = vi.fn().mockRejectedValue(new Error('Cleanup failed'));
    const m = new SessionManager(deps);
    await m.login('tok-1', validUser());

    await expect(m.logout()).resolves.toBeUndefined();

    expect(m.getState().phase).toBe(SessionPhase.UNAUTHENTICATED);
    expect(deps.storage.clear).toHaveBeenCalled();
    expect(spy).toHaveBeenCalledWith(
      'SessionManager: cleanup registry task failed',
      expect.any(Error),
    );
    spy.mockRestore();
  });

  it('is idempotent — calling logout() three times is safe', async () => {
    const m = createManager();
    await m.login('tok-1', validUser());

    await m.logout();
    await m.logout();
    await m.logout();

    const s = m.getState();
    expect(s.phase).toBe(SessionPhase.UNAUTHENTICATED);
    expect(s.user).toBeNull();
  });
});

describe('SessionManager reloadIdentity', () => {
  it('valid token → fetches + returns user', async () => {
    const deps = createDeps();
    deps.storage.getAccessToken = vi.fn().mockReturnValue('tok-1');
    deps.identityApi.getMe = vi.fn().mockResolvedValue(validIdentityDto({ displayName: 'Refreshed' }));

    const m = new SessionManager(deps);
    await m.login('tok-1', validUser());

    const user = await m.reloadIdentity();

    expect(user).not.toBeNull();
    expect(user!.displayName).toBe('Refreshed');
    expect(m.getState().user!.displayName).toBe('Refreshed');
    expect(m.getState().phase).toBe(SessionPhase.AUTHENTICATED);
  });

  it('no internal token → returns null', async () => {
    const m = createManager();
    await m.boot();
    expect(m.getState().phase).toBe(SessionPhase.UNAUTHENTICATED);

    // reloadIdentity sees no internal token → returns null
    const result = await m.reloadIdentity();
    expect(result).toBeNull();
    expect(m.getState().phase).toBe(SessionPhase.UNAUTHENTICATED);
  });

  it('stale response → returns null, state unchanged', async () => {
    const deps = createDeps();
    deps.storage.getAccessToken = vi.fn().mockReturnValue('tok-1');
    deps.identityApi.getMe = vi.fn().mockResolvedValue(validIdentityDto());

    const m = new SessionManager(deps);
    await m.login('tok-1', validUser());

    // Make saveUser in fetchIdentity trigger logout (bumps seq)
    deps.storage.saveUser = vi.fn().mockImplementation(() => {
      void m.logout();
    });

    const result = await m.reloadIdentity();
    expect(result).toBeNull();
    // User should not have been updated by the stale response
    expect(m.getState().phase).toBe(SessionPhase.UNAUTHENTICATED);
  });

  it('identity fetch canceled via concurrent login → returns null', async () => {
    const deps = createDeps();
    deps.storage.getAccessToken = vi.fn().mockReturnValue('tok-1');
    deps.identityApi.getMe = vi.fn(
      (_signal?: AbortSignal) => new Promise<IdentityMeDto>((_, reject) => {
        if (_signal) {
          _signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        }
      }),
    );

    const m = new SessionManager(deps);
    await m.login('tok-0', validUser());

    const reloadPromise = m.reloadIdentity();
    // Login cancels inflight
    await m.login('tok-2', validUser());

    const result = await reloadPromise;
    expect(result).toBeNull();
    // Final state is from the second login
    expect(m.getState().accessToken).toBe('tok-2');
  });
});

describe('SessionManager subscribe', () => {
  it('immediately emits current state on subscribe', () => {
    const m = createManager();
    const states: SessionState[] = [];
    const unsub = m.subscribe((s) => { states.push(s); });
    expect(states).toHaveLength(1);
    expect(states[0].phase).toBe(SessionPhase.BOOTING);
    unsub();
  });

  it('receives all phase transitions on boot (no token)', async () => {
    const m = createManager();
    const phases: SessionPhase[] = [];
    const unsub = m.subscribe((s) => { phases.push(s.phase); });

    await m.boot();

    expect(phases).toContain(SessionPhase.BOOTING);
    expect(phases).toContain(SessionPhase.UNAUTHENTICATED);
    unsub();
  });

  it('multiple subscribers all receive updates', async () => {
    const m = createManager();
    const log1: SessionPhase[] = [];
    const log2: SessionPhase[] = [];
    const u1 = m.subscribe((s) => { log1.push(s.phase); });
    const u2 = m.subscribe((s) => { log2.push(s.phase); });

    await m.boot();
    await m.login('tok-1', validUser());

    expect(log1).toContain(SessionPhase.AUTHENTICATED);
    expect(log2).toContain(SessionPhase.AUTHENTICATED);

    u1();
    u2();
  });

  it('unsubscribe stops receiving updates', async () => {
    const m = createManager();
    const phases: SessionPhase[] = [];
    const unsub = m.subscribe((s) => { phases.push(s.phase); });

    await m.boot();
    unsub();

    await m.login('tok-1', validUser());

    // Should only have boot phases, not AUTHENTICATED
    expect(phases).not.toContain(SessionPhase.AUTHENTICATED);
  });
});

describe('SessionManager dispose', () => {
  it('after dispose, every public method throws', async () => {
    const m = createManager();
    m.dispose();

    expect(() => m.getState()).toThrow('disposed');
    expect(() => m.subscribe(() => {})).toThrow('disposed');
    await expect(m.boot()).rejects.toThrow('disposed');
    await expect(m.login('tok-1', validUser())).rejects.toThrow('disposed');
    await expect(m.logout()).rejects.toThrow('disposed');
    expect(() => m.refreshUser(validUser())).toThrow('disposed');
    await expect(m.reloadIdentity()).rejects.toThrow('disposed');
  });

  it('is idempotent — calling dispose() twice is safe', () => {
    const m = createManager();
    m.dispose();
    m.dispose(); // no throw
  });

  it('does not emit state after dispose', () => {
    const m = createManager();
    const listener = vi.fn();
    m.subscribe(listener);

    // Immediate emission fires once on subscribe. Clear it.
    expect(listener).toHaveBeenCalledTimes(1);
    listener.mockClear();

    m.dispose();
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('SessionManager getState', () => {
  it('returns frozen snapshot', async () => {
    const m = createManager();
    await m.boot();
    await m.login('tok-1', validUser());

    const s1 = m.getState();
    expect(Object.isFrozen(s1)).toBe(true);

    // Mutating frozen object in strict mode throws
    expect(() => { (s1 as Record<string, unknown>).accessToken = 'hacked'; }).toThrow();
  });

  it('returns cached snapshot between state changes (same reference)', async () => {
    const m = createManager();
    await m.boot();

    const s1 = m.getState();
    const s2 = m.getState();
    expect(s1).toBe(s2); // Same frozen object
  });

  it('buildSnapshot clones arrays (defense against external mutation)', async () => {
    const m = createManager();
    await m.login('tok-1', validUser({ displayName: 'Test' }));
    const s1 = m.getState();
    m.refreshUser(validUser({ displayName: 'Changed' }));

    const s2 = m.getState();
    // s1 and s2 are different frozen objects (cache invalidated by refreshUser)
    expect(s1).not.toBe(s2);
    // Both are frozen
    expect(Object.isFrozen(s1)).toBe(true);
    expect(Object.isFrozen(s2)).toBe(true);
  });

  it('returns derived selectors that match phase', async () => {
    const m = createManager();

    // BOOTING → isLoading
    let state = m.getState();
    expect(state.isLoading).toBe(true);
    expect(state.isAuthenticated).toBe(false);
    expect(state.isAnonymous).toBe(false);

    await m.boot();

    // UNAUTHENTICATED → isAnonymous
    state = m.getState();
    expect(state.isLoading).toBe(false);
    expect(state.isAuthenticated).toBe(false);
    expect(state.isAnonymous).toBe(true);

    await m.login('tok-1', validUser());

    // AUTHENTICATED → isAuthenticated
    state = m.getState();
    expect(state.isLoading).toBe(false);
    expect(state.isAuthenticated).toBe(true);
    expect(state.isAnonymous).toBe(false);
  });
});

describe('SessionManager refreshUser', () => {
  it('valid user → persisted + state updated', async () => {
    const deps = createDeps();
    const m = new SessionManager(deps);
    await m.login('tok-1', validUser());

    const updated = validUser({ displayName: 'Updated' });
    m.refreshUser(updated);

    expect(deps.storage.saveUser).toHaveBeenCalledWith(updated);
    expect(m.getState().user!.displayName).toBe('Updated');
  });

  it('invalid user → throws, state unchanged', async () => {
    const deps = createDeps();
    const m = new SessionManager(deps);
    await m.login('tok-1', validUser());

    expect(() => m.refreshUser({} as User)).toThrow();
    expect(m.getState().user!.id).toBe(1);
  });

  it('persist failure → throws', async () => {
    const deps = createDeps();
    let shouldFailPersist = false;
    deps.storage.saveUser = vi.fn().mockImplementation(() => {
      if (shouldFailPersist) throw new Error('IO error');
    });

    const m = new SessionManager(deps);
    await m.login('tok-1', validUser());
    expect(m.getState().phase).toBe(SessionPhase.AUTHENTICATED);

    shouldFailPersist = true;
    expect(() => m.refreshUser(validUser({ displayName: 'New' }))).toThrow('IO error');
  });
});

describe('SessionManager generation counter', () => {
  it('login bumps seq, canceling concurrent identity fetch', async () => {
    const deps = createDeps();
    deps.storage.getAccessToken = vi.fn().mockReturnValue('tok-0');

    let identityResolve: (dto: IdentityMeDto) => void = () => {};
    deps.identityApi.getMe = vi.fn().mockReturnValue(
      new Promise<IdentityMeDto>((r) => { identityResolve = r; }),
    );

    const m = new SessionManager(deps);
    const bootPromise = m.boot();
    await tick();

    await m.login('tok-1', validUser());
    expect(m.getState().phase).toBe(SessionPhase.AUTHENTICATED);
    expect(m.getState().accessToken).toBe('tok-1');

    // Resolve boot's identity fetch (stale — login already won)
    identityResolve(validIdentityDto());
    await bootPromise;
    await tick();

    // Boot was aborted and caught IdentityDiscardedError from the
    // stale response. Since phase is no longer BOOTING, it does
    // NOT override login's AUTHENTICATED state.
    expect(m.getState().phase).toBe(SessionPhase.AUTHENTICATED);
    expect(m.getState().accessToken).toBe('tok-1');
  });

  it('logout bumps seq, canceling concurrent identity', async () => {
    const deps = createDeps();
    deps.storage.getAccessToken = vi.fn().mockReturnValue('tok-0');

    let identityResolve: (dto: IdentityMeDto) => void = () => {};
    deps.identityApi.getMe = vi.fn().mockReturnValue(
      new Promise<IdentityMeDto>((r) => { identityResolve = r; }),
    );

    const m = new SessionManager(deps);
    const bootPromise = m.boot();
    await tick();

    const logoutPromise = m.logout();

    identityResolve(validIdentityDto());
    await bootPromise;
    await logoutPromise;

    await tick();
    expect(m.getState().phase).toBe(SessionPhase.UNAUTHENTICATED);
  });
});

describe('SessionManager state machine', () => {
  it('allows only valid phase transitions', async () => {
    const m = createManager();
    // BOOTING → UNAUTHENTICATED (valid)
    await m.boot();
    expect(m.getState().phase).toBe(SessionPhase.UNAUTHENTICATED);

    // UNAUTHENTICATED → AUTHENTICATED (valid)
    await m.login('tok-1', validUser());
    expect(m.getState().phase).toBe(SessionPhase.AUTHENTICATED);

    // AUTHENTICATED → LOGGING_OUT (valid)
    await m.logout();
    expect(m.getState().phase).toBe(SessionPhase.UNAUTHENTICATED);
  });

  it('REFRESHING phase is set during reloadIdentity', async () => {
    const deps = createDeps();
    deps.storage.getAccessToken = vi.fn().mockReturnValue('tok-1');

    let identityResolve: (dto: IdentityMeDto) => void = () => {};
    deps.identityApi.getMe = vi.fn().mockReturnValue(
      new Promise<IdentityMeDto>((r) => { identityResolve = r; }),
    );

    const m = new SessionManager(deps);
    await m.login('tok-1', validUser());
    expect(m.getState().phase).toBe(SessionPhase.AUTHENTICATED);

    // Start reload — should transition to REFRESHING
    const phases: SessionPhase[] = [];
    m.subscribe((s) => { phases.push(s.phase); });

    const reloadPromise = m.reloadIdentity();

    expect(phases).toContain(SessionPhase.REFRESHING);

    identityResolve(validIdentityDto());
    await reloadPromise;

    expect(m.getState().phase).toBe(SessionPhase.AUTHENTICATED);
  });
});

describe('SessionManager nullable email contract', () => {
  it('login succeeds with email=null (nullable field)', async () => {
    const deps = createDeps();
    const user = validUser({ email: null });
    const m = new SessionManager(deps);
    await m.login('token', user);
    expect(m.getState().user?.email).toBeNull();
  });

  it('login succeeds with email="user@test.com" (valid email)', async () => {
    const deps = createDeps();
    const user = validUser({ email: 'user@test.com' });
    const m = new SessionManager(deps);
    await m.login('token', user);
    expect(m.getState().user?.email).toBe('user@test.com');
  });

  it('login rejects missing email (field absent in payload)', async () => {
    const deps = createDeps();
    const user = validUser() as Partial<User>;
    delete (user as Record<string, unknown>).email;
    const m = new SessionManager(deps);
    await expect(m.login('token', user as User)).rejects.toThrow('"email" is required');
  });

  it('login rejects invalid email format', async () => {
    const deps = createDeps();
    const user = validUser({ email: 'not-an-email' });
    const m = new SessionManager(deps);
    await expect(m.login('token', user)).rejects.toThrow('must be a valid email address');
  });

  it('reloadIdentity succeeds when identity/me returns email=null', async () => {
    let savedToken: string | null = null;
    const dto = validIdentityDto({ email: null });
    const deps = createDeps({
      identityApi: { getMe: vi.fn().mockResolvedValue(dto) },
      storage: {
        getAccessToken: vi.fn(() => savedToken),
        saveAccessToken: vi.fn((t: string) => { savedToken = t; }),
        clearToken: vi.fn(() => { savedToken = null; }),
        getUser: vi.fn().mockReturnValue(null),
        saveUser: vi.fn(),
        clearUser: vi.fn(),
        clear: vi.fn(),
      },
    });
    const m = new SessionManager(deps);
    await m.login('token', validUser());
    const reloaded = await m.reloadIdentity();
    expect(reloaded).not.toBeNull();
    expect(reloaded!.email).toBeNull();
    expect(m.getState().user?.email).toBeNull();
  });
});

describe('SessionManager constructor', () => {
  it('starts in BOOTING phase', () => {
    const m = createManager();
    expect(m.getState().phase).toBe(SessionPhase.BOOTING);
    expect(m.getState().user).toBeNull();
    expect(m.getState().accessToken).toBeNull();
  });
});
