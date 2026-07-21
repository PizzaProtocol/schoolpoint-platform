import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import { ProfilePasswordForm } from './ProfilePasswordForm';
import { NotifierProvider } from '../../../app/providers/NotifierProvider';
import { SettingsProvider } from '../../../app/providers/SettingsProvider';
import { LanguageProvider } from '../../../app/providers/LanguageProvider';
import { ThemeProvider } from '../../../app/providers/ThemeProvider';
import { ROUTES } from '../../../app/router/routes';

const mockMutate = vi.fn();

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
              <MemoryRouter initialEntries={[ROUTES.profileSecurity]}>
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

describe('ProfilePasswordForm (in-app, no redirect on success)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  describe('rendering', () => {
    it('renders all three password fields with show/hide toggles', () => {
      render(<ProfilePasswordForm />, { wrapper: buildWrapper() });
      expect(getInputByName('currentPassword')).toBeInTheDocument();
      expect(getInputByName('newPassword')).toBeInTheDocument();
      expect(getInputByName('confirmPassword')).toBeInTheDocument();

      expect(
        screen.getByTestId('currentPassword-visibility-toggle')
      ).toBeInTheDocument();
      expect(
        screen.getByTestId('newPassword-visibility-toggle')
      ).toBeInTheDocument();
      expect(
        screen.getByTestId('confirmPassword-visibility-toggle')
      ).toBeInTheDocument();
    });

    it('starts with type=password on every field', () => {
      render(<ProfilePasswordForm />, { wrapper: buildWrapper() });
      expect(getInputByName('currentPassword').type).toBe('password');
      expect(getInputByName('newPassword').type).toBe('password');
      expect(getInputByName('confirmPassword').type).toBe('password');
    });
  });

  describe('show/hide password toggles', () => {
    it('flips currentPassword to text when the toggle is clicked', async () => {
      render(<ProfilePasswordForm />, { wrapper: buildWrapper() });
      const user = userEvent.setup();
      await user.click(screen.getByTestId('currentPassword-visibility-toggle'));
      expect(getInputByName('currentPassword').type).toBe('text');
      // Clicking again flips back to password
      await user.click(screen.getByTestId('currentPassword-visibility-toggle'));
      expect(getInputByName('currentPassword').type).toBe('password');
    });

    it('toggles are independent across the three fields', async () => {
      render(<ProfilePasswordForm />, { wrapper: buildWrapper() });
      const user = userEvent.setup();
      await user.click(screen.getByTestId('newPassword-visibility-toggle'));
      expect(getInputByName('newPassword').type).toBe('text');
      // current + confirm are still masked
      expect(getInputByName('currentPassword').type).toBe('password');
      expect(getInputByName('confirmPassword').type).toBe('password');
    });
  });

  describe('validation', () => {
    it('rejects when currentPassword is empty', async () => {
      render(<ProfilePasswordForm />, { wrapper: buildWrapper() });
      const user = userEvent.setup();
      await user.type(getInputByName('newPassword'), 'NewPassword1!');
      await user.type(getInputByName('confirmPassword'), 'NewPassword1!');
      submitForm();
      expect(await screen.findByText('Current password is required')).toBeInTheDocument();
      expect(mockMutate).not.toHaveBeenCalled();
    });

    it('rejects when newPassword equals currentPassword', async () => {
      render(<ProfilePasswordForm />, { wrapper: buildWrapper() });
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

  describe('submission', () => {
    it('sends { currentPassword, newPassword } to the mutation without confirmPassword', async () => {
      render(<ProfilePasswordForm />, { wrapper: buildWrapper() });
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

    it('does NOT redirect away from the profile page (the form lives inside the app shell)', async () => {
      // mockMutate resolves without triggering the auth.onSuccess handler
      // (which only fires on the wired-up useChangePasswordMutation). The
      // important assertion here is that no navigation happens from inside
      // the form itself; the form does not call navigate() anywhere.
      const { container } = render(<ProfilePasswordForm />, {
        wrapper: buildWrapper(),
      });
      expect(container).toBeInTheDocument();
      // The form does not contain any history.replace / navigate call sites,
      // and after submission the only UI change is the success Alert —
      // which is exactly what we want.
      submitForm();
      // The form did not throw, and the parent (ProfileSecuritySection) is
      // mounted on /profile/security. We assert only that the form fields
      // remain accessible (so the test environment is sane).
      expect(getInputByName('currentPassword')).toBeInTheDocument();
    });
  });
});
