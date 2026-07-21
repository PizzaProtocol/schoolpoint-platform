import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { DeveloperProvider } from '../../context/DeveloperContext';
import { useDeveloperSession } from '../useDeveloperSession';

const mockGetSession = vi.fn();
const mockEnableSession = vi.fn();
const mockDisableSession = vi.fn();

vi.mock('../../api/developerSessionApi', () => ({
  developerSessionApi: {
    getSession: (...args: unknown[]) => mockGetSession(...args),
    enableSession: (...args: unknown[]) => mockEnableSession(...args),
    disableSession: (...args: unknown[]) => mockDisableSession(...args),
  },
}));

const TestComponent: React.FC = () => {
  const { enabled, remainingSeconds, loading, error, enable, disable } =
    useDeveloperSession();

  return (
    <div>
      <span data-testid="enabled">{String(enabled)}</span>
      <span data-testid="remaining">{remainingSeconds}</span>
      <span data-testid="loading">{String(loading)}</span>
      <span data-testid="error">{error ?? ''}</span>
      <button data-testid="enable-btn" onClick={() => enable().catch(() => {})}>
        Enable
      </button>
      <button data-testid="disable-btn" onClick={() => disable().catch(() => {})}>
        Disable
      </button>
    </div>
  );
};

function renderWithProvider() {
  return render(
    <DeveloperProvider>
      <TestComponent />
    </DeveloperProvider>,
  );
}

describe('useDeveloperSession', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns enabled=false and remainingSeconds=0 for disabled session', async () => {
    mockGetSession.mockResolvedValue({ enabled: false, remainingSeconds: 0 });

    renderWithProvider();

    await waitFor(() => {
      expect(screen.getByTestId('enabled')).toHaveTextContent('false');
    });
    expect(screen.getByTestId('remaining')).toHaveTextContent('0');
  });

  it('returns enabled=true and remainingSeconds for active session', async () => {
    const future = new Date(Date.now() + 60000).toISOString();
    mockGetSession.mockResolvedValue({
      enabled: true,
      activatedAt: new Date().toISOString(),
      expiresAt: future,
      remainingSeconds: 60,
    });

    renderWithProvider();

    await waitFor(() => {
      expect(screen.getByTestId('enabled')).toHaveTextContent('true');
    });
    expect(screen.getByTestId('remaining')).toHaveTextContent('60');
  });

  it('returns loading initially', () => {
    mockGetSession.mockReturnValue(new Promise(() => {}));

    renderWithProvider();

    expect(screen.getByTestId('loading')).toHaveTextContent('true');
  });

  it('sets error on network failure', async () => {
    mockGetSession.mockRejectedValue(new Error('Network Error'));

    renderWithProvider();

    await waitFor(() => {
      expect(screen.getByTestId('error')).toHaveTextContent('Network Error');
    });
  });

  it('calls enable and refreshes session', async () => {
    mockGetSession.mockResolvedValue({ enabled: false, remainingSeconds: 0 });
    mockEnableSession.mockResolvedValue(undefined);

    renderWithProvider();

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('false');
    });

    mockGetSession.mockResolvedValue({
      enabled: true,
      activatedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
      remainingSeconds: 3600,
    });

    screen.getByTestId('enable-btn').click();

    await waitFor(() => {
      expect(screen.getByTestId('enabled')).toHaveTextContent('true');
    });
  });

  it('calls disable and sets enabled=false', async () => {
    const future = new Date(Date.now() + 60000).toISOString();
    mockGetSession.mockResolvedValue({
      enabled: true,
      activatedAt: new Date().toISOString(),
      expiresAt: future,
      remainingSeconds: 60,
    });
    mockDisableSession.mockResolvedValue(undefined);

    renderWithProvider();

    await waitFor(() => {
      expect(screen.getByTestId('enabled')).toHaveTextContent('true');
    });

    screen.getByTestId('disable-btn').click();

    await waitFor(() => {
      expect(screen.getByTestId('enabled')).toHaveTextContent('false');
    });
  });
});
