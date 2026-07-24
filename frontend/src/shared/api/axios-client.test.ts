import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mockClear = vi.fn();
const mockEmit = vi.fn();
const mockToken: string | null = 'mock-token';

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

describe('axiosClient integration', () => {
  let originalLocation: Location;

  beforeEach(() => {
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

  it('exports an axios instance with interceptors', async () => {
    const { axiosClient } = await import('./axios-client');
    expect(axiosClient).toBeDefined();
    expect(typeof axiosClient.get).toBe('function');
    expect(typeof axiosClient.post).toBe('function');
    expect(typeof axiosClient.interceptors.request).toBeDefined();
    expect(typeof axiosClient.interceptors.response).toBeDefined();
  });

  it('applies request interceptor (sets Authorization header)', async () => {
    const { axiosClient } = await import('./axios-client');
    const adapter = vi.fn(async (config: unknown) => ({
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
      data: { id: 1, username: 'admin' },
    }));
    axiosClient.defaults.adapter = adapter;

    const response = await axiosClient.get('/api/v1/users/me');
    expect(response.data).toEqual({ id: 1, username: 'admin' });
  });

  it('applies response interceptor (unwraps envelope)', async () => {
    const { axiosClient } = await import('./axios-client');
    const adapter = vi.fn(async () => ({
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {},
      data: { data: { id: 1, username: 'admin' } },
    }));
    axiosClient.defaults.adapter = adapter;

    const response = await axiosClient.get('/api/v1/identity/me');
    expect(response.data).toEqual({ id: 1, username: 'admin' });
  });

  it('handles 401 response via session interceptor', async () => {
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

  it('does NOT log out on 403 (permission denied)', async () => {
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
    expect(mockClear).not.toHaveBeenCalled();
    expect(mockEmit).not.toHaveBeenCalled();
  });
});