import { renderHook, act, waitFor, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useChangePasswordMutation, useChangePasswordRequiredMutation, useLoginMutation } from './useAuthMutation';
import { ROUTES } from '../../app/router/routes';
import { NotifierProvider } from '../../app/providers/NotifierProvider';
import { SettingsProvider } from '../../app/providers/SettingsProvider';
import { LanguageProvider } from '../../app/providers/LanguageProvider';
import { ThemeProvider } from '../../app/providers/ThemeProvider';
import { PermissionCode } from '../../auth/permissions/permission-codes';
import type { UserSettings } from '../types/settings';

const { mockPost, mockClear, mockEmit, mockLogin, mockLogout, mockRefreshUser, mockReloadIdentity } =
  vi.hoisted(() => ({
    mockPost: vi.fn(),
    mockClear: vi.fn(),
    mockEmit: vi.fn(),
    mockLogin: vi.fn(),
    mockLogout: vi.fn(),
    mockRefreshUser: vi.fn(),
    mockReloadIdentity: vi.fn(),
  }));

const DEFAULT_SETTINGS: UserSettings = {
  language: 'ru',
  theme: 'light',
  timezone: 'UTC',
  emailNotificationsEnabled: true,
  pushNotificationsEnabled: false,
  dateFormat: 'DD_MM_YYYY',
  sidebarMode: 'EXPANDED',
  accentColor: 'GREEN',
};

vi.mock('../api', () => ({
  authApi: {
    login: async (data: unknown) => {
      const response = await mockPost('/api/v1/identity/login', data);
      return response.data;
    },
    changePassword: async (data: unknown) => {
      await mockPost('/api/v1/auth/password/change', data);
      return { success: true };
    },
    changePasswordRequired: async (data: unknown) => {
      const response = await mockPost('/api/v1/auth/change-password-required', data);
      return response.data;
    },
  },
}));

vi.mock('../api/accountApi', () => ({
  accountApi: {
    getSettings: async () => DEFAULT_SETTINGS,
    updateSettings: async (patch: Partial<UserSettings>) => ({ ...DEFAULT_SETTINGS, ...patch }),
  },
}));

vi.mock('../../app/providers/AuthProvider', () => ({
  useAuth: () => ({
    user: null,
    accessToken: null,
    isLoading: false,
    login: mockLogin,
    logout: mockLogout,
    refreshUser: mockRefreshUser,
    reloadIdentity: mockReloadIdentity,
    isAuthenticated: false,
    isPasswordChangeRequired: false,
  }),
  AuthProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('../services/auth', () => ({
  authStorageService: {
    clear: () => mockClear(),
    getAccessToken: () => null,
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

const buildWrapper = (initialPath: string) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <NotifierProvider>
        <SettingsProvider>
          <LanguageProvider>
            <ThemeProvider>
              <MemoryRouter initialEntries={[initialPath]}>{children}</MemoryRouter>
            </ThemeProvider>
          </LanguageProvider>
        </SettingsProvider>
      </NotifierProvider>
    </QueryClientProvider>
  );
};

const wrapWithRoutes = (initialPath: string, routePath: string, label: string) => {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <NotifierProvider>
        <SettingsProvider>
          <LanguageProvider>
            <ThemeProvider>
              <MemoryRouter initialEntries={[initialPath]}>
                <Routes>
                  <Route path={routePath} element={<div>{label}</div>} />
                </Routes>
                {children}
              </MemoryRouter>
            </ThemeProvider>
          </LanguageProvider>
        </SettingsProvider>
      </NotifierProvider>
    </QueryClientProvider>
  );
};

describe('useChangePasswordMutation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('clears session and calls auth.logout on success (security: old JWT must be discarded)', async () => {
    mockPost.mockResolvedValueOnce({ data: {} });

    const { result } = renderHook(() => useChangePasswordMutation(), {
      wrapper: buildWrapper(ROUTES.accountChangePassword),
    });

    await act(async () => {
      result.current.mutate({ currentPassword: 'old', newPassword: 'New1!aaa' });
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(mockLogout).toHaveBeenCalledTimes(1);
  });

  it('sends currentPassword and newPassword to /api/v1/auth/password/change', async () => {
    mockPost.mockResolvedValueOnce({ data: {} });

    const { result } = renderHook(() => useChangePasswordMutation(), {
      wrapper: buildWrapper(ROUTES.accountChangePassword),
    });

    await act(async () => {
      result.current.mutate({ currentPassword: 'oldpass', newPassword: 'New1!aaa' });
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(mockPost).toHaveBeenCalledWith('/api/v1/auth/password/change', {
      currentPassword: 'oldpass',
      newPassword: 'New1!aaa',
    });
  });

  it('does NOT clear storage or logout on error (user keeps session to retry)', async () => {
    const networkError = Object.assign(new Error('Network Error'), {
      response: { status: 400, data: { message: 'Invalid current password' } },
    });
    mockPost.mockRejectedValueOnce(networkError);

    const { result } = renderHook(() => useChangePasswordMutation(), {
      wrapper: buildWrapper(ROUTES.accountChangePassword),
    });

    await act(async () => {
      result.current.mutate({ currentPassword: 'wrong', newPassword: 'New1!aaa' });
    });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });

    expect(mockClear).not.toHaveBeenCalled();
    expect(mockLogout).not.toHaveBeenCalled();
  });

  it('after success, the route is /login (where the success banner lives)', async () => {
    mockPost.mockResolvedValueOnce({ data: {} });

    const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const { result } = renderHook(() => useChangePasswordMutation(), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={queryClient}>
          <NotifierProvider>
            <SettingsProvider>
              <LanguageProvider>
                <ThemeProvider>
                  <MemoryRouter initialEntries={[ROUTES.accountChangePassword]}>
                    <Routes>
                      <Route path="/login" element={<div>Password Changed Banner</div>} />
                    </Routes>
                    {children}
                  </MemoryRouter>
                </ThemeProvider>
              </LanguageProvider>
            </SettingsProvider>
          </NotifierProvider>
        </QueryClientProvider>
      ),
    });

    await act(async () => {
      result.current.mutate({ currentPassword: 'old', newPassword: 'New1!aaa' });
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(await screen.findByText('Password Changed Banner')).toBeInTheDocument();
  });
});

describe('useChangePasswordRequiredMutation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  const buildLoginResponse = (overrides = {}) => ({
    accessToken: 'new-token-456',
    tokenType: 'Bearer',
    expiresIn: 3600,
    user: {
      id: 1,
      username: 'u',
      displayName: 'U',
      email: 'u@x.com',
      primaryRole: 'ADMINISTRATOR',
      roles: ['ADMINISTRATOR'],
      status: 'ACTIVE',
      mustChangePassword: false,
      emailVerified: true,
      availableWorkspaces: ['admin'],
      permissions: ['DASHBOARD_VIEW'],
      ...overrides,
    },
  });

  it('sends currentPassword and newPassword to /api/v1/auth/change-password-required', async () => {
    mockPost.mockResolvedValueOnce({ data: buildLoginResponse() });

    const { result } = renderHook(() => useChangePasswordRequiredMutation(), {
      wrapper: buildWrapper(ROUTES.changePasswordRequired),
    });

    await act(async () => {
      result.current.mutate({ currentPassword: 'temp123', newPassword: 'New1!aaa' });
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(mockPost).toHaveBeenCalledWith('/api/v1/auth/change-password-required', {
      currentPassword: 'temp123',
      newPassword: 'New1!aaa',
    });
  });

  it('calls auth.login with the new accessToken and user from the response', async () => {
    mockPost.mockResolvedValueOnce({ data: buildLoginResponse() });

    const { result } = renderHook(() => useChangePasswordRequiredMutation(), {
      wrapper: buildWrapper(ROUTES.changePasswordRequired),
    });

    await act(async () => {
      result.current.mutate({ currentPassword: 'old', newPassword: 'New1!aaa' });
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(mockLogin).toHaveBeenCalledWith(
      'new-token-456',
      expect.objectContaining({ id: 1, mustChangePassword: false }),
    );
  });

  it('navigates to the workspace dashboard based on new LoginResponse user', async () => {
    mockPost.mockResolvedValueOnce({ data: buildLoginResponse() });

    const { result } = renderHook(() => useChangePasswordRequiredMutation(), {
      wrapper: wrapWithRoutes(
        ROUTES.changePasswordRequired,
        ROUTES.admin,
        'Admin Dashboard',
      ),
    });

    await act(async () => {
      result.current.mutate({ currentPassword: 'old', newPassword: 'New1!aaa' });
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(await screen.findByText('Admin Dashboard')).toBeInTheDocument();
  });

  it('does NOT logout or clear identity on success', async () => {
    mockPost.mockResolvedValueOnce({ data: buildLoginResponse() });

    const { result } = renderHook(() => useChangePasswordRequiredMutation(), {
      wrapper: buildWrapper(ROUTES.changePasswordRequired),
    });

    await act(async () => {
      result.current.mutate({ currentPassword: 'old', newPassword: 'New1!aaa' });
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(mockLogout).not.toHaveBeenCalled();
    expect(mockReloadIdentity).not.toHaveBeenCalled();
  });

  it('on error, does NOT call login or navigate', async () => {
    const networkError = Object.assign(new Error('Wrong password'), {
      response: { status: 400, data: { message: 'Invalid current password' } },
    });
    mockPost.mockRejectedValueOnce(networkError);

    const { result } = renderHook(() => useChangePasswordRequiredMutation(), {
      wrapper: buildWrapper(ROUTES.changePasswordRequired),
    });

    await act(async () => {
      result.current.mutate({ currentPassword: 'wrong', newPassword: 'New1!aaa' });
    });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });

    expect(mockLogin).not.toHaveBeenCalled();
  });
});

describe('useLoginMutation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  // Default: reloadIdentity succeeds and returns the user. Individual
  // tests can override this mock to simulate failure / partial data.
  const setupReloadIdentity = (user: unknown = null) => {
    mockReloadIdentity.mockResolvedValue(user);
  };

  it('calls auth.login with the accessToken and user from the response', async () => {
    mockPost.mockResolvedValueOnce({
      data: {
        accessToken: 'tok-123',
        tokenType: 'Bearer',
        expiresIn: 3600,
        user: {
          id: 1,
          username: 'u',
          displayName: 'U',
          email: 'u@x.com',
          role: 'ADMIN',
          status: 'ACTIVE',
          mustChangePassword: false,
          emailVerified: true,
          availableWorkspaces: ['admin'],
        },
      },
    });
    setupReloadIdentity();

    const { result } = renderHook(() => useLoginMutation(), {
      wrapper: buildWrapper('/login'),
    });

    await act(async () => {
      result.current.mutate({ identifier: 'u', password: 'p' });
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(mockLogin).toHaveBeenCalledWith(
      'tok-123',
      expect.objectContaining({ id: 1, mustChangePassword: false })
    );
  });

  it('sends identifier and password to /api/v1/identity/login', async () => {
    mockPost.mockResolvedValueOnce({
      data: {
        accessToken: 'tok',
        tokenType: 'Bearer',
        expiresIn: 3600,
        user: {
          id: 1,
          username: 'u',
          displayName: 'U',
          email: 'u@x.com',
          role: 'ADMIN',
          status: 'ACTIVE',
          mustChangePassword: false,
          emailVerified: true,
          availableWorkspaces: ['admin'],
        },
      },
    });
    setupReloadIdentity();

    const { result } = renderHook(() => useLoginMutation(), {
      wrapper: buildWrapper('/login'),
    });

    await act(async () => {
      result.current.mutate({ identifier: 'admin@x.com', password: 'pass' });
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(mockPost).toHaveBeenCalledWith('/api/v1/identity/login', {
      identifier: 'admin@x.com',
      password: 'pass',
    });
  });

  it('after success when mustChangePassword=true, navigates to the change-password route', async () => {
    mockPost.mockResolvedValueOnce({
      data: {
        accessToken: 'tok',
        tokenType: 'Bearer',
        expiresIn: 3600,
        user: {
          id: 1,
          username: 'u',
          displayName: 'U',
          email: 'u@x.com',
          role: 'ADMIN',
          status: 'ACTIVE',
          mustChangePassword: true,
          emailVerified: true,
          availableWorkspaces: ['admin'],
        },
      },
    });
    setupReloadIdentity();

    const { result } = renderHook(() => useLoginMutation(), {
      wrapper: wrapWithRoutes('/login', ROUTES.changePasswordRequired, 'Change Password Page'),
    });

    await act(async () => {
      result.current.mutate({ identifier: 'u', password: 'p' });
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(await screen.findByText('Change Password Page')).toBeInTheDocument();
  });

  it('after success when mustChangePassword=false, navigates to default workspace from reloaded identity', async () => {
    const reloadedUser = {
      id: 1,
      username: 'u',
      displayName: 'U',
      email: 'u@x.com',
      role: 'ADMIN',
      status: 'ACTIVE',
      mustChangePassword: false,
      emailVerified: true,
      availableWorkspaces: ['admin'],
    };
    mockPost.mockResolvedValueOnce({
      data: {
        accessToken: 'tok',
        tokenType: 'Bearer',
        expiresIn: 3600,
        // Note: login response deliberately has NO availableWorkspaces
        // to prove the route is computed from the reloaded identity,
        // not from the login payload. This is the regression guard
        // for the /access-denied redirect bug.
        user: {
          id: 1,
          username: 'u',
          displayName: 'U',
          email: 'u@x.com',
          role: 'ADMIN',
          status: 'ACTIVE',
          mustChangePassword: false,
          emailVerified: true,
        },
      },
    });
    // reloadIdentity is the canonical source — it returns the full user
    // with availableWorkspaces.
    setupReloadIdentity(reloadedUser);

    const { result } = renderHook(() => useLoginMutation(), {
      wrapper: wrapWithRoutes('/login', '/admin', 'Dashboard Page'),
    });

    await act(async () => {
      result.current.mutate({ identifier: 'u', password: 'p' });
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(await screen.findByText('Dashboard Page')).toBeInTheDocument();
  });

  it('after success, roles[] fallback works when reloadIdentity omits primaryRole', async () => {
    // Regression test: when /identity/me returns a user without
    // primaryRole but with roles[] and availableWorkspaces[],
    // getDefaultRoute should still resolve the correct dashboard.
    mockPost.mockResolvedValueOnce({
      data: {
        accessToken: 'tok',
        tokenType: 'Bearer',
        expiresIn: 3600,
        user: {
          id: 1,
          username: 'u',
          displayName: 'U',
          email: 'u@x.com',
          primaryRole: 'ADMINISTRATOR',
          status: 'ACTIVE',
          mustChangePassword: false,
          emailVerified: true,
          availableWorkspaces: ['admin'],
        },
      },
    });
    setupReloadIdentity({
      id: 1,
      username: 'u',
      displayName: 'U',
      email: 'u@x.com',
      roles: ['ADMINISTRATOR'],
      status: 'ACTIVE',
      mustChangePassword: false,
      emailVerified: true,
      availableWorkspaces: ['admin'],
      permissions: [PermissionCode.DASHBOARD_VIEW],
    });

    const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const { result } = renderHook(() => useLoginMutation(), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={queryClient}>
          <NotifierProvider>
            <SettingsProvider>
              <LanguageProvider>
                <ThemeProvider>
                  <MemoryRouter initialEntries={['/login']}>
                    <Routes>
                      <Route path={ROUTES.admin} element={<div>Admin Dashboard</div>} />
                      <Route path={ROUTES.profile} element={<div>Profile Page</div>} />
                      <Route
                        path={ROUTES.accessDenied}
                        element={<div>Access Denied Page</div>}
                      />
                    </Routes>
                    {children}
                  </MemoryRouter>
                </ThemeProvider>
              </LanguageProvider>
            </SettingsProvider>
          </NotifierProvider>
        </QueryClientProvider>
      ),
    });

    await act(async () => {
      result.current.mutate({ identifier: 'u', password: 'p' });
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    // User must land on /admin (derived from availableWorkspaces),
    // NOT on /profile or /access-denied.
    expect(await screen.findByText('Admin Dashboard')).toBeInTheDocument();
    expect(screen.queryByText('Profile Page')).not.toBeInTheDocument();
    expect(screen.queryByText('Access Denied Page')).not.toBeInTheDocument();
  });

  it('after success, falls back to login-response user if reloadIdentity rejects', async () => {
    // If /api/v1/identity/me fails, the user is still authenticated
    // (token is valid, login succeeded). The hook should fall back to
    // the login payload for routing. If the login payload ALSO lacks
    // availableWorkspaces, the user lands on /login — never on
    // /access-denied.
    mockPost.mockResolvedValueOnce({
      data: {
        accessToken: 'tok',
        tokenType: 'Bearer',
        expiresIn: 3600,
        user: {
          id: 1,
          username: 'u',
          displayName: 'U',
          email: 'u@x.com',
          role: 'ADMIN',
          status: 'ACTIVE',
          mustChangePassword: false,
          emailVerified: true,
          availableWorkspaces: ['admin'],
        },
      },
    });
    mockReloadIdentity.mockRejectedValueOnce(new Error('identity/me down'));

    const { result } = renderHook(() => useLoginMutation(), {
      wrapper: wrapWithRoutes('/login', '/admin', 'Dashboard Page'),
    });

    await act(async () => {
      result.current.mutate({ identifier: 'u', password: 'p' });
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(await screen.findByText('Dashboard Page')).toBeInTheDocument();
  });

  it('after success when reloadIdentity returns a reloaded admin, navigates to /system (the SYSTEM_ADMIN workspace)', async () => {
    // Regression test for the /profile redirect bug. The bug surfaced
    // as: after successful login, /identity/me was returning an envelope
    // (or otherwise corrupted data) which the frontend mapped into a
    // user with `id: undefined, availableWorkspaces: []`, sending the
    // admin to /profile via the fallback. The fix: the axios response
    // interceptor unwraps known envelope patterns, and the
    // fetchAndStoreIdentity flow guarantees a fully-typed User reaches
    // setUser(). This test verifies the post-fix happy path.
    const reloadedAdmin = {
      id: 1,
      username: 'admin',
      displayName: 'System Admin',
      email: 'admin@schoolpoint.local',
      primaryRole: 'SYSTEM_ADMIN',
      roles: ['SYSTEM_ADMIN'],
      permissions: [PermissionCode.USER_MANAGE, PermissionCode.SYSTEM_HEALTH_VIEW],
      availableWorkspaces: ['system'],
      status: 'ACTIVE',
      mustChangePassword: false,
      emailVerified: true,
    };
    mockPost.mockResolvedValueOnce({
      data: {
        accessToken: 'tok',
        tokenType: 'Bearer',
        expiresIn: 3600,
        user: {
          id: 1,
          username: 'admin',
          displayName: 'System Admin',
          email: 'admin@schoolpoint.local',
          primaryRole: 'SYSTEM_ADMIN',
          status: 'ACTIVE',
          mustChangePassword: false,
          emailVerified: true,
          availableWorkspaces: ['system'],
          permissions: [{ code: PermissionCode.USER_MANAGE }, { code: PermissionCode.SYSTEM_HEALTH_VIEW }],
        },
      },
    });
    setupReloadIdentity(reloadedAdmin);

    const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const { result } = renderHook(() => useLoginMutation(), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={queryClient}>
          <NotifierProvider>
            <SettingsProvider>
              <LanguageProvider>
                <ThemeProvider>
                  <MemoryRouter initialEntries={['/login']}>
                    <Routes>
                      <Route path={ROUTES.system} element={<div>System Admin Dashboard</div>} />
                      <Route path={ROUTES.profile} element={<div>Profile Page</div>} />
                    </Routes>
                    {children}
                  </MemoryRouter>
                </ThemeProvider>
              </LanguageProvider>
            </SettingsProvider>
          </NotifierProvider>
        </QueryClientProvider>
      ),
    });

    await act(async () => {
      result.current.mutate({ identifier: 'admin', password: 'p' });
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    // The admin MUST land on /system, NOT on /profile.
    expect(await screen.findByText('System Admin Dashboard')).toBeInTheDocument();
    expect(screen.queryByText('Profile Page')).not.toBeInTheDocument();
  });

  /* ═══════════════════════════════════════════════════════════════════
     ROLE-BASED DASHBOARD ROUTING TESTS
     Each role must navigate to its correct dashboard after login.
     ═══════════════════════════════════════════════════════════════════ */

  function createRoleTest(
    label: string,
    role: string,
    workspaceId: string,
    routePath: string,
    dashboardLabel: string,
    permissions: string[] = [PermissionCode.DASHBOARD_VIEW],
  ) {
    it(`after success, routes to ${label} dashboard when primaryRole is ${role}`, async () => {
      mockPost.mockResolvedValueOnce({
        data: {
          accessToken: 'tok',
          tokenType: 'Bearer',
          expiresIn: 3600,
          user: {
            id: 1,
            username: role.toLowerCase(),
            displayName: label,
            email: `${role.toLowerCase()}@schoolpoint.local`,
            primaryRole: role,
            status: 'ACTIVE',
            mustChangePassword: false,
            emailVerified: true,
            availableWorkspaces: [workspaceId],
          },
        },
      });
      setupReloadIdentity({
        id: 1,
        username: role.toLowerCase(),
        displayName: label,
        email: `${role.toLowerCase()}@schoolpoint.local`,
        primaryRole: role as never,
        roles: [role as never],
        status: 'ACTIVE',
        mustChangePassword: false,
        emailVerified: true,
        availableWorkspaces: [workspaceId as never],
        permissions: permissions as never[],
      });

      const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
      const { result } = renderHook(() => useLoginMutation(), {
        wrapper: ({ children }) => (
          <QueryClientProvider client={queryClient}>
            <NotifierProvider>
              <SettingsProvider>
                <LanguageProvider>
                  <ThemeProvider>
                    <MemoryRouter initialEntries={['/login']}>
                      <Routes>
                        <Route path={routePath} element={<div>{dashboardLabel}</div>} />
                        <Route path={ROUTES.profile} element={<div>Profile Page</div>} />
                        <Route path={ROUTES.accessDenied} element={<div>Access Denied</div>} />
                      </Routes>
                      {children}
                    </MemoryRouter>
                  </ThemeProvider>
                </LanguageProvider>
              </SettingsProvider>
            </NotifierProvider>
          </QueryClientProvider>
        ),
      });

      await act(async () => {
        result.current.mutate({ identifier: role.toLowerCase(), password: 'p' });
      });

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true);
      });

      expect(await screen.findByText(dashboardLabel)).toBeInTheDocument();
      expect(screen.queryByText('Profile Page')).not.toBeInTheDocument();
      expect(screen.queryByText('Access Denied')).not.toBeInTheDocument();
    });
  }

  createRoleTest('SYSTEM_ADMIN', 'SYSTEM_ADMIN', 'system', ROUTES.system, 'System Admin Dashboard', [PermissionCode.USER_MANAGE, PermissionCode.SYSTEM_HEALTH_VIEW]);
  createRoleTest('ADMINISTRATOR', 'ADMINISTRATOR', 'admin', ROUTES.admin, 'Platform Admin Dashboard');
  createRoleTest('CONTENT_MANAGER', 'CONTENT_MANAGER', 'content', ROUTES.content, 'Content Studio Dashboard');
  createRoleTest('TEACHER', 'TEACHER', 'teacher', ROUTES.teacher, 'Teacher Dashboard');
  createRoleTest('STUDENT', 'STUDENT', 'student', ROUTES.student, 'Student Dashboard');
  createRoleTest('PARENT', 'PARENT', 'parent', ROUTES.parent, 'Parent Dashboard');
});
