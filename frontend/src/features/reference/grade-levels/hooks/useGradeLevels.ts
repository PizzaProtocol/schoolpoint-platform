import { useQuery } from '@tanstack/react-query';
import { gradeLevelApi } from '../api/gradeLevelApi';
import { QUERY_KEYS } from '../../../../shared/api/queryKeys';

export function useGradeLevels() {
  return useQuery({
    queryKey: QUERY_KEYS.gradeLevels,
    queryFn: gradeLevelApi.getAll,
  });
}
