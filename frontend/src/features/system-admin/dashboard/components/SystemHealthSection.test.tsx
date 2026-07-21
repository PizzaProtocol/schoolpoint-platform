import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SystemHealthSection } from './SystemHealthSection';
import { healthApi } from '../api/health.api';

vi.mock('../../../../shared/i18n/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('../api/health.api', () => ({
  healthApi: {
    get: vi.fn(),
  },
}));

const renderSection = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <SystemHealthSection />
    </QueryClientProvider>
  );
};

describe('SystemHealthSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders title', () => {
    vi.mocked(healthApi.get).mockResolvedValue({
      status: 'UP',
      components: [
        { component: 'Backend', status: 'UP' },
        { component: 'Database', status: 'UP' },
        { component: 'SMTP', status: 'UP' },
        { component: 'Storage', status: 'UP' },
      ],
    });
    renderSection();
    expect(screen.getByText('systemAdminDashboard.healthTitle')).toBeInTheDocument();
  });

  it('renders all four components', async () => {
    vi.mocked(healthApi.get).mockResolvedValue({
      status: 'UP',
      components: [
        { component: 'Backend', status: 'UP' },
        { component: 'Database', status: 'UP' },
        { component: 'SMTP', status: 'UP' },
        { component: 'Storage', status: 'UP' },
      ],
    });
    renderSection();
    await waitFor(() => {
      expect(screen.getByText('systemAdminDashboard.healthBackend')).toBeInTheDocument();
      expect(screen.getByText('systemAdminDashboard.healthDatabase')).toBeInTheDocument();
      expect(screen.getByText('systemAdminDashboard.healthSmtp')).toBeInTheDocument();
      expect(screen.getByText('systemAdminDashboard.healthStorage')).toBeInTheDocument();
    });
  });

  it('shows error state on API failure', async () => {
    vi.mocked(healthApi.get).mockRejectedValue(new Error('Fail'));
    renderSection();
    await waitFor(() => {
      expect(screen.getByText('systemAdminDashboard.healthLoadFailed')).toBeInTheDocument();
    }, { timeout: 5000 });
  });
});
