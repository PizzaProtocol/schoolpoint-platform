import { useQuery } from '@tanstack/react-query';
import { authStorageService } from '../../services/auth';
import type { CrudListResponse } from '../types';

interface UseCrudListOptions<TFilters> {
  queryKey: string[];
  filters: TFilters;
  fetchFn: (filters: TFilters) => Promise<CrudListResponse<unknown>>;
}

export function useCrudList<TFilters>({ queryKey, filters, fetchFn }: UseCrudListOptions<TFilters>) {
  return useQuery({
    queryKey: [...queryKey, 'list', filters],
    queryFn: () => fetchFn(filters),
    enabled: !!authStorageService.getAccessToken(),
  });
}
