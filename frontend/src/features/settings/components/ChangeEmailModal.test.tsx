import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { ChangeEmailModal } from './ChangeEmailModal';
import { NotifierProvider } from '../../../app/providers/NotifierProvider';
import { SettingsProvider } from '../../../app/providers/SettingsProvider';
import { LanguageProvider } from '../../../app/providers/LanguageProvider';
import { ThemeProvider } from '../../../app/providers/ThemeProvider';

const mockMutate = vi.fn();

vi.mock('../../../shared/hooks/useEmailChange', () => ({
  useCreateEmailChange: () => ({
    mutate: mockMutate,
    isPending: false,
  }),
  useEmailChangeStatus: () => ({
    data: null,
    isLoading: false,
  }),
  useResendEmailChange: () => ({
    mutate: vi.fn(),
    isPending: false,
  }),
  useCancelEmailChange: () => ({
    mutate: vi.fn(),
    isPending: false,
  }),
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

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>
    <NotifierProvider>
      <SettingsProvider>
        <LanguageProvider>
          <ThemeProvider>{children}</ThemeProvider>
        </LanguageProvider>
      </SettingsProvider>
    </NotifierProvider>
  </QueryClientProvider>
);

const renderModal = (open = true, onClose = vi.fn()) =>
  render(<ChangeEmailModal open={open} onClose={onClose} />, { wrapper });

const submitForm = () => {
  const form = document.querySelector('form');
  if (!form) throw new Error('Form not found');
  fireEvent.submit(form);
};

/** Helper: get an input by its `name` attribute */
const getInputByName = (name: string) =>
  document.querySelector(`input[name="${name}"]`) as HTMLInputElement;

describe('ChangeEmailModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  describe('rendering', () => {
    it('renders all form fields', () => {
      renderModal();
      expect(getInputByName('newEmail')).toBeInTheDocument();
      expect(getInputByName('confirmNewEmail')).toBeInTheDocument();
      expect(getInputByName('currentPassword')).toBeInTheDocument();
    });

    it('shows save button disabled when fields are empty', () => {
      renderModal();
      const saveBtn = screen.getByRole('button', { name: /save changes/i });
      expect(saveBtn).toBeDisabled();
    });

    it('shows cancel button', () => {
      renderModal();
      expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument();
    });

    it('does not render when closed', () => {
      renderModal(false);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('validation', () => {
    it('shows new email required error on submit with empty email', async () => {
      renderModal();
      await userEvent.type(getInputByName('confirmNewEmail'), 'test@test.com');
      await userEvent.type(getInputByName('currentPassword'), 'somepass');
      submitForm();
      expect(await screen.findByText('New email is required')).toBeInTheDocument();
      expect(mockMutate).not.toHaveBeenCalled();
    });

    it('shows password required error on submit with empty password', async () => {
      renderModal();
      const user = userEvent.setup();
      await user.type(getInputByName('newEmail'), 'test@test.com');
      await user.type(getInputByName('confirmNewEmail'), 'test@test.com');
      submitForm();
      expect(await screen.findByText('Current password is required')).toBeInTheDocument();
      expect(mockMutate).not.toHaveBeenCalled();
    });

    it('shows invalid email error', async () => {
      renderModal();
      const user = userEvent.setup();
      await user.type(getInputByName('newEmail'), 'invalid');
      await user.type(getInputByName('confirmNewEmail'), 'invalid');
      await user.type(getInputByName('currentPassword'), 'password123');
      submitForm();
      expect(await screen.findByText('Please enter a valid email address')).toBeInTheDocument();
      expect(mockMutate).not.toHaveBeenCalled();
    });

    it('shows email mismatch error', async () => {
      renderModal();
      const user = userEvent.setup();
      await user.type(getInputByName('newEmail'), 'first@test.com');
      await user.type(getInputByName('confirmNewEmail'), 'second@test.com');
      await user.type(getInputByName('currentPassword'), 'password123');
      submitForm();
      expect(await screen.findByText('Emails do not match')).toBeInTheDocument();
      expect(mockMutate).not.toHaveBeenCalled();
    });
  });

  describe('submission', () => {
    it('calls mutate with email and password on valid submit', async () => {
      renderModal();
      const user = userEvent.setup();
      await user.type(getInputByName('newEmail'), 'new@test.com');
      await user.type(getInputByName('confirmNewEmail'), 'new@test.com');
      await user.type(getInputByName('currentPassword'), 'myPassword1');
      await user.click(screen.getByRole('button', { name: /save changes/i }));
      await waitFor(() => {
        expect(mockMutate).toHaveBeenCalledWith(
          { newEmail: 'new@test.com', currentPassword: 'myPassword1' },
          expect.any(Object)
        );
      });
    });

    it('save button is enabled when all fields are filled', async () => {
      renderModal();
      const user = userEvent.setup();
      await user.type(getInputByName('newEmail'), 'a@b.com');
      await user.type(getInputByName('confirmNewEmail'), 'a@b.com');
      await user.type(getInputByName('currentPassword'), 'pass');
      expect(screen.getByRole('button', { name: /save changes/i })).not.toBeDisabled();
    });
  });

  describe('error handling', () => {
    it('shows incorrect password error on 400 with Invalid password', async () => {
      mockMutate.mockImplementation((_data, { onError }) => {
        onError({ response: { status: 400, data: { message: 'Invalid password' } } });
      });
      renderModal();
      const user = userEvent.setup();
      await user.type(getInputByName('newEmail'), 'new@test.com');
      await user.type(getInputByName('confirmNewEmail'), 'new@test.com');
      await user.type(getInputByName('currentPassword'), 'wrong');
      await user.click(screen.getByRole('button', { name: /save changes/i }));
      expect(await screen.findByText('Incorrect password')).toBeInTheDocument();
    });

    it('shows email already in use error', async () => {
      mockMutate.mockImplementation((_data, { onError }) => {
        onError({ response: { status: 400, data: { message: 'Email already in use' } } });
      });
      renderModal();
      const user = userEvent.setup();
      await user.type(getInputByName('newEmail'), 'used@test.com');
      await user.type(getInputByName('confirmNewEmail'), 'used@test.com');
      await user.type(getInputByName('currentPassword'), 'pass');
      await user.click(screen.getByRole('button', { name: /save changes/i }));
      expect(await screen.findByText('Email already in use')).toBeInTheDocument();
    });

    it('shows rate limit error on 400 with Rate limit exceeded', async () => {
      mockMutate.mockImplementation((_data, { onError }) => {
        onError({ response: { status: 400, data: { message: 'Rate limit exceeded' } } });
      });
      renderModal();
      const user = userEvent.setup();
      await user.type(getInputByName('newEmail'), 'new@test.com');
      await user.type(getInputByName('confirmNewEmail'), 'new@test.com');
      await user.type(getInputByName('currentPassword'), 'pass');
      await user.click(screen.getByRole('button', { name: /save changes/i }));
      expect(await screen.findByText('Too many requests. Please try again later.')).toBeInTheDocument();
    });

    it('shows session expired on 401', async () => {
      mockMutate.mockImplementation((_data, { onError }) => {
        onError({ response: { status: 401 } });
      });
      renderModal();
      const user = userEvent.setup();
      await user.type(getInputByName('newEmail'), 'new@test.com');
      await user.type(getInputByName('confirmNewEmail'), 'new@test.com');
      await user.type(getInputByName('currentPassword'), 'pass');
      await user.click(screen.getByRole('button', { name: /save changes/i }));
      expect(await screen.findByText('Session expired. Please log in again.')).toBeInTheDocument();
    });

    it('shows unexpected error on 500', async () => {
      mockMutate.mockImplementation((_data, { onError }) => {
        onError({ response: { status: 500, data: { message: 'Internal server error' } } });
      });
      renderModal();
      const user = userEvent.setup();
      await user.type(getInputByName('newEmail'), 'new@test.com');
      await user.type(getInputByName('confirmNewEmail'), 'new@test.com');
      await user.type(getInputByName('currentPassword'), 'pass');
      await user.click(screen.getByRole('button', { name: /save changes/i }));
      expect(
        await screen.findByText('Unexpected error occurred. Please try again later.')
      ).toBeInTheDocument();
    });
  });

  describe('password visibility toggle', () => {
    it('toggles password visibility', async () => {
      const user = userEvent.setup();
      renderModal();
      const passwordInput = getInputByName('currentPassword');
      expect(passwordInput).toHaveAttribute('type', 'password');
      const toggleBtn = screen.getByTestId('VisibilityIcon').closest('button')!;
      await user.click(toggleBtn);
      expect(passwordInput).toHaveAttribute('type', 'text');
      await user.click(toggleBtn);
      expect(passwordInput).toHaveAttribute('type', 'password');
    });
  });
});