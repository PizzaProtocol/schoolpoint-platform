import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import { PlatformSettingsPage } from './PlatformSettingsPage';
import { Role } from '../../../shared/types/rbac';
import { PermissionCode } from '../../../auth/permissions/permission-codes';
import { NotifierProvider } from '../../../app/providers/NotifierProvider';
import { SettingsProvider } from '../../../app/providers/SettingsProvider';
import { LanguageProvider } from '../../../app/providers/LanguageProvider';
import { ThemeProvider } from '../../../app/providers/ThemeProvider';

const mockAdmin = {
  id: 1,
  username: 'admin',
  displayName: 'Admin',
  email: 'admin@x.com',
  role: 'ADMIN' as const,
  status: 'ACTIVE' as const,
  mustChangePassword: false,
  emailVerified: true,
  roles: [Role.ADMINISTRATOR],
  permissions: [PermissionCode.SETTINGS_VIEW],
};

vi.mock('../../../app/providers/AuthProvider', () => ({
  useAuth: () => ({
    user: mockAdmin,
    accessToken: 'token',
    isLoading: false,
    isSystemAdmin: false,
    login: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
    reloadIdentity: vi.fn(),
    isAuthenticated: true,
    isPasswordChangeRequired: false,
  }),
  AuthProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('../../../shared/api', () => ({
  authApi: {},
  accountApi: {
    getSettings: async () => ({
      language: 'EN',
      theme: 'light',
      timezone: 'UTC',
      emailNotificationsEnabled: true,
      pushNotificationsEnabled: false,
    }),
    updateSettings: async () => ({}),
  },
}));

vi.mock('../../../shared/api/accountApi', () => ({
  accountApi: {
    getSettings: async () => ({
      language: 'EN',
      theme: 'light',
      timezone: 'UTC',
      emailNotificationsEnabled: true,
      pushNotificationsEnabled: false,
    }),
    updateSettings: async () => ({}),
  },
}));

vi.mock('../../../shared/services/auth', () => ({
  authStorageService: {
    clear: vi.fn(),
    getAccessToken: () => 'token',
    getUser: () => JSON.stringify(mockAdmin),
    saveAccessToken: vi.fn(),
    saveUser: vi.fn(),
    clearToken: vi.fn(),
    clearUser: vi.fn(),
  },
  authEventBus: {
    emit: () => {},
    subscribe: () => () => {},
  },
}));

const renderPage = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <NotifierProvider>
        <SettingsProvider>
          <LanguageProvider>
            <ThemeProvider>
              <MemoryRouter initialEntries={['/settings']}>
                <PlatformSettingsPage />
              </MemoryRouter>
            </ThemeProvider>
          </LanguageProvider>
        </SettingsProvider>
      </NotifierProvider>
    </QueryClientProvider>
  );
};

describe('PlatformSettingsPage — nav contains ONLY platform-level items', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('does NOT include a personal "Email" tab in the platform settings nav', async () => {
    renderPage();
    await waitFor(() => {
      // 'General' (Общие) is always present
      expect(screen.getAllByText('General').length).toBeGreaterThan(0);
    });
    // The "Email" personal-settings tab has been removed — there should be
    // no "Email" tab in the platform left-nav. SMTP is the only mail-related
    // tab and is labeled "SMTP delivery".
    const emailTabs = screen.queryAllByRole('tab', { name: /^Email$/ });
    expect(emailTabs.length).toBe(0);
  });

  it('includes the expected platform-level tabs', async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getAllByText('General').length).toBeGreaterThan(0);
    });
    // SMTP lives under the platform; Organization, Security, Integrations
    // are all platform-level.
    expect(screen.getByText('SMTP delivery')).toBeInTheDocument();
    expect(screen.getByText('Organization')).toBeInTheDocument();
    expect(screen.getByText('Security policies')).toBeInTheDocument();
    expect(screen.getByText('Integrations')).toBeInTheDocument();
  });
});
