import { useQuery } from '@tanstack/react-query';
import { curriculumsApi } from '../../programs/api/curriculums.api';
import { LOOKUP_STALE_TIME } from '../../../shared/api/queryTimes';

export function useCurricula(programId: number | null) {
  return useQuery({
    queryKey: ['programs', programId, 'curriculums'],
    queryFn: () => curriculumsApi.listByProgram(programId!),
    enabled: programId !== null,
    staleTime: LOOKUP_STALE_TIME,
  });
}
