import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DeveloperProvider } from '../../context/DeveloperContext';
import { DeveloperToolbar } from '../DeveloperToolbar';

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

function renderToolbar() {
  return render(
    <DeveloperProvider>
      <DeveloperToolbar />
    </DeveloperProvider>,
  );
}

describe('DeveloperToolbar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows loading state initially', () => {
    mockGetSession.mockReturnValue(new Promise(() => {}));
    renderToolbar();
    expect(screen.getByText('Developer Mode ...')).toBeInTheDocument();
  });

  it('shows Disabled state and Enable button when session is off', async () => {
    mockGetSession.mockResolvedValue({ enabled: false, remainingSeconds: 0 });

    renderToolbar();

    await waitFor(() => {
      expect(screen.getByText('Developer Mode')).toBeInTheDocument();
    });
    expect(screen.getByText('Disabled')).toBeInTheDocument();
    expect(screen.getByText('Enable')).toBeInTheDocument();
  });

  it('shows Active state and Disable button when session is on', async () => {
    const future = new Date(Date.now() + 3600000).toISOString();
    mockGetSession.mockResolvedValue({
      enabled: true,
      activatedAt: new Date().toISOString(),
      expiresAt: future,
      remainingSeconds: 3600,
    });

    renderToolbar();

    await waitFor(() => {
      expect(screen.getByText('Active')).toBeInTheDocument();
    });
    expect(screen.getByText('Disable')).toBeInTheDocument();
  });

  it('opens enable dialog when Enable button is clicked', async () => {
    mockGetSession.mockResolvedValue({ enabled: false, remainingSeconds: 0 });
    const user = userEvent.setup();

    renderToolbar();

    await waitFor(() => {
      expect(screen.getByText('Enable')).toBeInTheDocument();
    });

    await user.click(screen.getByText('Enable'));

    expect(screen.getByText('Enable Developer Mode?')).toBeInTheDocument();
  });
});
