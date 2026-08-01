import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../../../shared/api/query/queryKeys';
import { programsApi } from '../api/programs.api';
import type { UpdateGradesRequest } from '../types/Program';

export function useProgramGrades(programId: number | null) {
  return useQuery({
    queryKey: [...queryKeys.programs.detail(programId!), 'grades'],
    queryFn: () => programsApi.getGrades(programId!),
    enabled: programId != null,
  });
}

export function useUpdateProgramGrades() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ programId, data }: { programId: number; data: UpdateGradesRequest }) =>
      programsApi.updateGrades(programId, data),
    onSuccess: (_, { programId }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.programs.all });
      queryClient.invalidateQueries({ queryKey: [...queryKeys.programs.detail(programId), 'grades'] });
    },
  });
}
