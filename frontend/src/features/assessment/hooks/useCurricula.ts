import { useQuery } from '@tanstack/react-query';
import { gradeSubjectApi } from '../../reference/curriculum/api/gradeSubjectApi';
import { LOOKUP_STALE_TIME } from '../../../shared/api/queryTimes';

export function useCurricula(programId: number | null) {
  return useQuery({
    queryKey: ['programs', programId, 'grade-subjects'],
    queryFn: () => gradeSubjectApi.getByProgram(programId!),
    enabled: programId !== null,
    staleTime: LOOKUP_STALE_TIME,
    select: (r) => r.content,
  });
}
