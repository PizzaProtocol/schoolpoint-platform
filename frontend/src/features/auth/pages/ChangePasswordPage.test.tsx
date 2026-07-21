import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import type { ReactNode } from 'react';
import { ChangePasswordPage } from './ChangePasswordPage';
import { NotifierProvider } from '../../../app/providers/NotifierProvider';
import { SettingsProvider } from '../../../app/providers/SettingsProvider';
import { LanguageProvider } from '../../../app/providers/LanguageProvider';
import { ThemeProvider } from '../../../app/providers/ThemeProvider';

const mockMutate = vi.fn();
const mockLogout = vi.fn();
const mockClear = vi.fn();

vi.mock('../../../shared/hooks/useAuthMutation', () => ({
  useChangePasswordMutation: () => ({
    mutate: mockMutate,
    isPending: false,
    isError: false,
    isSuccess: false,
    error: null,
    reset: vi.fn(),
  }),
  useLoginMutation: () => ({
    mutate: vi.fn(),
    isPending: false,
  }),
}));

vi.mock('../../../shared/api', () => ({
  authApi: {
    changePassword: vi.fn(),
  },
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

vi.mock('../../../app/providers/AuthProvider', () => ({
  useAuth: () => ({
    user: null,
    accessToken: null,
    isLoading: false,
    login: vi.fn(),
    logout: mockLogout,
    refreshUser: vi.fn(),
    isAuthenticated: false,
    isPasswordChangeRequired: false,
  }),
  AuthProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('../../../shared/services/auth', () => ({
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
              <MemoryRouter initialEntries={['/account/security/change-password']}>
                <Routes>
                  <Route path="/login" element={<div>Login Page</div>} />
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

const getInputByName = (name: string) =>
  document.querySelector(`input[name="${name}"]`) as HTMLInputElement;

const submitForm = () => {
  const form = document.querySelector('form');
  if (!form) throw new Error('Form not found');
  fireEvent.submit(form);
};

describe('ChangePasswordPage (user-initiated flow)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  describe('rendering', () => {
    it('renders all three password fields', () => {
      render(<ChangePasswordPage />, { wrapper: buildWrapper() });
      expect(getInputByName('currentPassword')).toBeInTheDocument();
      expect(getInputByName('newPassword')).toBeInTheDocument();
      expect(getInputByName('confirmPassword')).toBeInTheDocument();
    });
  });

  describe('validation', () => {
    it('shows error when currentPassword is empty', async () => {
      render(<ChangePasswordPage />, { wrapper: buildWrapper() });
      const user = userEvent.setup();
      await user.type(getInputByName('newPassword'), 'NewPassword1!');
      await user.type(getInputByName('confirmPassword'), 'NewPassword1!');
      submitForm();
      expect(await screen.findByText('Current password is required')).toBeInTheDocument();
      expect(mockMutate).not.toHaveBeenCalled();
    });

    it('shows error when newPassword is too short', async () => {
      render(<ChangePasswordPage />, { wrapper: buildWrapper() });
      const user = userEvent.setup();
      await user.type(getInputByName('currentPassword'), 'OldPassword1!');
      await user.type(getInputByName('newPassword'), 'short');
      await user.type(getInputByName('confirmPassword'), 'short');
      submitForm();
      expect(await screen.findByText('At least 8 characters')).toBeInTheDocument();
      expect(mockMutate).not.toHaveBeenCalled();
    });

    it('shows error when confirmPassword does not match newPassword', async () => {
      render(<ChangePasswordPage />, { wrapper: buildWrapper() });
      const user = userEvent.setup();
      await user.type(getInputByName('currentPassword'), 'OldPassword1!');
      await user.type(getInputByName('newPassword'), 'NewPassword1!');
      await user.type(getInputByName('confirmPassword'), 'Different1!');
      submitForm();
      expect(await screen.findByText('Passwords do not match')).toBeInTheDocument();
      expect(mockMutate).not.toHaveBeenCalled();
    });

    it('shows error when newPassword equals currentPassword', async () => {
      render(<ChangePasswordPage />, { wrapper: buildWrapper() });
      const user = userEvent.setup();
      await user.type(getInputByName('currentPassword'), 'SamePassword1!');
      await user.type(getInputByName('newPassword'), 'SamePassword1!');
      await user.type(getInputByName('confirmPassword'), 'SamePassword1!');
      submitForm();
      expect(
        await screen.findByText('New password must be different from the current one')
      ).toBeInTheDocument();
      expect(mockMutate).not.toHaveBeenCalled();
    });
  });

  describe('submission — happy path', () => {
    it('sends { currentPassword, newPassword } and does NOT include confirmPassword', async () => {
      render(<ChangePasswordPage />, { wrapper: buildWrapper() });
      const user = userEvent.setup();
      await user.type(getInputByName('currentPassword'), 'OldPassword1!');
      await user.type(getInputByName('newPassword'), 'NewPassword1!');
      await user.type(getInputByName('confirmPassword'), 'NewPassword1!');
      submitForm();

      await waitFor(() => {
        expect(mockMutate).toHaveBeenCalledTimes(1);
      });

      const [payload] = mockMutate.mock.calls[0];
      expect(payload).toEqual({
        currentPassword: 'OldPassword1!',
        newPassword: 'NewPassword1!',
      });
      expect(payload).not.toHaveProperty('confirmPassword');
    });
  });
});
