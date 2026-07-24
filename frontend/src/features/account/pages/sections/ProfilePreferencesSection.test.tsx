import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import { ProfilePreferencesSection } from './ProfilePreferencesSection';
import { NotifierProvider } from '../../../../app/providers/NotifierProvider';
import { SettingsProvider } from '../../../../app/providers/SettingsProvider';
import { LanguageProvider } from '../../../../app/providers/LanguageProvider';
import { ThemeProvider } from '../../../../app/providers/ThemeProvider';
import { STORAGE_KEYS } from '../../../../shared/utils/storageKeys';

const CACHE_KEY = STORAGE_KEYS.SETTINGS_CACHE;

vi.mock('../../../../app/providers/AuthProvider', () => ({
  useAuth: () => ({
    user: null,
    accessToken: null,
    isLoading: false,
    isSystemAdmin: false,
    login: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
    reloadIdentity: vi.fn(),
    isAuthenticated: false,
    isPasswordChangeRequired: false,
  }),
  AuthProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('../../../../shared/api', () => ({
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

vi.mock('../../../../shared/api/accountApi', () => ({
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

vi.mock('../../api/preferences-api', () => ({
  preferencesApi: {
    get: async () => ({
      theme: 'LIGHT',
      language: 'EN',
      timezone: 'UTC',
      accentColor: 'GREEN',
      dateFormat: 'DD_MM_YYYY',
      sidebarCollapsed: false,
      emailNotificationsEnabled: false,
      pushNotificationsEnabled: false,
    }),
    put: async (data: Record<string, unknown>) => data,
  },
}));

vi.mock('../../../../shared/services/auth', () => ({
  authStorageService: {
    clear: vi.fn(),
    getAccessToken: () => null,
    getUser: () => null,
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
              <MemoryRouter initialEntries={['/profile/preferences']}>
                {children}
              </MemoryRouter>
            </ThemeProvider>
          </LanguageProvider>
        </SettingsProvider>
      </NotifierProvider>
    </QueryClientProvider>
  );
};

describe('ProfilePreferencesSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('persists the selected theme to localStorage under the dedicated key', async () => {
    render(<ProfilePreferencesSection />, { wrapper: buildWrapper() });
    const user = userEvent.setup();

    // Wait for data to load, then find "Dark" theme button by its aria-label
    const darkButton = await screen.findByRole('button', { name: 'Dark' });
    await user.click(darkButton);

    const stored = JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}');
    expect(stored.theme).toBe('dark');
  });

  it('persists the selected language to localStorage', async () => {
    render(<ProfilePreferencesSection />, { wrapper: buildWrapper() });
    const user = userEvent.setup();

    // Wait for data to load, then click Russian language
    const ruRadio = await screen.findByTestId('lang-ru');
    await user.click(ruRadio);

    const stored = JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}');
    expect(stored.language).toBe('RU');
  });

  it('renders preferences loaded from API', async () => {
    render(<ProfilePreferencesSection />, { wrapper: buildWrapper() });

    // Wait for API data to load — LIGHT theme should make "Light" button active
    const lightButton = await screen.findByRole('button', { name: 'Light' });
    expect(lightButton).toHaveAttribute('aria-pressed', 'true');

    const darkButton = screen.getByRole('button', { name: 'Dark' });
    expect(darkButton).toHaveAttribute('aria-pressed', 'false');
  });
});
