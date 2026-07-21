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

describe('DeveloperToolbar interactions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('opens enable dialog and calls enableSession on confirm', async () => {
    mockGetSession.mockResolvedValue({ enabled: false, remainingSeconds: 0 });
    mockEnableSession.mockResolvedValue(undefined);
    const user = userEvent.setup();

    renderToolbar();

    await waitFor(() => expect(screen.getByText('Enable')).toBeInTheDocument());
    await user.click(screen.getByText('Enable'));

    await waitFor(() => expect(screen.getByText('Enable Developer Mode?')).toBeInTheDocument());

    const confirmBtn = screen
      .getByText('Enable Developer Mode?')
      .closest('[role="dialog"]')
      ?.querySelector('button:last-child');

    if (confirmBtn) await user.click(confirmBtn);

    await waitFor(() => {
      expect(mockEnableSession).toHaveBeenCalledTimes(1);
    });
  });

  it('opens disable dialog and calls disableSession on confirm', async () => {
    const future = new Date(Date.now() + 3600000).toISOString();
    mockGetSession.mockResolvedValue({
      enabled: true,
      activatedAt: new Date().toISOString(),
      expiresAt: future,
      remainingSeconds: 3600,
    });
    mockDisableSession.mockResolvedValue(undefined);
    const user = userEvent.setup();

    renderToolbar();

    await waitFor(() => expect(screen.getByText('Disable')).toBeInTheDocument());
    await user.click(screen.getByText('Disable'));

    await waitFor(() => expect(screen.getByText('Disable Developer Mode?')).toBeInTheDocument());

    const confirmBtn = screen
      .getByText('Disable Developer Mode?')
      .closest('[role="dialog"]')
      ?.querySelector('button:last-child');

    if (confirmBtn) await user.click(confirmBtn);

    await waitFor(() => {
      expect(mockDisableSession).toHaveBeenCalledTimes(1);
    });
  });

  it('cancels enable dialog and does not call enableSession', async () => {
    mockGetSession.mockResolvedValue({ enabled: false, remainingSeconds: 0 });
    const user = userEvent.setup();

    renderToolbar();

    await waitFor(() => expect(screen.getByText('Enable')).toBeInTheDocument());
    await user.click(screen.getByText('Enable'));

    await waitFor(() => expect(screen.getByText('Enable Developer Mode?')).toBeInTheDocument());
    await user.click(screen.getByText('common.cancel'));

    await waitFor(() => {
      expect(screen.queryByText('Enable Developer Mode?')).not.toBeInTheDocument();
    });
    expect(mockEnableSession).not.toHaveBeenCalled();
  });
});
