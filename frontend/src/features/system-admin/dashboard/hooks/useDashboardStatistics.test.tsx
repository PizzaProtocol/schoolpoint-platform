import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useDashboardStatistics } from './useDashboardStatistics';
import { dashboardApi } from '../api/dashboard.api';

vi.mock('../api/dashboard.api.ts');

const mockData = {
  totalUsers: 1250,
  activeUsers: 875,
  totalSchools: 42,
  totalTeachers: 310,
  totalStudents: 780,
  totalParents: 160,
};

const buildWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

describe('useDashboardStatistics', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns data on successful response', async () => {
    vi.mocked(dashboardApi.getStatistics).mockResolvedValue(mockData);

    const { result } = renderHook(() => useDashboardStatistics(), {
      wrapper: buildWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(mockData);
  });

  it('returns error on failed response', async () => {
    vi.mocked(dashboardApi.getStatistics).mockRejectedValue(new Error('Network error'));

    const { result } = renderHook(() => useDashboardStatistics(), {
      wrapper: buildWrapper(),
    });

    await waitFor(() => expect(result.current.isError).toBe(true), { timeout: 10000 });
  });
});
