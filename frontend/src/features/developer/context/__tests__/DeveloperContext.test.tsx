import { act, render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DeveloperProvider, useDeveloperState, useDeveloperActions } from '../DeveloperContext';
import { DeveloperSessionUnavailableError } from '../../api';
import { DEVELOPER_REFRESH_INTERVAL_MS } from '../../constants/developer';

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

/** Flush pending microtasks (Promise callbacks) inside act. */
async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve();
  });
}

const StateConsumer: React.FC = () => {
  const { session, loading, error } = useDeveloperState();
  return (
    <div>
      <span data-testid="enabled">{String(session.enabled)}</span>
      <span data-testid="remaining">{session.remainingSeconds}</span>
      <span data-testid="loading">{String(loading)}</span>
      <span data-testid="error">{error ?? ''}</span>
    </div>
  );
};

const ActionsConsumer: React.FC = () => {
  const { enable, disable } = useDeveloperActions();
  return (
    <div>
      <button data-testid="enable-btn" onClick={() => enable().catch(() => {})}>
        Enable
      </button>
      <button data-testid="disable-btn" onClick={() => disable().catch(() => {})}>
        Disable
      </button>
    </div>
  );
};

function renderProvider(children: React.ReactNode) {
  return render(<DeveloperProvider>{children}</DeveloperProvider>);
}

describe('DeveloperContext', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('initial load', () => {
    it('shows loading state initially', () => {
      mockGetSession.mockReturnValue(new Promise(() => {}));

      renderProvider(<StateConsumer />);

      expect(screen.getByTestId('loading')).toHaveTextContent('true');
    });

    it('sets enabled=false when session is disabled', async () => {
      mockGetSession.mockResolvedValue({ enabled: false, remainingSeconds: 0 });

      renderProvider(<StateConsumer />);

      await waitFor(() => {
        expect(screen.getByTestId('loading')).toHaveTextContent('false');
      });
      expect(screen.getByTestId('enabled')).toHaveTextContent('false');
    });

    it('sets session data when session is active', async () => {
      const future = new Date(Date.now() + 3600000).toISOString();
      mockGetSession.mockResolvedValue({
        enabled: true,
        activatedAt: new Date().toISOString(),
        expiresAt: future,
        remainingSeconds: 3600,
      });

      renderProvider(<StateConsumer />);

      await waitFor(() => {
        expect(screen.getByTestId('enabled')).toHaveTextContent('true');
      });
      expect(screen.getByTestId('remaining')).toHaveTextContent('3600');
    });

    it('clears session on 403 and does not set error', async () => {
      mockGetSession.mockRejectedValue(
        new DeveloperSessionUnavailableError('Forbidden', 403),
      );

      renderProvider(<StateConsumer />);

      await waitFor(() => {
        expect(screen.getByTestId('loading')).toHaveTextContent('false');
      });
      expect(screen.getByTestId('enabled')).toHaveTextContent('false');
      expect(screen.getByTestId('error')).toHaveTextContent('');
    });

    it('sets error on network failure', async () => {
      mockGetSession.mockRejectedValue(new Error('Network Error'));

      renderProvider(<StateConsumer />);

      await waitFor(() => {
        expect(screen.getByTestId('error')).toHaveTextContent('Network Error');
      });
    });
  });

  describe('actions', () => {
    it('calls enableSession and refreshes on enable', async () => {
      mockGetSession.mockResolvedValue({ enabled: false, remainingSeconds: 0 });
      mockEnableSession.mockResolvedValue(undefined);

      renderProvider(
        <>
          <StateConsumer />
          <ActionsConsumer />
        </>,
      );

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
        expect(mockEnableSession).toHaveBeenCalledTimes(1);
      });
      await waitFor(() => {
        expect(screen.getByTestId('enabled')).toHaveTextContent('true');
      });
    });

    it('calls disableSession and sets enabled=false on disable', async () => {
      const future = new Date(Date.now() + 3600000).toISOString();
      mockGetSession.mockResolvedValue({
        enabled: true,
        activatedAt: new Date().toISOString(),
        expiresAt: future,
        remainingSeconds: 3600,
      });
      mockDisableSession.mockResolvedValue(undefined);

      renderProvider(
        <>
          <StateConsumer />
          <ActionsConsumer />
        </>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('enabled')).toHaveTextContent('true');
      });

      screen.getByTestId('disable-btn').click();

      await waitFor(() => {
        expect(mockDisableSession).toHaveBeenCalledTimes(1);
      });
      await waitFor(() => {
        expect(screen.getByTestId('enabled')).toHaveTextContent('false');
      });
    });
  });

  describe('auto-countdown', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    it('decrements remainingSeconds over time', async () => {
      const future = new Date(Date.now() + 5000).toISOString();
      mockGetSession.mockResolvedValue({
        enabled: true,
        activatedAt: new Date().toISOString(),
        expiresAt: future,
        remainingSeconds: 5,
      });

      renderProvider(<StateConsumer />);
      await flushMicrotasks();

      expect(screen.getByTestId('enabled')).toHaveTextContent('true');
      expect(screen.getByTestId('remaining')).toHaveTextContent('5');

      act(() => {
        vi.advanceTimersByTime(DEVELOPER_REFRESH_INTERVAL_MS);
      });

      expect(screen.getByTestId('remaining')).toHaveTextContent('4');
    });

    it('transitions to disabled when session expires', async () => {
      const future = new Date(Date.now() + 2000).toISOString();
      mockGetSession.mockResolvedValue({
        enabled: true,
        activatedAt: new Date().toISOString(),
        expiresAt: future,
        remainingSeconds: 2,
      });

      renderProvider(<StateConsumer />);
      await flushMicrotasks();

      expect(screen.getByTestId('enabled')).toHaveTextContent('true');

      mockGetSession.mockResolvedValue({
        enabled: false,
        remainingSeconds: 0,
      });

      act(() => {
        vi.advanceTimersByTime(3000);
      });

      await flushMicrotasks();

      expect(screen.getByTestId('enabled')).toHaveTextContent('false');
      expect(screen.getByTestId('remaining')).toHaveTextContent('0');
    });
  });

  describe('provider guard', () => {
    it('throws error when hooks used outside provider', () => {
      expect(() => render(<StateConsumer />)).toThrow(
        'useDeveloperState must be used within a DeveloperProvider',
      );
    });
  });
});
