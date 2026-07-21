import type { CriticalEvent } from '../types/dashboard.types';

export function useCriticalEvents() {
  return {
    data: undefined as CriticalEvent[] | undefined,
    isLoading: false,
    isError: false,
    refetch: () => {},
  };
}
