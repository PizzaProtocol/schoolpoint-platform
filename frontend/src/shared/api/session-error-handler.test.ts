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

describe('shouldLogoutOn401', () => {
  let originalLocation: Location;

  beforeEach(() => {
    vi.clearAllMocks();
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

  it('returns true on 401 when NOT on a password-change page', async () => {
    Object.defineProperty(window, 'location', {
      value: { ...originalLocation, pathname: '/dashboard' },
      writable: true,
      configurable: true,
    });
    const { shouldLogoutOn401 } = await import('./session-error-handler');
    expect(shouldLogoutOn401('/api/v1/users/me')).toBe(true);
  });

  it('returns false on 401 when on /change-password-required', async () => {
    Object.defineProperty(window, 'location', {
      value: { ...originalLocation, pathname: '/change-password-required' },
      writable: true,
      configurable: true,
    });
    const { shouldLogoutOn401 } = await import('./session-error-handler');
    expect(shouldLogoutOn401('/api/v1/users/me')).toBe(false);
  });

  it('returns false on 401 when on the change-password route', async () => {
    Object.defineProperty(window, 'location', {
      value: { ...originalLocation, pathname: ROUTES.accountChangePassword },
      writable: true,
      configurable: true,
    });
    const { shouldLogoutOn401 } = await import('./session-error-handler');
    expect(shouldLogoutOn401('/api/v1/users/me')).toBe(false);
  });

  it('returns false on 401 when on /login (failed login attempt)', async () => {
    Object.defineProperty(window, 'location', {
      value: { ...originalLocation, pathname: ROUTES.login },
      writable: true,
      configurable: true,
    });
    const { shouldLogoutOn401 } = await import('./session-error-handler');
    expect(shouldLogoutOn401('/api/v1/identity/login')).toBe(false);
  });

  it('returns false on 401 when request is to reference API', async () => {
    Object.defineProperty(window, 'location', {
      value: { ...originalLocation, pathname: '/dashboard' },
      writable: true,
      configurable: true,
    });
    const { shouldLogoutOn401 } = await import('./session-error-handler');
    expect(shouldLogoutOn401('/api/v1/subjects')).toBe(false);
    expect(shouldLogoutOn401('/api/v1/subject-types')).toBe(false);
    expect(shouldLogoutOn401('/api/v1/learning-areas')).toBe(false);
  });

  it('returns false on 401 when request is to infrastructure API (context, navigation)', async () => {
    Object.defineProperty(window, 'location', {
      value: { ...originalLocation, pathname: '/dashboard' },
      writable: true,
      configurable: true,
    });
    const { shouldLogoutOn401 } = await import('./session-error-handler');
    expect(shouldLogoutOn401('/api/v1/context')).toBe(false);
    expect(shouldLogoutOn401('/api/navigation')).toBe(false);
    expect(shouldLogoutOn401('/api/navigation/version')).toBe(false);
  });

  it('returns false on 401 when request is to content editing API (exercises, lessons, quizzes)', async () => {
    Object.defineProperty(window, 'location', {
      value: { ...originalLocation, pathname: '/dashboard' },
      writable: true,
      configurable: true,
    });
    const { shouldLogoutOn401 } = await import('./session-error-handler');
    // Exercises
    expect(shouldLogoutOn401('/api/v1/exercises')).toBe(false);
    expect(shouldLogoutOn401('/api/v1/exercises/26')).toBe(false);
    expect(shouldLogoutOn401('/api/v1/exercises/26/publish')).toBe(false);
    // Lessons
    expect(shouldLogoutOn401('/api/v1/lessons/5/document')).toBe(false);
    expect(shouldLogoutOn401('/api/v1/lessons/drafts')).toBe(false);
    // Topics → Lessons
    expect(shouldLogoutOn401('/api/v1/topics/10/lessons')).toBe(false);
    expect(shouldLogoutOn401('/api/v1/topics/10/lessons/5')).toBe(false);
    // Homework
    expect(shouldLogoutOn401('/api/v1/homework/3')).toBe(false);
    expect(shouldLogoutOn401('/api/v1/homework/3/items')).toBe(false);
    // Quizzes / Questions / Tags
    expect(shouldLogoutOn401('/api/v1/quizzes')).toBe(false);
    expect(shouldLogoutOn401('/api/v1/questions')).toBe(false);
    expect(shouldLogoutOn401('/api/v1/tags')).toBe(false);
  });

  it('returns false on 401 when no token is stored (anonymous request)', async () => {
    mockToken = null;
    Object.defineProperty(window, 'location', {
      value: { ...originalLocation, pathname: '/dashboard' },
      writable: true,
      configurable: true,
    });
    try {
      const { shouldLogoutOn401 } = await import('./session-error-handler');
      expect(shouldLogoutOn401('/api/v1/profile/preferences')).toBe(false);
    } finally {
      mockToken = 'mock-token';
    }
  });
});

describe('handleSessionLogout', () => {
  it('clears storage and emits event', async () => {
    const { handleSessionLogout } = await import('./session-error-handler');
    handleSessionLogout();
    expect(mockClear).toHaveBeenCalledTimes(1);
    expect(mockEmit).toHaveBeenCalledTimes(1);
  });
});