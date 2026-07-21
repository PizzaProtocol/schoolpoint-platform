import { render, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './AuthProvider';
import { PermissionCode } from '../../auth/permissions/permission-codes';

const { mockIdentityGetMe, mockClear, mockSaveUser, mockGetUser, mockGetAccessToken, mockSaveAccessToken } = vi.hoisted(() => ({
  mockIdentityGetMe: vi.fn(),
  mockClear: vi.fn(),
  mockSaveUser: vi.fn(),
  mockGetUser: vi.fn(),
  mockGetAccessToken: vi.fn(),
  mockSaveAccessToken: vi.fn(),
}));

vi.mock('../../shared/api/identity-api', () => ({
  identityApi: {
    getMe: (...args: unknown[]) => mockIdentityGetMe(...args),
  },
}));

vi.mock('../../shared/services/auth', () => ({
  authStorageService: {
    clear: () => mockClear(),
    getAccessToken: () => mockGetAccessToken(),
    getUser: () => mockGetUser(),
    saveAccessToken: (t: string) => mockSaveAccessToken(t),
    saveUser: (u: unknown) => mockSaveUser(u),
    clearToken: vi.fn(),
    clearUser: vi.fn(),
  },
  authEventBus: {
    emit: vi.fn(),
    subscribe: vi.fn().mockReturnValue(() => {}),
  },
}));

const fullUser = {
  id: 1,
  username: 'admin',
  displayName: 'System Admin',
  email: 'admin@x.com',
  primaryRole: 'SYSTEM_ADMIN',
  roles: ['SYSTEM_ADMIN'],
  permissions: [PermissionCode.USER_MANAGE],
  availableWorkspaces: ['system'],
  status: 'ACTIVE' as const,
  mustChangePassword: false,
  emailVerified: true,
};

const Consumer: React.FC = () => {
  useAuth();
  return null;
};

const wrap = () => {
  let currentToken: string | null = null;
  mockGetAccessToken.mockImplementation(() => currentToken);
  mockSaveAccessToken.mockImplementation((t: string) => { currentToken = t; });
  mockGetUser.mockReturnValue(null);
  mockSaveUser.mockImplementation(() => {});
  mockIdentityGetMe.mockReset();
  mockClear.mockReset();
  return { setToken: (t: string | null) => { currentToken = t; } };
};

describe('AuthProvider — fetchAndStoreIdentity guards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects responses that lack the required identity fields (envelope leak)', async () => {
    const { setToken } = wrap();
    setToken('boot-token');

    mockIdentityGetMe.mockResolvedValueOnce({
      id: undefined as unknown as number,
      username: undefined as unknown as string,
      roles: [],
      permissions: [],
      availableWorkspaces: [],
      primaryRole: null,
      displayName: '',
      email: '',
      status: 'ACTIVE',
      mustChangePassword: false,
      emailVerified: true,
    });

    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      </QueryClientProvider>
    );

    // Wait for the identity fetch to be attempted
    await waitFor(() => {
      expect(mockIdentityGetMe).toHaveBeenCalled();
    });

    await new Promise((r) => setTimeout(r, 20));
    // The invalid user must NOT be persisted to localStorage.
    expect(mockSaveUser).not.toHaveBeenCalled();
  });

  it('persists a fully-typed user to localStorage on successful /identity/me', async () => {
    const { setToken } = wrap();
    setToken('boot-token');
    mockIdentityGetMe.mockResolvedValueOnce(fullUser);
    const queryClient = new QueryClient();

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(mockSaveUser).toHaveBeenCalled();
    });

    const persisted = mockSaveUser.mock.calls.at(-1)?.[0] as Record<string, unknown> | undefined;
    expect(persisted).toBeDefined();
    expect(persisted!.id).toBe(1);
    expect(persisted!.username).toBe('admin');
    expect(persisted!.availableWorkspaces).toEqual(['system']);
    expect(persisted!.roles).toEqual(['SYSTEM_ADMIN']);
  });
});
