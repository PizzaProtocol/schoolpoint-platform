import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import { ChangePasswordRequiredPage } from './ChangePasswordRequiredPage';
import { NotifierProvider } from '../../../app/providers/NotifierProvider';
import { SettingsProvider } from '../../../app/providers/SettingsProvider';
import { LanguageProvider } from '../../../app/providers/LanguageProvider';
import { ThemeProvider } from '../../../app/providers/ThemeProvider';

const mockMutate = vi.fn();

vi.mock('../../../shared/hooks/useAuthMutation', () => ({
  useChangePasswordRequiredMutation: () => ({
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
    changePasswordRequired: vi.fn(),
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
    logout: vi.fn(),
    refreshUser: vi.fn(),
    isAuthenticated: false,
    isPasswordChangeRequired: false,
  }),
  AuthProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('../../../shared/services/auth', () => ({
  authStorageService: {
    clear: vi.fn(),
    getAccessToken: () => 'tok',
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
              <MemoryRouter initialEntries={['/change-password-required']}>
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

describe('ChangePasswordRequiredPage (mustChangePassword=true flow)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  describe('rendering', () => {
    it('renders all three password fields including the temporary-password one', () => {
      render(<ChangePasswordRequiredPage />, { wrapper: buildWrapper() });
      expect(getInputByName('currentPassword')).toBeInTheDocument();
      expect(getInputByName('newPassword')).toBeInTheDocument();
      expect(getInputByName('confirmPassword')).toBeInTheDocument();
    });
  });

  describe('validation', () => {
    it('shows error when temporary password is empty', async () => {
      render(<ChangePasswordRequiredPage />, { wrapper: buildWrapper() });
      const user = userEvent.setup();
      await user.type(getInputByName('newPassword'), 'NewPassword1!');
      await user.type(getInputByName('confirmPassword'), 'NewPassword1!');
      submitForm();
      expect(await screen.findByText('Current password is required')).toBeInTheDocument();
      expect(mockMutate).not.toHaveBeenCalled();
    });

    it('shows error when newPassword does not satisfy the rules', async () => {
      render(<ChangePasswordRequiredPage />, { wrapper: buildWrapper() });
      const user = userEvent.setup();
      await user.type(getInputByName('currentPassword'), 'TempPass1!');
      await user.type(getInputByName('newPassword'), 'lowercase');
      await user.type(getInputByName('confirmPassword'), 'lowercase');
      submitForm();
      expect(await screen.findByText('At least 1 digit')).toBeInTheDocument();
      expect(mockMutate).not.toHaveBeenCalled();
    });

    it('shows error when confirmPassword does not match', async () => {
      render(<ChangePasswordRequiredPage />, { wrapper: buildWrapper() });
      const user = userEvent.setup();
      await user.type(getInputByName('currentPassword'), 'TempPass1!');
      await user.type(getInputByName('newPassword'), 'NewPassword1!');
      await user.type(getInputByName('confirmPassword'), 'Different1!');
      submitForm();
      expect(await screen.findByText('Passwords do not match')).toBeInTheDocument();
      expect(mockMutate).not.toHaveBeenCalled();
    });

    it('shows error when newPassword equals the temporary one', async () => {
      render(<ChangePasswordRequiredPage />, { wrapper: buildWrapper() });
      const user = userEvent.setup();
      await user.type(getInputByName('currentPassword'), 'SamePass1!');
      await user.type(getInputByName('newPassword'), 'SamePass1!');
      await user.type(getInputByName('confirmPassword'), 'SamePass1!');
      submitForm();
      expect(
        await screen.findByText('New password must be different from the temporary one')
      ).toBeInTheDocument();
      expect(mockMutate).not.toHaveBeenCalled();
    });
  });

  describe('submission — happy path', () => {
    it('sends { currentPassword, newPassword } and does NOT include confirmPassword', async () => {
      render(<ChangePasswordRequiredPage />, { wrapper: buildWrapper() });
      const user = userEvent.setup();
      await user.type(getInputByName('currentPassword'), 'TempPass1!');
      await user.type(getInputByName('newPassword'), 'NewPassword1!');
      await user.type(getInputByName('confirmPassword'), 'NewPassword1!');
      submitForm();

      await waitFor(() => {
        expect(mockMutate).toHaveBeenCalledTimes(1);
      });

      const [payload] = mockMutate.mock.calls[0];
      expect(payload).toEqual({
        currentPassword: 'TempPass1!',
        newPassword: 'NewPassword1!',
      });
      expect(payload).not.toHaveProperty('confirmPassword');
    });
  });
});
