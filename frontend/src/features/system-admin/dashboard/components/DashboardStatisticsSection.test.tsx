import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DashboardStatisticsSection } from './DashboardStatisticsSection';
import { dashboardApi } from '../api/dashboard.api';

vi.mock('../../../../shared/i18n/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('../api/dashboard.api', () => ({
  dashboardApi: {
    getStatistics: vi.fn(),
  },
}));

const renderSection = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <DashboardStatisticsSection />
    </QueryClientProvider>
  );
};

describe('DashboardStatisticsSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders title', () => {
    vi.mocked(dashboardApi.getStatistics).mockResolvedValue({
      totalUsers: 100, activeUsers: 50, totalSchools: 5,
      totalTeachers: 20, totalStudents: 60, totalParents: 15,
    });
    renderSection();
    expect(screen.getByText('systemAdminDashboard.statisticsTitle')).toBeInTheDocument();
  });

  it('shows empty state when all values are zero', async () => {
    vi.mocked(dashboardApi.getStatistics).mockResolvedValue({
      totalUsers: 0, activeUsers: 0, totalSchools: 0,
      totalTeachers: 0, totalStudents: 0, totalParents: 0,
    });
    renderSection();
    await waitFor(() => {
      expect(screen.getByText('systemAdminDashboard.emptyTitle')).toBeInTheDocument();
    }, { timeout: 5000 });
    expect(screen.queryByText('systemAdminDashboard.statisticsTitle')).not.toBeInTheDocument();
  });

  it('shows cards when values are non-zero', async () => {
    vi.mocked(dashboardApi.getStatistics).mockResolvedValue({
      totalUsers: 100, activeUsers: 50, totalSchools: 5,
      totalTeachers: 20, totalStudents: 60, totalParents: 15,
    });
    renderSection();
    await waitFor(() => {
      expect(screen.getByText('systemAdminDashboard.totalUsers')).toBeInTheDocument();
    }, { timeout: 5000 });
    expect(screen.queryByText('systemAdminDashboard.emptyTitle')).not.toBeInTheDocument();
  });
});
