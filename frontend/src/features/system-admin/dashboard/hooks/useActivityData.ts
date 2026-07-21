import type { ActivityMetric } from '../types/dashboard.types';

export function useActivityData() {
  return {
    data: undefined as ActivityMetric[] | undefined,
    isLoading: false,
    isError: false,
    refetch: () => {},
  };
}
