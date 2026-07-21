import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { DeveloperProvider } from '../../context/DeveloperContext';
import { DeveloperPage } from '../DeveloperPage';

vi.mock('../../../../shared/i18n/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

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

function renderPage() {
  return render(
    <MemoryRouter>
      <DeveloperProvider>
        <DeveloperPage />
      </DeveloperProvider>
    </MemoryRouter>,
  );
}

describe('DeveloperPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows loading state initially', () => {
    mockGetSession.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByText('Loading developer session ...')).toBeInTheDocument();
  });

  it('shows Disabled session when session is off', async () => {
    mockGetSession.mockResolvedValue({ enabled: false, remainingSeconds: 0 });

    renderPage();

    await waitFor(() => {
      expect(screen.getAllByText('Disabled').length).toBeGreaterThanOrEqual(1);
    });

    expect(screen.getByText('Session')).toBeInTheDocument();
    expect(screen.getByText('Status:')).toBeInTheDocument();
    expect(screen.queryByText('Remaining Time:')).not.toBeInTheDocument();
  });

  it('shows Active session with remaining time when session is on', async () => {
    const future = new Date(Date.now() + 3600000).toISOString();
    mockGetSession.mockResolvedValue({
      enabled: true,
      activatedAt: new Date().toISOString(),
      expiresAt: future,
      remainingSeconds: 3600,
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getAllByText('Active').length).toBeGreaterThanOrEqual(1);
    });

    expect(screen.getByText('Remaining Time:')).toBeInTheDocument();
  });

  it('shows DeveloperToolbar', async () => {
    mockGetSession.mockResolvedValue({ enabled: false, remainingSeconds: 0 });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Developer Mode')).toBeInTheDocument();
    });
  });

  it('shows error message on network failure', async () => {
    mockGetSession.mockRejectedValue(new Error('Network Error'));

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Network Error')).toBeInTheDocument();
    });
  });
});
