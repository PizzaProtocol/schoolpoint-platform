import type { SupportItem } from '../types/dashboard.types';

export function useSupportOverview() {
  return {
    data: undefined as SupportItem[] | undefined,
    isLoading: false,
    isError: false,
    refetch: () => {},
  };
}
