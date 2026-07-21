import { useState, useEffect, useCallback } from 'react';
import { dashboardMock } from '../mocks/dashboard.mock';
import type { DashboardData } from '../types/dashboard.types';

interface UseDashboardDataResult {
  data: DashboardData | null;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => void;
}

export const useDashboardData = (): UseDashboardDataResult => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const fetchData = useCallback(() => {
    setIsLoading(true);
    setIsError(false);
    setError(null);

    const timer = setTimeout(() => {
      try {
        setData(dashboardMock);
        setIsLoading(false);
      } catch (err) {
        setIsError(true);
        setError(err instanceof Error ? err : new Error('Failed to load dashboard data'));
        setIsLoading(false);
      }
    }, 600);

    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const cleanup = fetchData();
    return cleanup;
  }, [fetchData]);

  const refetch = useCallback(() => {
    fetchData();
  }, [fetchData]);

  return { data, isLoading, isError, error, refetch };
};
