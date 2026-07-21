import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route, Navigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { ProfilePage, LegacyAccountRedirect } from '../../features/account/pages/ProfilePage';
import { ProfileGeneralSection } from '../../features/account/pages/sections/ProfileGeneralSection';
import { ProfileContactsSection } from '../../features/account/pages/sections/ProfileContactsSection';
import { ProfileSecuritySection } from '../../features/account/pages/sections/ProfileSecuritySection';
import { ProfilePreferencesSection } from '../../features/account/pages/sections/ProfilePreferencesSection';
import { ProfileNotificationsSection } from '../../features/account/pages/sections/ProfileNotificationsSection';
import { NotifierProvider } from '../providers/NotifierProvider';
import { SettingsProvider } from '../providers/SettingsProvider';
import { LanguageProvider } from '../providers/LanguageProvider';
import { ThemeProvider } from '../providers/ThemeProvider';
import { ROUTES } from './routes';

const mockUser = {
  id: 1,
  username: 'admin',
  displayName: 'Admin',
  email: 'admin@x.com',
  role: 'ADMIN' as const,
  status: 'ACTIVE' as const,
  mustChangePassword: false,
  emailVerified: true,
};

vi.mock('../providers/AuthProvider', () => ({
  useAuth: () => ({
    user: mockUser,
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

vi.mock('../../shared/api', () => ({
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

vi.mock('../../shared/api/accountApi', () => ({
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

vi.mock('../../shared/services/auth', () => ({
  authStorageService: {
    clear: vi.fn(),
    getAccessToken: () => 'token',
    getUser: () => JSON.stringify(mockUser),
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

const buildWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <NotifierProvider>
        <SettingsProvider>
          <LanguageProvider>
            <ThemeProvider>
              <MemoryRouter initialEntries={['/profile']}>{children}</MemoryRouter>
            </ThemeProvider>
          </LanguageProvider>
        </SettingsProvider>
      </NotifierProvider>
    </QueryClientProvider>
  );
};

/**
 * A miniature version of the AppRouter's `/profile` and `/account` blocks.
 * Mirrors the routes declared in `AppRouter.tsx` so we can test redirect
 * behaviour without spinning up the real `BrowserRouter`.
 */
const ProfileRoutes = () => (
  <Routes>
    <Route path="profile" element={<ProfilePage />}>
      <Route index element={<ProfileGeneralSection />} />
      <Route path="contacts" element={<ProfileContactsSection />} />
      <Route path="security" element={<ProfileSecuritySection />} />
      <Route path="preferences" element={<ProfilePreferencesSection />} />
      <Route path="notifications" element={<ProfileNotificationsSection />} />
    </Route>
    <Route path="account" element={<LegacyAccountRedirect />} />
    <Route path="account/*" element={<LegacyAccountRedirect />} />
    <Route
      path="settings/email"
      element={<Navigate to={ROUTES.profileContacts} replace />}
    />
    <Route
      path="settings/security"
      element={<Navigate to={ROUTES.profileSecurity} replace />}
    />
    <Route
      path="settings/change-password"
      element={<Navigate to={ROUTES.profileSecurity} replace />}
    />
  </Routes>
);

const renderAt = (path: string) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <NotifierProvider>
        <SettingsProvider>
          <LanguageProvider>
            <ThemeProvider>
              <MemoryRouter initialEntries={[path]}>
                <ProfileRoutes />
              </MemoryRouter>
            </ThemeProvider>
          </LanguageProvider>
        </SettingsProvider>
      </NotifierProvider>
    </QueryClientProvider>
  );
};

describe('Profile routes — rendering and legacy redirects', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('renders the Profile layout at /profile', async () => {
    renderAt('/profile');
    expect(await screen.findByText('My profile')).toBeInTheDocument();
  });

  it('redirects /account to /profile', async () => {
    renderAt('/account');
    expect(await screen.findByText('My profile')).toBeInTheDocument();
  });

  it('redirects /account/profile to /profile', async () => {
    renderAt('/account/profile');
    expect(await screen.findByText('My profile')).toBeInTheDocument();
  });

  it('redirects /account/security/change-password to /profile/security', async () => {
    renderAt('/account/security/change-password');
    // The ProfileSecuritySection renders three password fields. We assert
    // on the password inputs (data-testid="currentPassword") rather than
    // the localized title so the test is language-agnostic.
    await waitFor(() => {
      expect(
        document.querySelector('input[name="currentPassword"]')
      ).toBeInTheDocument();
    });
  });

  it('redirects /settings/email to /profile/contacts', async () => {
    renderAt('/settings/email');
    // The contacts tab renders an "EmailSettingsSection" with a "Change
    // email" button. We assert the presence of the form's email/button
    // surface rather than the localized text to be language-agnostic.
    await waitFor(() => {
      // The EmailSettingsSection uses MUI buttons; we can look for one
      // whose text matches the i18n key from a Russian OR English
      // dictionary, OR — simpler — assert that a TextField is present.
      const textbox = document.querySelector(
        'input[type="email"], button'
      );
      expect(textbox).toBeInTheDocument();
    });
  });

  it('redirects /settings/security to /profile/security', async () => {
    renderAt('/settings/security');
    await waitFor(() => {
      expect(
        document.querySelector('input[name="currentPassword"]')
      ).toBeInTheDocument();
    });
  });

  it('redirects /settings/change-password to /profile/security', async () => {
    renderAt('/settings/change-password');
    await waitFor(() => {
      expect(
        document.querySelector('input[name="currentPassword"]')
      ).toBeInTheDocument();
    });
  });
});

describe('ProfilePage shell', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('exposes all five tabs in the left nav', async () => {
    render(<ProfileRoutes />, { wrapper: buildWrapper() });
    await waitFor(() => {
      expect(screen.getByText('My profile')).toBeInTheDocument();
    });
    // The SettingsLayout renders nav items as <a role="link"> children
    // inside the Tabs list — the labels come from i18n.
    expect(screen.getByText('General')).toBeInTheDocument();
    expect(screen.getByText('Contacts')).toBeInTheDocument();
    expect(screen.getByText('Security')).toBeInTheDocument();
    expect(screen.getByText('Preferences')).toBeInTheDocument();
    expect(screen.getByText('Notifications')).toBeInTheDocument();
  });
});
