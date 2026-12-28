import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PdfToolbar } from './PdfToolbar';
import { SettingsProvider } from '../../../app/providers/SettingsProvider';
import { ThemeProvider } from '../../../app/providers/ThemeProvider';
import { resolvePdfNightEnabled } from '../model/pdfNightMode';

vi.mock('../../../app/providers/AuthProvider', () => ({
  useAuth: () => ({
    user: null,
    accessToken: null,
    isLoading: false,
    isSystemAdmin: false,
    isAuthenticated: false,
    isPasswordChangeRequired: false,
    login: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
    reloadIdentity: vi.fn(),
  }),
  AuthProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

function baseProps(overrides = {}) {
  return {
    mode: 'DESIGN' as const,
    onModeChange: vi.fn(),
    canUndo: false,
    canRedo: false,
    onUndo: vi.fn(),
    onRedo: vi.fn(),
    pageCount: 1,
    currentPage: 0,
    onPageChange: vi.fn(),
    fieldsCount: 0,
    sourcePageIndices: null,
    ...overrides,
  };
}

function renderToolbar(props: Record<string, unknown> = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <SettingsProvider>
        <ThemeProvider>
          <PdfToolbar {...baseProps(props)} />
        </ThemeProvider>
      </SettingsProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  cleanup();
  localStorage.clear();
  delete document.documentElement.dataset.spTheme;
});

describe('PDF toolbar UI theme toggle vs PDF night mode', () => {
  it('moon button switches the app theme (data-sp-theme) light ↔ dark', async () => {
    renderToolbar();
    await waitFor(() => expect(document.documentElement.dataset.spTheme).toBe('light'));
    expect(screen.queryByRole('button', { name: 'Включить светлую тему' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('ui-theme-toggle'));
    await waitFor(() => expect(document.documentElement.dataset.spTheme).toBe('dark'));

    fireEvent.click(screen.getByRole('button', { name: 'Включить светлую тему' }));
    await waitFor(() => expect(document.documentElement.dataset.spTheme).toBe('light'));
  });

  it('explicit PDF night toggle is separate and never mutates the UI theme', async () => {
    const onPdfNightModeChange = vi.fn();
    renderToolbar({ onPdfNightModeChange, pdfNightMode: false });
    await waitFor(() => expect(document.documentElement.dataset.spTheme).toBe('light'));

    fireEvent.click(screen.getByTestId('pdf-night-mode-toggle'));
    expect(onPdfNightModeChange).toHaveBeenCalledWith(true);
    expect(document.documentElement.dataset.spTheme).toBe('light');
  });

  it('auto PDF night mode is always off and independent of app dark mode', () => {
    expect(resolvePdfNightEnabled('auto', true)).toBe(false);
    expect(resolvePdfNightEnabled('auto', false)).toBe(false);
    expect(resolvePdfNightEnabled('on', false)).toBe(true);
    expect(resolvePdfNightEnabled('off', true)).toBe(false);
  });
});
