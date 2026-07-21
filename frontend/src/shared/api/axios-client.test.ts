import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ROUTES } from '../../app/router/routes';

const mockClear = vi.fn();
const mockEmit = vi.fn();
let mockToken: string | null = 'mock-token';

vi.mock('../services/auth', () => ({
  authStorageService: {
    clear: () => mockClear(),
    getAccessToken: () => mockToken,
    getUser: () => null,
    saveAccessToken: vi.fn(),
    saveUser: vi.fn(),
    clearToken: vi.fn(),
    clearUser: vi.fn(),
  },
  authEventBus: {
    emit: () => mockEmit(),
    subscribe: () => () => {},
  },
}));

describe('axios-client 401 interceptor', () => {
  let originalLocation: Location;

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.resetModules();
    originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      value: { ...originalLocation, pathname: '/some-page' },
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', {
      value: originalLocation,
      writable: true,
      configurable: true,
    });
  });

  it('clears session on 401 when NOT on a password-change page', async () => {
    Object.defineProperty(window, 'location', {
      value: { ...originalLocation, pathname: '/dashboard' },
      writable: true,
      configurable: true,
    });

    const { axiosClient } = await import('./axios-client');
    const adapter = vi.fn(async (config: unknown) => {
      const err: Error & { response?: unknown; config?: unknown } = new Error('Request failed');
      err.response = { status: 401, data: { message: 'Token has been invalidated' } };
      err.config = config;
      throw err;
    });
    axiosClient.defaults.adapter = adapter;

    await expect(axiosClient.get('/api/v1/users/me')).rejects.toBeDefined();

    expect(mockClear).toHaveBeenCalledTimes(1);
    expect(mockEmit).toHaveBeenCalledTimes(1);
  });

  it('does NOT clear session on 401 when on /change-password-required', async () => {
    Object.defineProperty(window, 'location', {
      value: { ...originalLocation, pathname: '/change-password-required' },
      writable: true,
      configurable: true,
    });

    const { axiosClient } = await import('./axios-client');
    const adapter = vi.fn(async (config: unknown) => {
      const err: Error & { response?: unknown; config?: unknown } = new Error('Request failed');
      err.response = { status: 401, data: { message: 'Token has been invalidated' } };
      err.config = config;
      throw err;
    });
    axiosClient.defaults.adapter = adapter;

    await expect(axiosClient.get('/api/v1/users/me')).rejects.toBeDefined();

    expect(mockClear).not.toHaveBeenCalled();
    expect(mockEmit).not.toHaveBeenCalled();
  });

  it('does NOT clear session on 401 when on the change-password route', async () => {
    Object.defineProperty(window, 'location', {
      value: { ...originalLocation, pathname: ROUTES.accountChangePassword },
      writable: true,
      configurable: true,
    });

    const { axiosClient } = await import('./axios-client');
    const adapter = vi.fn(async (config: unknown) => {
      const err: Error & { response?: unknown; config?: unknown } = new Error('Request failed');
      err.response = { status: 401, data: { message: 'Token has been invalidated' } };
      err.config = config;
      throw err;
    });
    axiosClient.defaults.adapter = adapter;

    await expect(axiosClient.get('/api/v1/users/me')).rejects.toBeDefined();

    expect(mockClear).not.toHaveBeenCalled();
    expect(mockEmit).not.toHaveBeenCalled();
  });

  it('does NOT clear session on 400 (non-auth error)', async () => {
    Object.defineProperty(window, 'location', {
      value: { ...originalLocation, pathname: '/dashboard' },
      writable: true,
      configurable: true,
    });

    const { axiosClient } = await import('./axios-client');
    const adapter = vi.fn(async (config: unknown) => {
      const err: Error & { response?: unknown; config?: unknown } = new Error('Bad request');
      err.response = { status: 400, data: { message: 'Invalid password' } };
      err.config = config;
      throw err;
    });
    axiosClient.defaults.adapter = adapter;

    await expect(axiosClient.get('/api/v1/users/me')).rejects.toBeDefined();

    expect(mockClear).not.toHaveBeenCalled();
    expect(mockEmit).not.toHaveBeenCalled();
  });

  it('does NOT clear session on 401 when on /login (failed login attempt)', async () => {
    // Regression test: when the user is on the login page and POSTs
    // bad credentials, the backend returns 401. The previous interceptor
    // would clear storage and emit the auth event bus, causing
    // ProtectedRoute to navigate to /login from /login. The fix:
    // skip the side-effects if currentPath === /login.
    Object.defineProperty(window, 'location', {
      value: { ...originalLocation, pathname: ROUTES.login },
      writable: true,
      configurable: true,
    });

    const { axiosClient } = await import('./axios-client');
    const adapter = vi.fn(async (config: unknown) => {
      const err: Error & { response?: unknown; config?: unknown } = new Error('Bad creds');
      err.response = { status: 401, data: { message: 'Invalid identifier or password' } };
      err.config = config;
      throw err;
    });
    axiosClient.defaults.adapter = adapter;

    await expect(
      axiosClient.post('/api/v1/identity/login', { identifier: 'u', password: 'wrong' }),
    ).rejects.toBeDefined();

    expect(mockClear).not.toHaveBeenCalled();
    expect(mockEmit).not.toHaveBeenCalled();
  });

  it('does NOT clear session on 401 when no token is stored (anonymous request)', async () => {
    // Simulates an unauthenticated request that returns 401 (e.g. a
    // public endpoint that internally checks the token and rejects if
    // it's invalid). The session is already empty, so the interceptor
    // must not touch storage or emit.
    mockToken = null;
    Object.defineProperty(window, 'location', {
      value: { ...originalLocation, pathname: '/dashboard' },
      writable: true,
      configurable: true,
    });

    try {
      const { axiosClient } = await import('./axios-client');
      const adapter = vi.fn(async (config: unknown) => {
        const err: Error & { response?: unknown; config?: unknown } = new Error('No auth');
        err.response = { status: 401, data: { message: 'Authentication required' } };
        err.config = config;
        throw err;
      });
      axiosClient.defaults.adapter = adapter;

      await expect(axiosClient.get('/api/v1/profile/preferences')).rejects.toBeDefined();

      expect(mockClear).not.toHaveBeenCalled();
      expect(mockEmit).not.toHaveBeenCalled();
    } finally {
      mockToken = 'mock-token';
    }
  });

  it('does NOT clear session on 403 (permission denied is not a session failure)', async () => {
    Object.defineProperty(window, 'location', {
      value: { ...originalLocation, pathname: '/admin' },
      writable: true,
      configurable: true,
    });

    const { axiosClient } = await import('./axios-client');
    const adapter = vi.fn(async (config: unknown) => {
      const err: Error & { response?: unknown; config?: unknown } = new Error('Forbidden');
      err.response = { status: 403, data: { message: 'Insufficient permissions' } };
      err.config = config;
      throw err;
    });
    axiosClient.defaults.adapter = adapter;

    await expect(axiosClient.get('/api/v1/users')).rejects.toBeDefined();

    // 403 means "you ARE authenticated but lack permission". The
    // session is still valid. We must not log the user out.
    expect(mockClear).not.toHaveBeenCalled();
    expect(mockEmit).not.toHaveBeenCalled();
  });
});

describe('axios-client response envelope unwrapper', () => {
  let originalLocation: Location;

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.resetModules();
    originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      value: { ...originalLocation, pathname: '/some-page' },
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', {
      value: originalLocation,
      writable: true,
      configurable: true,
    });
  });

  const userPayload = {
    id: 1,
    username: 'admin',
    primaryRole: 'SYSTEM_ADMIN',
    roles: ['SYSTEM_ADMIN'],
    availableWorkspaces: ['system'],
  };

  const cases: Array<{ label: string; envelope: Record<string, unknown> }> = [
    { label: '{ data: {...} }', envelope: { data: userPayload } },
    { label: '{ user: {...} }', envelope: { user: userPayload } },
    { label: '{ payload: {...} }', envelope: { payload: userPayload } },
    { label: '{ result: {...} }', envelope: { result: userPayload } },
    { label: '{ body: {...} }', envelope: { body: userPayload } },
  ];

  for (const { label, envelope } of cases) {
    it(`unwraps ${label} into the user entity`, async () => {
      const { axiosClient } = await import('./axios-client');
      const adapter = vi.fn(async () => ({
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
        data: envelope,
      }));
      axiosClient.defaults.adapter = adapter;

      const response = await axiosClient.get('/api/v1/identity/me');
      expect(response.data).toEqual(userPayload);
      expect((response.data as { id: number }).id).toBe(1);
      expect((response.data as { username: string }).username).toBe('admin');
    });
  }

  it('does NOT unwrap the login shape { accessToken, user, ... }', async () => {
    // Critical: the unwrapper must NOT strip a level off a login-shaped
    // payload because that payload's outer keys (accessToken, tokenType,
    // user) are all meaningful and live at the top level.
    const loginEnvelope = {
      accessToken: 'tok-123',
      tokenType: 'Bearer',
      expiresIn: 3600,
      user: { id: 1, username: 'admin' },
    };
    const { axiosClient } = await import('./axios-client');
    const adapter = vi.fn(async () => ({
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {},
      data: loginEnvelope,
    }));
    axiosClient.defaults.adapter = adapter;

    const response = await axiosClient.post('/api/v1/identity/login', {});
    expect(response.data).toEqual(loginEnvelope);
    expect((response.data as { accessToken: string }).accessToken).toBe('tok-123');
    expect((response.data as { user: { id: number } }).user.id).toBe(1);
  });

  it('does NOT unwrap when no entity fields are present (returns as-is)', async () => {
    const notAnEnvelope = { foo: 'bar', count: 42 };
    const { axiosClient } = await import('./axios-client');
    const adapter = vi.fn(async () => ({
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {},
      data: notAnEnvelope,
    }));
    axiosClient.defaults.adapter = adapter;

    const response = await axiosClient.get('/api/v1/whatever');
    expect(response.data).toEqual(notAnEnvelope);
  });
});
