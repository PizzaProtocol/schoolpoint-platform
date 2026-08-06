import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { programKeys } from './programKeys';
import { programsApi } from '../api/programs.api';
import type { UpdateGradesRequest } from '../types/Program';

export function useProgramGrades(programId: number | null) {
  return useQuery({
    queryKey: programKeys.grades(programId!),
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
      queryClient.invalidateQueries({ queryKey: programKeys.all });
      queryClient.invalidateQueries({ queryKey: programKeys.grades(programId) });
    },
  });
}
